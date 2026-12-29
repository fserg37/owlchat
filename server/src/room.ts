import { DurableObject } from "cloudflare:workers";
import type { Env } from "./index";
import {
  HISTORY_DEFAULT_LIMIT,
  HISTORY_MAX_LIMIT,
  MAX_MESSAGE_LENGTH,
  MAX_TOPIC_LENGTH,
  consumeRateToken,
  extractFirstImageUrl,
  isValidRoom,
  makePreview,
  normalizeLang,
  parseDefaultRooms,
  parseSlashCommand,
  randomToken,
  sanitizeClientId,
  sanitizeHttpsUrl,
  sanitizeRoom,
  sanitizeText,
  sha256Hex,
  timingSafeEqual,
  validateEmoji,
  validateNick,
  type ChatEvent,
  type ClientPacket,
  type EventKind,
  type RateState,
  type StoredMessageRow,
} from "./protocol";
import { translateText } from "./translate";

interface SocketAttachment {
  socketId: string;
  nick: string;
  room: string;
  authorId: string;
  resumeToken: string;
  lang: string;
  isAdmin: boolean;
  joinedAt: number;
  rate: RateState;
  typingUntil: number;
  lastTypingSent: number;
  restoredNick: boolean;
  restoredAuth: boolean;
  resumedModeration: boolean;
}

export class ChatRoom extends DurableObject<Env> {
  private schemaReady = false;
  private sessionId = "";
  private roomName = "general";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ensureSchema();
  }

  private get maxMessageLength(): number {
    const parsed = Number(this.env.MAX_MESSAGE_LENGTH ?? MAX_MESSAGE_LENGTH);
    return Number.isFinite(parsed) && parsed >= 100 && parsed <= 4000 ? Math.floor(parsed) : MAX_MESSAGE_LENGTH;
  }

  private get defaultRooms(): string[] {
    return parseDefaultRooms(this.env.DEFAULT_ROOMS);
  }

  private ensureSchema(): void {
    if (this.schemaReady) return;
    const sql = this.ctx.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room TEXT NOT NULL,
        kind TEXT NOT NULL,
        nick TEXT NOT NULL,
        author_id TEXT,
        text TEXT NOT NULL,
        image_url TEXT,
        reply_to INTEGER,
        reply_nick TEXT,
        reply_preview TEXT,
        edited_at INTEGER,
        deleted INTEGER NOT NULL DEFAULT 0,
        time INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reactions (
        message_id INTEGER NOT NULL,
        emoji TEXT NOT NULL,
        nick TEXT NOT NULL,
        PRIMARY KEY (message_id, emoji, nick)
      );
      CREATE INDEX IF NOT EXISTS idx_reactions_msg ON reactions(message_id);
      CREATE TABLE IF NOT EXISTS translations (
        message_id INTEGER NOT NULL,
        lang TEXT NOT NULL,
        text TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'auto',
        PRIMARY KEY (message_id, lang)
      );
      CREATE TABLE IF NOT EXISTS mutes (
        token TEXT PRIMARY KEY,
        until INTEGER NOT NULL,
        reason TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id INTEGER NOT NULL,
        room TEXT NOT NULL,
        reporter_hash TEXT NOT NULL,
        author_hash TEXT,
        nick TEXT NOT NULL,
        text TEXT NOT NULL,
        reason TEXT NOT NULL,
        time INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reports_msg ON reports(message_id);
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    // Safe migration for rooms created with v1.0 schema.
    try {
      sql.exec("ALTER TABLE messages ADD COLUMN image_url TEXT");
    } catch {
      // column already exists
    }

    const row = sql.exec<{ value: string }>("SELECT value FROM meta WHERE key = 'session_id'").toArray()[0];
    if (row?.value) {
      this.sessionId = row.value;
    } else {
      this.sessionId = `s_${randomToken(8)}`;
      sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES ('session_id', ?)", this.sessionId);
    }
    this.schemaReady = true;
  }

  private getMeta(key: string, fallback = ""): string {
    const row = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = ?", key)
      .toArray()[0];
    return row?.value ?? fallback;
  }

  private setMeta(key: string, value: string): void {
    this.ctx.storage.sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", key, value);
  }

  private getRoomNameFromSocketsOrMeta(fallback?: string): string {
    if (fallback) {
      this.roomName = sanitizeRoom(fallback);
      this.setMeta("room_name", this.roomName);
      return this.roomName;
    }
    const stored = this.getMeta("room_name");
    if (stored) {
      this.roomName = stored;
      return stored;
    }
    return this.roomName;
  }

  private getTopic(room: string): string {
    return this.getMeta("topic", `Welcome to #${room} — type /help for commands.`);
  }

  private getLatestId(): number {
    const row = this.ctx.storage.sql.exec<{ id: number | null }>("SELECT MAX(id) AS id FROM messages").toArray()[0];
    return row?.id ?? 0;
  }

  private getReactionsForMessages(ids: number[]): Map<number, Record<string, string[]>> {
    const result = new Map<number, Record<string, string[]>>();
    if (ids.length === 0) return result;
    const placeholders = ids.map(() => "?").join(",");
    const rows = this.ctx.storage.sql
      .exec<{ message_id: number; emoji: string; nick: string }>(
        `SELECT message_id, emoji, nick FROM reactions WHERE message_id IN (${placeholders}) ORDER BY emoji, nick`,
        ...ids,
      )
      .toArray();
    for (const r of rows) {
      let byEmoji = result.get(r.message_id);
      if (!byEmoji) {
        byEmoji = {};
        result.set(r.message_id, byEmoji);
      }
      if (!byEmoji[r.emoji]) byEmoji[r.emoji] = [];
      byEmoji[r.emoji].push(r.nick);
    }
    return result;
  }

  private getMessageReactions(messageId: number): Record<string, string[]> {
    return this.getReactionsForMessages([messageId]).get(messageId) ?? {};
  }

  private getCachedTranslation(messageId: number, lang: string): { text: string; source: string } | null {
    const row = this.ctx.storage.sql
      .exec<{ text: string; source: string }>(
        "SELECT text, source FROM translations WHERE message_id = ? AND lang = ?",
        messageId,
        lang,
      )
      .toArray()[0];
    return row ?? null;
  }

  private saveCachedTranslation(messageId: number, lang: string, text: string, source: string): void {
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO translations (message_id, lang, text, source) VALUES (?, ?, ?, ?)",
      messageId,
      lang,
      text,
      source,
    );
  }

  private async translateAndSendForSocket(ws: WebSocket, messageId: number, text: string, lang: string): Promise<void> {
    if (!lang || !text.trim()) return;
    const cached = this.getCachedTranslation(messageId, lang);
    if (cached) {
      if (cached.text.trim() !== text.trim()) {
        this.sendJson(ws, { type: "translation", id: messageId, lang, source: cached.source, text: cached.text });
      }
      return;
    }
    const res = await translateText(this.env, text, lang);
    if (!res) return;
    this.saveCachedTranslation(messageId, lang, res.translated, res.source);
    if (res.translated.trim() !== text.trim()) {
      this.sendJson(ws, { type: "translation", id: messageId, lang, source: res.source, text: res.translated });
    }
  }

  private async translateMessageForActiveLangs(messageId: number, text: string): Promise<void> {
    const langs = new Set<string>();
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (att?.lang) langs.add(att.lang);
    }
    for (const lang of langs) {
      const cached = this.getCachedTranslation(messageId, lang);
      let translated = cached?.text;
      let source = cached?.source ?? "auto";
      if (!translated) {
        const res = await translateText(this.env, text, lang);
        if (!res) continue;
        translated = res.translated;
        source = res.source;
        this.saveCachedTranslation(messageId, lang, translated, source);
      }
      if (translated.trim() === text.trim()) continue;
      for (const ws of this.getActiveSockets()) {
        const att = this.getAttachment(ws);
        if (att?.lang === lang) {
          this.sendJson(ws, { type: "translation", id: messageId, lang, source, text: translated });
        }
      }
    }
  }

  private async translateRecentHistoryForSocket(ws: WebSocket, lang: string): Promise<void> {
    const rows = this.fetchHistory(20).filter((r) => r.deleted === 0 && (r.kind === "message" || r.kind === "action"));
    for (const r of rows) {
      await this.translateAndSendForSocket(ws, r.id, r.text, lang);
    }
  }

  private rowToEvent(row: StoredMessageRow, viewerAuthorId: string, reactions?: Record<string, string[]>): ChatEvent {
    const deleted = row.deleted === 1;
    return {
      type: "event",
      id: row.id,
      room: row.room,
      kind: row.kind,
      nick: row.nick,
      text: deleted ? "[deleted]" : row.text,
      imageUrl: deleted ? null : row.image_url ?? null,
      time: row.time,
      replyTo: row.reply_to,
      replyNick: row.reply_nick,
      replyPreview: row.reply_preview,
      editedAt: row.edited_at,
      deleted,
      reactions: reactions ?? {},
      mine: Boolean(row.author_id && viewerAuthorId && row.author_id === viewerAuthorId),
    };
  }

  private fetchHistory(limit = HISTORY_DEFAULT_LIMIT, beforeId?: number): StoredMessageRow[] {
    const capped = Math.max(1, Math.min(HISTORY_MAX_LIMIT, limit));
    const rows =
      beforeId && beforeId > 0
        ? this.ctx.storage.sql
            .exec<StoredMessageRow>(
              "SELECT * FROM messages WHERE id < ? ORDER BY id DESC LIMIT ?",
              beforeId,
              capped,
            )
            .toArray()
        : this.ctx.storage.sql
            .exec<StoredMessageRow>("SELECT * FROM messages ORDER BY id DESC LIMIT ?", capped)
            .toArray();
    return rows.reverse();
  }

  private getAttachment(ws: WebSocket): SocketAttachment | null {
    try {
      return (ws.deserializeAttachment() as SocketAttachment | null) ?? null;
    } catch {
      return null;
    }
  }

  private setAttachment(ws: WebSocket, att: SocketAttachment): void {
    ws.serializeAttachment(att);
  }

  private getActiveSockets(): WebSocket[] {
    return this.ctx.getWebSockets();
  }

  private getOnlineUsers(): string[] {
    const nicks: string[] = [];
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (att) nicks.push(att.nick);
    }
    return nicks.sort((a, b) => a.localeCompare(b));
  }

  private getTypingUsers(): string[] {
    const now = Date.now();
    const typing: string[] = [];
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (att && att.typingUntil > now) typing.push(att.nick);
    }
    return [...new Set(typing)];
  }

  private isNickTaken(nick: string, excludeSocketId?: string): boolean {
    const target = nick.toLowerCase();
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (!att || att.socketId === excludeSocketId) continue;
      if (att.nick.toLowerCase() === target) return true;
    }
    return false;
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // socket likely closing
    }
  }

  private broadcastJson(payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const ws of this.getActiveSockets()) {
      try {
        ws.send(raw);
      } catch {
        // ignore closed sockets
      }
    }
  }

  private sendNotice(ws: WebSocket, text: string): void {
    this.sendJson(ws, { type: "notice", text, time: Date.now() });
  }

  private broadcastPresence(): void {
    this.broadcastJson({ type: "presence", users: this.getOnlineUsers() });
  }

  private broadcastTyping(): void {
    this.broadcastJson({ type: "typing", users: this.getTypingUsers() });
  }

  private getMuteUntil(token: string): { until: number; reason: string } | null {
    const row = this.ctx.storage.sql
      .exec<{ until: number; reason: string }>("SELECT until, reason FROM mutes WHERE token = ?", token)
      .toArray()[0];
    if (!row) return null;
    if (row.until <= Date.now()) {
      this.ctx.storage.sql.exec("DELETE FROM mutes WHERE token = ?", token);
      return null;
    }
    return row;
  }

  private insertEvent(opts: {
    room: string;
    kind: EventKind;
    nick: string;
    authorId: string | null;
    text: string;
    imageUrl?: string | null;
    replyTo?: number | null;
    replyNick?: string | null;
    replyPreview?: string | null;
    clientId?: string;
    senderSocketId?: string;
  }): ChatEvent {
    const now = Date.now();
    this.ctx.storage.sql.exec(
      `INSERT INTO messages (room, kind, nick, author_id, text, image_url, reply_to, reply_nick, reply_preview, edited_at, deleted, time)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?)`,
      opts.room,
      opts.kind,
      opts.nick,
      opts.authorId,
      opts.text,
      opts.imageUrl ?? null,
      opts.replyTo ?? null,
      opts.replyNick ?? null,
      opts.replyPreview ?? null,
      now,
    );
    const row = this.ctx.storage.sql
      .exec<StoredMessageRow>("SELECT * FROM messages WHERE id = last_insert_rowid()")
      .toArray()[0];

    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      const event = this.rowToEvent(row, att?.authorId ?? "", {});
      if (att && opts.senderSocketId && att.socketId === opts.senderSocketId && opts.clientId) {
        event.clientId = opts.clientId;
      }
      this.sendJson(ws, event);
    }

    if (row.kind === "message" || row.kind === "action") {
      this.ctx.waitUntil(this.translateMessageForActiveLangs(row.id, row.text));
    }

    return this.rowToEvent(row, opts.authorId ?? "", {});
  }

  private generateGuestNick(): string {
    const base = `owl_${Math.floor(1000 + Math.random() * 9000)}`;
    if (!this.isNickTaken(base)) return base;
    return `owl_${Date.now().toString(36).slice(-4)}`;
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureSchema();
    const url = new URL(request.url);
    const room = this.getRoomNameFromSocketsOrMeta(url.searchParams.get("room") ?? "general");

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const nick = this.generateGuestNick();
    const authorToken = randomToken(24);
    const authorId = await sha256Hex(authorToken);
    const resumeToken = randomToken(16);

    const att: SocketAttachment = {
      socketId: randomToken(8),
      nick,
      room,
      authorId,
      resumeToken,
      lang: "",
      isAdmin: false,
      joinedAt: Date.now(),
      rate: { tokens: 5, lastRefill: Date.now() },
      typingUntil: 0,
      lastTypingSent: 0,
      restoredNick: false,
      restoredAuth: false,
      resumedModeration: false,
    };

    this.ctx.acceptWebSocket(server);
    this.setAttachment(server, att);

    const rows = this.fetchHistory(HISTORY_DEFAULT_LIMIT);
    const reactionsMap = this.getReactionsForMessages(rows.map((r) => r.id));
    const history = rows.map((r) => this.rowToEvent(r, authorId, reactionsMap.get(r.id)));

    this.sendJson(server, {
      type: "hello",
      session: this.sessionId,
      room,
      topic: this.getTopic(room),
      nick,
      latestId: this.getLatestId(),
      history,
      users: this.getOnlineUsers(),
      rooms: this.defaultRooms,
      authorToken,
      resumeToken,
      isAdmin: false,
    });

    this.broadcastPresence();

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    this.ensureSchema();
    const att = this.getAttachment(ws);
    if (!att) return;
    const room = this.getRoomNameFromSocketsOrMeta(att.room);

    if (typeof message !== "string") {
      this.sendNotice(ws, "Binary messages are not supported.");
      return;
    }

    let packet: ClientPacket;
    try {
      packet = JSON.parse(message) as ClientPacket;
    } catch {
      this.sendNotice(ws, "Invalid JSON packet.");
      return;
    }
    if (!packet || typeof packet.type !== "string") return;

    switch (packet.type) {
      case "ping": {
        this.sendJson(ws, { type: "pong", ts: Number(packet.ts) || Date.now(), serverTime: Date.now() });
        return;
      }

      case "set_lang": {
        const lang = normalizeLang(packet.lang);
        att.lang = lang;
        this.setAttachment(ws, att);
        this.sendJson(ws, { type: "lang_set", lang });
        if (lang) {
          this.ctx.waitUntil(this.translateRecentHistoryForSocket(ws, lang));
        }
        return;
      }

      case "restore_auth": {
        if (att.restoredAuth || typeof packet.token !== "string" || packet.token.length < 16 || packet.token.length > 128) {
          return;
        }
        att.restoredAuth = true;
        att.authorId = await sha256Hex(packet.token);
        this.setAttachment(ws, att);
        const rows = this.fetchHistory(HISTORY_DEFAULT_LIMIT);
        const reactionsMap = this.getReactionsForMessages(rows.map((r) => r.id));
        this.sendJson(ws, {
          type: "history_page",
          beforeId: 0,
          replace: true,
          items: rows.map((r) => this.rowToEvent(r, att.authorId, reactionsMap.get(r.id))),
          hasMore: rows.length > 0 && rows[0].id > 1,
        });
        return;
      }

      case "restore_nick": {
        if (typeof packet.nick !== "string") return;
        const check = validateNick(packet.nick);
        if (check.ok) {
          if (this.isNickTaken(check.nick, att.socketId)) {
            for (const other of this.getActiveSockets()) {
              if (other === ws) continue;
              const o = this.getAttachment(other);
              if (o && o.nick.toLowerCase() === check.nick.toLowerCase() && o.authorId === att.authorId) {
                try { other.close(1000, "nick reclaimed"); } catch {}
              }
            }
          }
          if (!this.isNickTaken(check.nick, att.socketId)) {
            const changed = att.nick !== check.nick;
            att.nick = check.nick;
            att.restoredNick = true;
            this.setAttachment(ws, att);
            this.sendJson(ws, { type: "nick", nick: att.nick });
            if (changed) this.broadcastPresence();
            return;
          }
        }
        this.setAttachment(ws, att);
        return;
      }

      case "resume_moderation": {
        if (att.resumedModeration || typeof packet.token !== "string" || packet.token.length < 8) return;
        att.resumedModeration = true;
        const existingMute = this.getMuteUntil(packet.token);
        if (existingMute) {
          this.ctx.storage.sql.exec(
            "INSERT OR REPLACE INTO mutes (token, until, reason) VALUES (?, ?, ?)",
            att.resumeToken,
            existingMute.until,
            existingMute.reason,
          );
        }
        this.setAttachment(ws, att);
        return;
      }

      case "typing": {
        const now = Date.now();
        const active = Boolean(packet.active);
        if (active && now - att.lastTypingSent < 800) return;
        att.typingUntil = active ? now + 4500 : 0;
        att.lastTypingSent = now;
        this.setAttachment(ws, att);
        this.broadcastTyping();
        return;
      }

      case "history_before": {
        const beforeId = Number(packet.beforeId);
        const limit = Number(packet.limit ?? HISTORY_DEFAULT_LIMIT);
        if (!Number.isFinite(beforeId) || beforeId <= 0) return;
        const rows = this.fetchHistory(limit, beforeId);
        const reactionsMap = this.getReactionsForMessages(rows.map((r) => r.id));
        const oldestReturned = rows[0]?.id ?? beforeId;
        const hasMoreRow = this.ctx.storage.sql
          .exec<{ cnt: number }>("SELECT COUNT(1) AS cnt FROM messages WHERE id < ?", oldestReturned)
          .toArray()[0];
        this.sendJson(ws, {
          type: "history_page",
          beforeId,
          items: rows.map((r) => this.rowToEvent(r, att.authorId, reactionsMap.get(r.id))),
          hasMore: (hasMoreRow?.cnt ?? 0) > 0,
        });
        return;
      }

      case "react": {
        const messageId = Number(packet.messageId);
        const emoji = validateEmoji(packet.emoji);
        if (!Number.isInteger(messageId) || messageId <= 0 || !emoji) return;
        const msg = this.ctx.storage.sql
          .exec<{ id: number; deleted: number }>("SELECT id, deleted FROM messages WHERE id = ?", messageId)
          .toArray()[0];
        if (!msg || msg.deleted === 1) return;

        const existing = this.ctx.storage.sql
          .exec<{ ok: number }>(
            "SELECT 1 AS ok FROM reactions WHERE message_id = ? AND emoji = ? AND nick = ?",
            messageId,
            emoji,
            att.nick,
          )
          .toArray()[0];

        if (existing) {
          this.ctx.storage.sql.exec(
            "DELETE FROM reactions WHERE message_id = ? AND emoji = ? AND nick = ?",
            messageId,
            emoji,
            att.nick,
          );
        } else {
          this.ctx.storage.sql.exec(
            "INSERT OR IGNORE INTO reactions (message_id, emoji, nick) VALUES (?, ?, ?)",
            messageId,
            emoji,
            att.nick,
          );
        }
        this.broadcastJson({
          type: "reaction",
          messageId,
          reactions: this.getMessageReactions(messageId),
        });
        return;
      }

      case "edit": {
        const messageId = Number(packet.messageId);
        if (!Number.isInteger(messageId) || messageId <= 0 || typeof packet.text !== "string") return;
        const check = sanitizeText(packet.text, this.maxMessageLength);
        if (!check.ok) {
          this.sendNotice(ws, check.reason === "too_long" ? `Message too long (max ${this.maxMessageLength}).` : "Message cannot be empty.");
          return;
        }
        const row = this.ctx.storage.sql
          .exec<{ id: number; author_id: string | null; deleted: number }>(
            "SELECT id, author_id, deleted FROM messages WHERE id = ?",
            messageId,
          )
          .toArray()[0];
        if (!row || row.deleted === 1) {
          this.sendNotice(ws, "Message not found.");
          return;
        }
        if (row.author_id !== att.authorId) {
          this.sendNotice(ws, "You can only edit your own messages.");
          return;
        }
        const editedAt = Date.now();
        this.ctx.storage.sql.exec("UPDATE messages SET text = ?, edited_at = ? WHERE id = ?", check.text, editedAt, messageId);
        this.ctx.storage.sql.exec("DELETE FROM translations WHERE message_id = ?", messageId);
        this.broadcastJson({ type: "message_updated", id: messageId, text: check.text, editedAt });
        this.ctx.waitUntil(this.translateMessageForActiveLangs(messageId, check.text));
        return;
      }

      case "delete": {
        const messageId = Number(packet.messageId);
        if (!Number.isInteger(messageId) || messageId <= 0) return;
        const row = this.ctx.storage.sql
          .exec<{ id: number; author_id: string | null; deleted: number }>(
            "SELECT id, author_id, deleted FROM messages WHERE id = ?",
            messageId,
          )
          .toArray()[0];
        if (!row || row.deleted === 1) return;
        if (row.author_id !== att.authorId && !att.isAdmin) {
          this.sendNotice(ws, "You can only delete your own messages.");
          return;
        }
        this.ctx.storage.sql.exec("UPDATE messages SET deleted = 1, text = '[deleted]', image_url = NULL WHERE id = ?", messageId);
        this.ctx.storage.sql.exec("DELETE FROM reactions WHERE message_id = ?", messageId);
        this.ctx.storage.sql.exec("DELETE FROM translations WHERE message_id = ?", messageId);
        this.broadcastJson({ type: "message_deleted", id: messageId });
        return;
      }

      case "report": {
        await this.reportMessage(ws, Number(packet.messageId), packet.reason);
        return;
      }

      case "input": {
        if (typeof packet.text !== "string") return;
        const clientId = sanitizeClientId(packet.clientId);
        const explicitImageUrl = sanitizeHttpsUrl(packet.imageUrl);
        const trimmed = packet.text.trim();
        const command = parseSlashCommand(trimmed);

        if (command && command.cmd !== "me") {
          await this.handleCommand(ws, att, room, command.cmd, command.arg);
          return;
        }

        const isAction = command?.cmd === "me";
        const bodyRaw = isAction ? command.arg : packet.text;
        const check = sanitizeText(bodyRaw, this.maxMessageLength);
        const imageUrl = explicitImageUrl ?? (check.ok ? extractFirstImageUrl(check.text) : null);

        if (!check.ok && !imageUrl) {
          if (clientId) this.sendJson(ws, { type: "ack", clientId, status: "rejected", reason: check.reason });
          else this.sendNotice(ws, isAction ? "Usage: /me <action>" : "Message cannot be empty.");
          return;
        }

        const mute = this.getMuteUntil(att.resumeToken);
        if (mute) {
          if (clientId) this.sendJson(ws, { type: "ack", clientId, status: "rejected", reason: "muted" });
          else this.sendNotice(ws, "You are muted.");
          return;
        }

        const rate = consumeRateToken(att.rate, Date.now());
        att.rate = rate.next;
        att.typingUntil = 0;
        this.setAttachment(ws, att);
        if (!rate.allowed) {
          if (clientId) this.sendJson(ws, { type: "ack", clientId, status: "rejected", reason: "rate_limited" });
          else this.sendNotice(ws, "Please slow down.");
          return;
        }

        let replyTo: number | null = null;
        let replyNick: string | null = null;
        let replyPreview: string | null = null;
        if (!isAction && packet.replyTo !== undefined && packet.replyTo !== null) {
          const rId = Number(packet.replyTo);
          if (Number.isInteger(rId) && rId > 0) {
            const target = this.ctx.storage.sql
              .exec<{ id: number; nick: string; text: string; deleted: number }>(
                "SELECT id, nick, text, deleted FROM messages WHERE id = ?",
                rId,
              )
              .toArray()[0];
            if (target && target.deleted === 0) {
              replyTo = target.id;
              replyNick = target.nick;
              replyPreview = makePreview(target.text, 70);
            }
          }
        }

        const finalText = check.ok ? check.text : (imageUrl ?? "");
        const ev = this.insertEvent({
          room,
          kind: isAction ? "action" : "message",
          nick: att.nick,
          authorId: att.authorId,
          text: finalText,
          imageUrl,
          replyTo,
          replyNick,
          replyPreview,
          clientId,
          senderSocketId: att.socketId,
        });

        this.broadcastTyping();

        if (clientId) {
          this.sendJson(ws, { type: "ack", clientId, status: "accepted", id: ev.id });
        }
        return;
      }
    }
  }

  private async reportMessage(ws: WebSocket, messageId: number, reasonRaw?: string): Promise<void> {
    const att = this.getAttachment(ws);
    if (!att) return;
    if (!Number.isInteger(messageId) || messageId <= 0) {
      this.sendNotice(ws, "Invalid message id.");
      return;
    }
    const reasonRes = sanitizeText(reasonRaw ?? "abuse", 200);
    const reason = reasonRes.ok ? reasonRes.text : "abuse";
    const row = this.ctx.storage.sql
      .exec<StoredMessageRow>("SELECT * FROM messages WHERE id = ?", messageId)
      .toArray()[0];
    if (!row) {
      this.sendNotice(ws, "Message not found.");
      return;
    }
    const reporterHash = await sha256Hex(att.authorId);
    const existing = this.ctx.storage.sql
      .exec<{ id: number }>("SELECT id FROM reports WHERE message_id = ? AND reporter_hash = ? LIMIT 1", messageId, reporterHash)
      .toArray()[0];
    if (existing) {
      this.sendNotice(ws, "Report already recorded for this message.");
      return;
    }
    this.ctx.storage.sql.exec(
      "INSERT INTO reports (message_id, room, reporter_hash, author_hash, nick, text, reason, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      messageId,
      this.roomName,
      reporterHash,
      row.author_id,
      row.nick,
      row.text,
      reason,
      Date.now(),
    );
    this.sendNotice(ws, "Report recorded. Thank you.");
  }

  private async handleCommand(
    ws: WebSocket,
    att: SocketAttachment,
    room: string,
    cmd: string,
    arg: string,
  ): Promise<void> {
    switch (cmd) {
      case "nick": {
        const check = validateNick(arg);
        if (!check.ok) {
          this.sendNotice(ws, check.reason);
          return;
        }
        if (check.nick === att.nick) {
          this.sendNotice(ws, `You are already ${att.nick}.`);
          return;
        }
        if (this.isNickTaken(check.nick, att.socketId)) {
          // Reclaim from same-author stale socket (after restore_auth) or stale socket with same nick.
          for (const other of this.getActiveSockets()) {
            if (other === ws) continue;
            const o = this.getAttachment(other);
            if (!o || o.nick.toLowerCase() !== check.nick.toLowerCase()) continue;
            if (o.authorId === att.authorId || !att.restoredAuth) {
              try { other.close(1000, "nick reclaimed"); } catch {}
            }
          }
        }
        if (this.isNickTaken(check.nick, att.socketId)) {
          this.sendNotice(ws, `Nickname "${check.nick}" is already in use in #${room}.`);
          return;
        }
        const oldNick = att.nick;
        att.nick = check.nick;
        this.setAttachment(ws, att);
        this.sendJson(ws, { type: "nick", nick: att.nick });
        this.broadcastPresence();
        this.insertEvent({
          room,
          kind: "system",
          nick: "",
          authorId: null,
          text: `${oldNick} is now known as ${att.nick}`,
        });
        return;
      }

      case "lang": {
        if (!arg || arg.toLowerCase() === "off") {
          att.lang = "";
          this.setAttachment(ws, att);
          this.sendJson(ws, { type: "lang_set", lang: "" });
          this.sendNotice(ws, "Auto-translation disabled.");
          return;
        }
        const lang = normalizeLang(arg);
        if (!lang) {
          this.sendNotice(ws, "Unsupported language code. Example: /lang ru, /lang kk, /lang en, /lang off");
          return;
        }
        att.lang = lang;
        this.setAttachment(ws, att);
        this.sendJson(ws, { type: "lang_set", lang });
        this.sendNotice(ws, `Auto-translation set to: ${lang}`);
        this.ctx.waitUntil(this.translateRecentHistoryForSocket(ws, lang));
        return;
      }

      case "users": {
        const users = this.getOnlineUsers();
        this.sendNotice(ws, `Online in #${room} (${users.length}): ${users.join(", ") || "none"}`);
        return;
      }

      case "rooms": {
        this.sendNotice(ws, `Rooms: ${this.defaultRooms.map((r) => `#${r}`).join(" ")} — use /join <room>`);
        return;
      }

      case "join": {
        if (!isValidRoom(arg)) {
          this.sendNotice(ws, "Usage: /join <room> (a-z, 0-9, _ or -, max 24 chars)");
          return;
        }
        const nextRoom = sanitizeRoom(arg);
        this.sendJson(ws, { type: "switch_room", room: nextRoom });
        return;
      }

      case "clear": {
        this.sendJson(ws, { type: "clear" });
        return;
      }

      case "topic": {
        if (!arg) {
          this.sendNotice(ws, `Topic for #${room}: ${this.getTopic(room)}`);
          return;
        }
        if (!att.isAdmin) {
          this.sendNotice(ws, "Only room admins can change the topic. Use /auth <token>.");
          return;
        }
        const nextTopic = sanitizeText(arg, MAX_TOPIC_LENGTH);
        if (!nextTopic.ok) {
          this.sendNotice(ws, "Invalid topic.");
          return;
        }
        this.setMeta("topic", nextTopic.text);
        this.broadcastJson({ type: "topic", topic: nextTopic.text });
        this.insertEvent({ room, kind: "system", nick: "", authorId: null, text: `Topic set by ${att.nick}: ${nextTopic.text}` });
        return;
      }

      case "ping": {
        this.sendJson(ws, { type: "pong", ts: Date.now(), serverTime: Date.now() });
        this.sendNotice(ws, "pong");
        return;
      }

      case "help": {
        this.sendNotice(
          ws,
          "Commands: /nick <name> | /me <action> | /lang <code> | /users | /rooms | /join <room> | /topic [text] | /ping | /clear | /help",
        );
        return;
      }

      case "auth": {
        const expected = this.env.ADMIN_TOKEN;
        if (!expected) {
          this.sendNotice(ws, "Admin mode is not configured on this server.");
          return;
        }
        if (timingSafeEqual(arg, expected)) {
          att.isAdmin = true;
          this.setAttachment(ws, att);
          this.sendNotice(ws, "Admin privileges enabled for this connection.");
        } else {
          this.sendNotice(ws, "Invalid admin token.");
        }
        return;
      }

      case "kick": {
        if (!att.isAdmin) {
          this.sendNotice(ws, "Admin only.");
          return;
        }
        const targetNick = arg.trim().toLowerCase();
        for (const sock of this.getActiveSockets()) {
          const target = this.getAttachment(sock);
          if (target && target.nick.toLowerCase() === targetNick) {
            this.sendNotice(sock, `You were kicked from #${room} by ${att.nick}.`);
            try {
              sock.close(4000, "Kicked by admin");
            } catch {
              // ignore
            }
            this.insertEvent({ room, kind: "system", nick: "", authorId: null, text: `${target.nick} was kicked by ${att.nick}` });
            return;
          }
        }
        this.sendNotice(ws, `User "${arg}" not found.`);
        return;
      }

      case "mute": {
        if (!att.isAdmin) {
          this.sendNotice(ws, "Admin only.");
          return;
        }
        const parts = arg.split(/\s+/);
        const targetNick = (parts[0] ?? "").toLowerCase();
        const minutes = Math.max(1, Math.min(1440, Number(parts[1] ?? 10) || 10));
        for (const sock of this.getActiveSockets()) {
          const target = this.getAttachment(sock);
          if (target && target.nick.toLowerCase() === targetNick) {
            const until = Date.now() + minutes * 60_000;
            this.ctx.storage.sql.exec(
              "INSERT OR REPLACE INTO mutes (token, until, reason) VALUES (?, ?, ?)",
              target.resumeToken,
              until,
              `Muted by ${att.nick}`,
            );
            this.sendNotice(sock, `You were muted for ${minutes} min.`);
            this.insertEvent({ room, kind: "system", nick: "", authorId: null, text: `${target.nick} muted for ${minutes}m by ${att.nick}` });
            return;
          }
        }
        this.sendNotice(ws, `User "${parts[0] ?? ""}" not found.`);
        return;
      }

      default:
        this.sendNotice(ws, `Unknown command /${cmd}. Type /help.`);
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    try {
      ws.close();
    } catch {
      // already closed
    }
    this.broadcastPresence();
    this.broadcastTyping();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close();
    } catch {
      // ignore
    }
    this.broadcastPresence();
    this.broadcastTyping();
  }
}
