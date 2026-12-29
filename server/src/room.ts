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
  parseWhisper,
  randomToken,
  sanitizeClientId,
  sanitizeHttpsUrl,
  sanitizeRoom,
  sanitizeText,
  sha256Hex,
  strictMajorityWinner,
  systemBranchKind,
  systemBranchTieBreak,
  timingSafeEqual,
  utcWeekStart,
  validateEmoji,
  validateNick,
  type ChatEvent,
  type ClientPacket,
  type EventKind,
  type RateState,
  type StoredMessageRow,
  type SystemVoteCount,
} from "./protocol";
import { translateText } from "./translate";

interface SocketAttachment {
  socketId: string;
  nick: string;
  room: string;
  authorId: string;
  resumeToken: string;
  lang: string;
  translatePrivate?: boolean;
  isAdmin: boolean;
  joinedAt: number;
  rate: RateState;
  typingUntil: number;
  lastTypingSent: number;
  restoredNick: boolean;
  restoredAuth: boolean;
  resumedModeration: boolean;
}

interface VersionedBranch {
  branch: string;
  kind: "stable" | "preview";
  commit: string;
  url: string;
  ready: boolean;
  reason?: "not_deployed" | "unreachable";
}

interface GitHubBranch {
  name?: unknown;
  commit?: { sha?: unknown };
}

interface SqlVoteCount extends Record<string, string | number | null> {
  branch: string;
  commit: string;
  votes: number;
}

interface CachedVersionedBranches {
  repository: string;
  expiresAt: number;
  branches: VersionedBranch[];
}

let versionedBranchesCache: CachedVersionedBranches | null = null;
const BRANCH_CACHE_MS = 5 * 60 * 1000;
const ELECTION_MIN_VOTES = 20;

function systemsJson(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  headers.set("Cache-Control", "no-store");
  return Response.json(body, { ...init, headers });
}

async function getVersionedBranches(env: Env, refresh = false): Promise<VersionedBranch[]> {
  const repository = env.GITHUB_REPOSITORY ?? "fserg37/owlchat";
  const subdomain = env.WORKERS_SUBDOMAIN ?? "omch";
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !/^[a-z0-9-]+$/.test(subdomain)) {
    throw new Error("Invalid branch catalog configuration.");
  }
  if (
    !refresh &&
    versionedBranchesCache?.repository === repository &&
    versionedBranchesCache.expiresAt > Date.now()
  ) {
    return versionedBranchesCache.branches;
  }

  const response = await fetch(`https://api.github.com/repos/${repository}/branches?per_page=100`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "OwlChat-branch-catalog",
      ...(env.GITHUB_API_TOKEN ? { Authorization: `Bearer ${env.GITHUB_API_TOKEN}` } : {}),
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`GitHub branch catalog returned ${response.status}.`);
  const entries = (await response.json()) as GitHubBranch[];
  if (!Array.isArray(entries)) throw new Error("GitHub branch catalog response is invalid.");

  const candidates = entries.flatMap((entry): Omit<VersionedBranch, "ready" | "reason">[] => {
    if (typeof entry.name !== "string" || typeof entry.commit?.sha !== "string") return [];
    const kind = systemBranchKind(entry.name);
    if (!kind || !/^[a-f0-9]{40}$/i.test(entry.commit.sha)) return [];
    const workerName = `owlchat-${entry.name.replaceAll(".", "-")}`;
    return [{
      branch: entry.name,
      kind,
      commit: entry.commit.sha.toLowerCase(),
      url: `https://${workerName}.${subdomain}.workers.dev`,
    }];
  });

  const branches = await Promise.all(candidates.map(async (candidate): Promise<VersionedBranch> => {
    try {
      const healthResponse = await fetch(`${candidate.url}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!healthResponse.ok) return { ...candidate, ready: false, reason: "not_deployed" };
      const health = (await healthResponse.json()) as { branch?: unknown; commit?: unknown };
      const ready = health.branch === candidate.branch && health.commit === candidate.commit;
      return {
        ...candidate,
        ready,
        reason: ready ? undefined : "not_deployed",
      };
    } catch {
      return { ...candidate, ready: false, reason: "unreachable" };
    }
  }));
  versionedBranchesCache = {
    repository,
    expiresAt: Date.now() + BRANCH_CACHE_MS,
    branches,
  };
  return branches;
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
      CREATE TABLE IF NOT EXISTS images (
        id TEXT PRIMARY KEY,
        mime TEXT NOT NULL,
        bytes BLOB NOT NULL,
        time INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS system_votes (
        voter_hash TEXT NOT NULL,
        week_start INTEGER NOT NULL,
        branch TEXT NOT NULL,
        commit_sha TEXT NOT NULL,
        cast_at INTEGER NOT NULL,
        PRIMARY KEY (voter_hash, week_start)
      );
      CREATE INDEX IF NOT EXISTS idx_system_votes_week ON system_votes(week_start);
    `);

    // Safe migration for rooms created with v1.0 schema.
    for (const stmt of [
      "ALTER TABLE messages ADD COLUMN image_url TEXT",
      "ALTER TABLE messages ADD COLUMN private_to TEXT",
      "ALTER TABLE messages ADD COLUMN private_to_nick TEXT",
      "ALTER TABLE images ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE images ADD COLUMN access_key TEXT",
    ]) {
      try {
        sql.exec(stmt);
      } catch {
        // column already exists
      }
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

  private async translatePrivateMessageForParticipants(
    messageId: number,
    text: string,
    authorId: string | null,
    privateTo: string | null,
  ): Promise<void> {
    if (!privateTo || !text.trim()) return;
    const langs = new Set<string>();
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (
        att &&
        att.lang &&
        att.translatePrivate === true &&
        (att.authorId === authorId || att.authorId === privateTo)
      ) {
        langs.add(att.lang);
      }
    }
    for (const lang of langs) {
      // Never cache private message translations in the shared SQLite translations table.
      const res = await translateText(this.env, text, lang);
      if (!res || res.translated.trim() === text.trim()) continue;
      for (const ws of this.getActiveSockets()) {
        const att = this.getAttachment(ws);
        if (
          att &&
          att.lang === lang &&
          att.translatePrivate === true &&
          (att.authorId === authorId || att.authorId === privateTo)
        ) {
          this.sendJson(ws, { type: "translation", id: messageId, lang, source: res.source, text: res.translated });
        }
      }
    }
  }

  private async translateRecentHistoryForSocket(ws: WebSocket, lang: string): Promise<void> {
    const att = this.getAttachment(ws);
    if (!att) return;
    const allowPrivate = att.translatePrivate === true;
    const rows = this.fetchHistory(20, undefined, att.authorId).filter(
      (r) => r.deleted === 0 && (allowPrivate || !r.private_to) && (r.kind === "message" || r.kind === "action"),
    );
    for (const r of rows) {
      if (r.private_to) {
        // Translate private messages directly without touching the shared cache.
        const res = await translateText(this.env, r.text, lang);
        if (res && res.translated.trim() !== r.text.trim()) {
          this.sendJson(ws, { type: "translation", id: r.id, lang, source: res.source, text: res.translated });
        }
      } else {
        await this.translateAndSendForSocket(ws, r.id, r.text, lang);
      }
    }
  }

  private rowToEvent(row: StoredMessageRow, viewerAuthorId: string, reactions?: Record<string, string[]>): ChatEvent {
    const deleted = row.deleted === 1;
    const isPrivate = Boolean(row.private_to);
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
      private: isPrivate || undefined,
      privateToNick: isPrivate ? row.private_to_nick ?? null : undefined,
      reactions: reactions ?? {},
      mine: Boolean(row.author_id && viewerAuthorId && row.author_id === viewerAuthorId),
    };
  }

  private fetchHistory(limit = HISTORY_DEFAULT_LIMIT, beforeId?: number, viewerAuthorId = ""): StoredMessageRow[] {
    const capped = Math.max(1, Math.min(HISTORY_MAX_LIMIT, limit));
    const rows =
      beforeId && beforeId > 0
        ? this.ctx.storage.sql
            .exec<StoredMessageRow>(
              "SELECT * FROM messages WHERE id < ? AND (private_to IS NULL OR author_id = ? OR private_to = ?) ORDER BY id DESC LIMIT ?",
              beforeId,
              viewerAuthorId,
              viewerAuthorId,
              capped,
            )
            .toArray()
        : this.ctx.storage.sql
            .exec<StoredMessageRow>(
              "SELECT * FROM messages WHERE (private_to IS NULL OR author_id = ? OR private_to = ?) ORDER BY id DESC LIMIT ?",
              viewerAuthorId,
              viewerAuthorId,
              capped,
            )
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

  private findNickHolder(nick: string, excludeSocketId?: string): { ws: WebSocket; att: SocketAttachment } | null {
    const target = nick.toLowerCase();
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (!att || att.socketId === excludeSocketId) continue;
      if (att.nick.toLowerCase() === target) return { ws, att };
    }
    return null;
  }

  private isNickTaken(nick: string, excludeSocketId?: string): boolean {
    return this.findNickHolder(nick, excludeSocketId) !== null;
  }

  private reclaimNickIfSameAuthor(nick: string, att: SocketAttachment): boolean {
    const holder = this.findNickHolder(nick, att.socketId);
    if (!holder) return true;
    if (holder.att.authorId && att.authorId && holder.att.authorId === att.authorId) {
      // Evict stale duplicate connection from the same user (prevents ghost nicks after reconnect).
      try {
        holder.ws.close(4001, "Replaced by newer connection");
      } catch {
        // ignore
      }
      return true;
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

  private broadcastToParticipants(authorId: string | null, privateTo: string | null, payload: unknown): void {
    if (!privateTo) {
      this.broadcastJson(payload);
      return;
    }
    const raw = JSON.stringify(payload);
    for (const ws of this.getActiveSockets()) {
      const a = this.getAttachment(ws);
      if (a && (a.authorId === authorId || a.authorId === privateTo)) {
        try {
          ws.send(raw);
        } catch {
          // ignore closed sockets
        }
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
    privateTo?: string | null;
    privateToNick?: string | null;
    clientId?: string;
    senderSocketId?: string;
  }): ChatEvent {
    const now = Date.now();
    this.ctx.storage.sql.exec(
      `INSERT INTO messages (room, kind, nick, author_id, text, image_url, reply_to, reply_nick, reply_preview, private_to, private_to_nick, edited_at, deleted, time)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?)`,
      opts.room,
      opts.kind,
      opts.nick,
      opts.authorId,
      opts.text,
      opts.imageUrl ?? null,
      opts.replyTo ?? null,
      opts.replyNick ?? null,
      opts.replyPreview ?? null,
      opts.privateTo ?? null,
      opts.privateToNick ?? null,
      now,
    );
    const row = this.ctx.storage.sql
      .exec<StoredMessageRow>("SELECT * FROM messages WHERE id = last_insert_rowid()")
      .toArray()[0];

    const isPrivate = Boolean(opts.privateTo);
    for (const ws of this.getActiveSockets()) {
      const att = this.getAttachment(ws);
      if (isPrivate && (!att || (att.authorId !== opts.authorId && att.authorId !== opts.privateTo))) {
        continue;
      }
      const event = this.rowToEvent(row, att?.authorId ?? "", {});
      if (att && opts.senderSocketId && att.socketId === opts.senderSocketId && opts.clientId) {
        event.clientId = opts.clientId;
      }
      this.sendJson(ws, event);
    }

    if (row.kind === "message" || row.kind === "action") {
      if (isPrivate) {
        this.ctx.waitUntil(this.translatePrivateMessageForParticipants(row.id, row.text, opts.authorId, opts.privateTo ?? null));
      } else {
        this.ctx.waitUntil(this.translateMessageForActiveLangs(row.id, row.text));
      }
    }

    return this.rowToEvent(row, opts.authorId ?? "", {});
  }

  private generateGuestNick(): string {
    const base = `owl_${Math.floor(1000 + Math.random() * 9000)}`;
    if (!this.isNickTaken(base)) return base;
    return `owl_${Date.now().toString(36).slice(-4)}`;
  }

  private systemSnapshot(branches: VersionedBranch[], now: number): Response {
    const currentWeek = utcWeekStart(now);
    const completedWeek = currentWeek - 7 * 24 * 60 * 60 * 1000;
    const sql = this.ctx.storage.sql;
    const currentCounts = sql.exec<SqlVoteCount>(
      'SELECT branch, commit_sha AS "commit", COUNT(*) AS votes FROM system_votes WHERE week_start = ? GROUP BY branch, commit_sha',
      currentWeek,
    ).toArray();
    const completedCounts = sql.exec<SqlVoteCount>(
      'SELECT branch, commit_sha AS "commit", COUNT(*) AS votes FROM system_votes WHERE week_start = ? GROUP BY branch, commit_sha',
      completedWeek,
    ).toArray();
    const currentTotal = sql.exec<{ total: number }>(
      "SELECT COUNT(*) AS total FROM system_votes WHERE week_start = ?",
      currentWeek,
    ).toArray()[0]?.total ?? 0;
    const completedTotal = sql.exec<{ total: number }>(
      "SELECT COUNT(*) AS total FROM system_votes WHERE week_start = ?",
      completedWeek,
    ).toArray()[0]?.total ?? 0;

    const activeBranch = this.getMeta("active_system", "1.2");
    const activeCommit = this.getMeta("active_commit");
    const countFor = (branch: string, commit: string, counts: SystemVoteCount[]): number =>
      counts.find((item) => item.branch === branch && item.commit === commit)?.votes ?? 0;
    const systems = branches
      .map((item) => ({
        ...item,
        votes: countFor(item.branch, item.commit, currentCounts),
        active: item.branch === activeBranch,
        productionUrl: item.branch === activeBranch ? this.env.PRODUCTION_URL ?? "https://owlchat.omch.workers.dev" : undefined,
      }))
      .sort((a, b) => b.votes - a.votes || systemBranchTieBreak(a.branch, b.branch));
    const eligibleCompletedCounts = completedCounts.filter((item) =>
      branches.some((branch) => branch.ready && branch.branch === item.branch && branch.commit === item.commit),
    );
    const winner = strictMajorityWinner(eligibleCompletedCounts, completedTotal, ELECTION_MIN_VOTES);
    const winnerBranch = winner ? branches.find((item) => item.branch === winner.branch && item.commit === winner.commit) : undefined;
    const response = {
      ok: true,
      activeBranch,
      activeCommit: activeCommit || null,
      week: {
        start: currentWeek,
        endsAt: currentWeek + 7 * 24 * 60 * 60 * 1000,
        voters: currentTotal,
        minimumVotes: ELECTION_MIN_VOTES,
      },
      systems,
      election: {
        weekStart: completedWeek,
        voters: completedTotal,
        minimumVotes: ELECTION_MIN_VOTES,
        winner: winner && winnerBranch
          ? {
              branch: winner.branch,
              commit: winner.commit,
              votes: winner.votes,
              stableBranch: winner.branch.split(".").slice(0, 2).join("."),
            }
          : null,
      },
    };
    return systemsJson(response);
  }

  private async fetchSystems(): Promise<Response> {
    const branches = await getVersionedBranches(this.env);
    return this.systemSnapshot(branches, Date.now());
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureSchema();
    const url = new URL(request.url);
    const room = this.getRoomNameFromSocketsOrMeta(url.searchParams.get("room") ?? "general");

    if (url.pathname === "/systems" || url.pathname === "/systems/election") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
          },
        });
      }
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
      }
      try {
        return await this.fetchSystems();
      } catch (error) {
        console.error("Could not load versioned systems.", error);
        return systemsJson(
          { ok: false, error: "branch_catalog_unavailable" },
          { status: 502 },
        );
      }
    }

    if (url.pathname === "/systems/vote" && request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }
    if (url.pathname === "/systems/vote" && request.method !== "POST") {
      return systemsJson({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }

    if (url.pathname === "/systems/vote" && request.method === "POST") {
      let body: { token?: string; branch?: string; commit?: string };
      try {
        body = (await request.json()) as { token?: string; branch?: string; commit?: string };
      } catch {
        return systemsJson({ ok: false, error: "invalid_json" }, { status: 400 });
      }
      if (
        typeof body.token !== "string" ||
        body.token.length < 32 ||
        body.token.length > 128 ||
        typeof body.branch !== "string" ||
        systemBranchKind(body.branch) === null ||
        typeof body.commit !== "string" ||
        !/^[a-f0-9]{40}$/i.test(body.commit)
      ) {
        return systemsJson({ ok: false, error: "invalid_vote" }, { status: 400 });
      }
      const commit = body.commit.toLowerCase();
      let branches: VersionedBranch[];
      try {
        branches = await getVersionedBranches(this.env);
      } catch (error) {
        console.error("Could not validate a system vote.", error);
        return systemsJson(
          { ok: false, error: "branch_catalog_unavailable" },
          { status: 502 },
        );
      }
      const candidate = branches.find((item) => item.branch === body.branch && item.commit === commit);
      if (!candidate?.ready) {
        return systemsJson(
          { ok: false, error: "system_not_ready" },
          { status: 409 },
        );
      }
      const voterHash = await sha256Hex(body.token);
      const weekStart = utcWeekStart(Date.now());
      this.ctx.storage.sql.exec(
        "INSERT OR REPLACE INTO system_votes (voter_hash, week_start, branch, commit_sha, cast_at) VALUES (?, ?, ?, ?, ?)",
        voterHash,
        weekStart,
        candidate.branch,
        candidate.commit,
        Date.now(),
      );
      return systemsJson({ ok: true, branch: candidate.branch, weekStart });
    }

    if (url.pathname === "/systems/activate" && request.method !== "POST") {
      return systemsJson({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }

    if (url.pathname === "/systems/activate" && request.method === "POST") {
      const expectedToken = this.env.SYSTEMS_DEPLOY_TOKEN ?? "";
      const authorization = request.headers.get("Authorization") ?? "";
      if (!expectedToken || !timingSafeEqual(authorization, `Bearer ${expectedToken}`)) {
        return systemsJson(
          { ok: false, error: "unauthorized" },
          { status: 401 },
        );
      }
      let body: { branch?: string; commit?: string };
      try {
        body = (await request.json()) as { branch?: string; commit?: string };
      } catch {
        return systemsJson({ ok: false, error: "invalid_json" }, { status: 400 });
      }
      if (
        typeof body.branch !== "string" ||
        systemBranchKind(body.branch) === null ||
        typeof body.commit !== "string" ||
        !/^[a-f0-9]{40}$/i.test(body.commit)
      ) {
        return systemsJson({ ok: false, error: "invalid_system" }, { status: 400 });
      }
      const commit = body.commit.toLowerCase();
      let branches: VersionedBranch[];
      try {
        branches = await getVersionedBranches(this.env, true);
      } catch (error) {
        console.error("Could not validate the active system.", error);
        return systemsJson(
          { ok: false, error: "branch_catalog_unavailable" },
          { status: 502 },
        );
      }
      const candidate = branches.find((item) => item.branch === body.branch && item.commit === commit);
      if (!candidate?.ready) {
        return systemsJson({ ok: false, error: "system_not_ready" }, { status: 409 });
      }
      this.setMeta("active_system", candidate.branch);
      this.setMeta("active_commit", candidate.commit);
      return systemsJson({ ok: true, activeBranch: candidate.branch, activeCommit: candidate.commit });
    }

    if (url.pathname === "/upload" && request.method === "POST") {
      let body: { dataBase64?: string; mime?: string; private?: boolean };
      try {
        body = (await request.json()) as { dataBase64?: string; mime?: string; private?: boolean };
      } catch {
        return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
      }
      const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
      const mime = typeof body.mime === "string" ? body.mime.toLowerCase().trim() : "";
      if (!allowedMimes.has(mime) || typeof body.dataBase64 !== "string" || !body.dataBase64) {
        return Response.json({ ok: false, error: "invalid_image" }, { status: 400 });
      }
      if (body.dataBase64.length > 480_000) {
        return Response.json({ ok: false, error: "too_large" }, { status: 413 });
      }
      let bytes: Uint8Array;
      try {
        const bin = atob(body.dataBase64);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } catch {
        return Response.json({ ok: false, error: "invalid_base64" }, { status: 400 });
      }
      if (bytes.byteLength > 350_000) {
        return Response.json({ ok: false, error: "too_large" }, { status: 413 });
      }
      const id = randomToken(10);
      const isPrivate = Boolean(body.private);
      const accessKey = isPrivate ? randomToken(24) : null;
      this.ctx.storage.sql.exec(
        "INSERT INTO images (id, mime, bytes, time, is_private, access_key) VALUES (?, ?, ?, ?, ?, ?)",
        id,
        mime,
        bytes.buffer,
        Date.now(),
        isPrivate ? 1 : 0,
        accessKey,
      );
      // Keep last 100 images per room to stay well within DO storage limits.
      this.ctx.storage.sql.exec(
        "DELETE FROM images WHERE id NOT IN (SELECT id FROM images ORDER BY time DESC LIMIT 100)",
      );
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "image/gif" ? "gif" : "jpg";
      const imgUrl = `${url.origin}/img/${encodeURIComponent(room)}/${id}.${ext}${accessKey ? `?k=${accessKey}` : ""}`;
      return Response.json({ ok: true, id, url: imgUrl, private: isPrivate });
    }

    if (url.pathname.startsWith("/img/") && request.method === "GET") {
      const id = url.searchParams.get("id") ?? "";
      const key = url.searchParams.get("k") ?? "";
      const row = this.ctx.storage.sql
        .exec<{ mime: string; bytes: ArrayBuffer; is_private: number; access_key: string | null }>(
          "SELECT mime, bytes, is_private, access_key FROM images WHERE id = ?",
          id,
        )
        .toArray()[0];
      if (!row) return new Response("Image not found", { status: 404 });
      if (row.is_private === 1) {
        if (!row.access_key || !key || !timingSafeEqual(key, row.access_key)) {
          return new Response("Forbidden", { status: 403 });
        }
      }
      return new Response(row.bytes, {
        status: 200,
        headers: {
          "Content-Type": row.mime,
          "Cache-Control": row.is_private === 1 ? "private, no-store" : "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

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
      translatePrivate: false,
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

    const rows = this.fetchHistory(HISTORY_DEFAULT_LIMIT, undefined, authorId);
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
        const translatePrivate = Boolean(packet.translatePrivate);
        att.lang = lang;
        att.translatePrivate = translatePrivate;
        this.setAttachment(ws, att);
        this.sendJson(ws, { type: "lang_set", lang, translatePrivate });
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
        const rows = this.fetchHistory(HISTORY_DEFAULT_LIMIT, undefined, att.authorId);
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
        if (check.ok && this.reclaimNickIfSameAuthor(check.nick, att)) {
          const changed = att.nick !== check.nick;
          att.nick = check.nick;
          att.restoredNick = true;
          this.setAttachment(ws, att);
          this.sendJson(ws, { type: "nick", nick: att.nick });
          if (changed) this.broadcastPresence();
          return;
        }
        this.setAttachment(ws, att);
        if (check.ok && !att.restoredNick) {
          this.sendNotice(ws, `Could not restore nickname "${check.nick}" (already used by another user).`);
        }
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
        const rows = this.fetchHistory(limit, beforeId, att.authorId);
        const reactionsMap = this.getReactionsForMessages(rows.map((r) => r.id));
        const oldestReturned = rows[0]?.id ?? beforeId;
        const hasMoreRow = this.ctx.storage.sql
          .exec<{ cnt: number }>(
            "SELECT COUNT(1) AS cnt FROM messages WHERE id < ? AND (private_to IS NULL OR author_id = ? OR private_to = ?)",
            oldestReturned,
            att.authorId,
            att.authorId,
          )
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
          .exec<{ id: number; deleted: number; author_id: string | null; private_to: string | null }>(
            "SELECT id, deleted, author_id, private_to FROM messages WHERE id = ?",
            messageId,
          )
          .toArray()[0];
        if (!msg || msg.deleted === 1) return;
        if (msg.private_to && msg.author_id !== att.authorId && msg.private_to !== att.authorId) return;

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
        this.broadcastToParticipants(msg.author_id, msg.private_to, {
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
          .exec<{ id: number; author_id: string | null; private_to: string | null; deleted: number }>(
            "SELECT id, author_id, private_to, deleted FROM messages WHERE id = ?",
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
        this.broadcastToParticipants(row.author_id, row.private_to, { type: "message_updated", id: messageId, text: check.text, editedAt });
        if (row.private_to) {
          this.ctx.waitUntil(this.translatePrivateMessageForParticipants(messageId, check.text, row.author_id, row.private_to));
        } else {
          this.ctx.waitUntil(this.translateMessageForActiveLangs(messageId, check.text));
        }
        return;
      }

      case "delete": {
        const messageId = Number(packet.messageId);
        if (!Number.isInteger(messageId) || messageId <= 0) return;
        const row = this.ctx.storage.sql
          .exec<{ id: number; author_id: string | null; private_to: string | null; image_url: string | null; deleted: number }>(
            "SELECT id, author_id, private_to, image_url, deleted FROM messages WHERE id = ?",
            messageId,
          )
          .toArray()[0];
        if (!row || row.deleted === 1) return;
        if (row.author_id !== att.authorId && (row.private_to || !att.isAdmin)) {
          this.sendNotice(ws, "You can only delete your own messages.");
          return;
        }
        this.ctx.storage.sql.exec("UPDATE messages SET deleted = 1, text = '[deleted]', image_url = NULL WHERE id = ?", messageId);
        this.ctx.storage.sql.exec("DELETE FROM reactions WHERE message_id = ?", messageId);
        this.ctx.storage.sql.exec("DELETE FROM translations WHERE message_id = ?", messageId);
        if (row.private_to && row.image_url) {
          const idMatch = row.image_url.match(/\/img\/[^/]+\/([a-f0-9]{12,32})/i);
          if (idMatch) {
            this.ctx.storage.sql.exec("DELETE FROM images WHERE id = ? AND is_private = 1", idMatch[1].toLowerCase());
          }
        }
        this.broadcastToParticipants(row.author_id, row.private_to, { type: "message_deleted", id: messageId });
        return;
      }

      case "report": {
        await this.reportMessage(ws, room, Number(packet.messageId), packet.reason);
        return;
      }

      case "input": {
        if (typeof packet.text !== "string") return;
        const clientId = sanitizeClientId(packet.clientId);
        const explicitImageUrl = sanitizeHttpsUrl(packet.imageUrl);
        const trimmed = packet.text.trim();
        const command = parseSlashCommand(trimmed);

        let privateNickReq = typeof packet.privateTo === "string" && packet.privateTo.trim()
          ? packet.privateTo.trim().replace(/^@+/, "")
          : "";
        let rawText = packet.text;
        let isAction = false;

        if (command && (command.cmd === "w" || command.cmd === "pm")) {
          const m = command.arg.match(/^@?([^\s\p{Cc}\p{Cf}]+)(?:\s+([\s\S]*))?$/u);
          if (!m) {
            if (clientId) this.sendJson(ws, { type: "ack", clientId, status: "rejected", reason: "usage" });
            else this.sendNotice(ws, "Usage: /w <nick> <message>");
            return;
          }
          privateNickReq = m[1].trim();
          rawText = (m[2] ?? "").trim();
        } else if (command && command.cmd !== "me") {
          await this.handleCommand(ws, att, room, command.cmd, command.arg);
          return;
        } else if (!command) {
          const whisper = parseWhisper(trimmed);
          if (whisper) {
            privateNickReq = whisper.target;
            rawText = whisper.body;
          }
        } else {
          isAction = command.cmd === "me";
          rawText = command.arg;
        }

        const check = sanitizeText(rawText, this.maxMessageLength);
        const imageUrl = explicitImageUrl ?? (check.ok ? extractFirstImageUrl(check.text) : null);

        if (!check.ok && !imageUrl) {
          if (clientId) this.sendJson(ws, { type: "ack", clientId, status: "rejected", reason: check.reason });
          else this.sendNotice(ws, isAction ? "Usage: /me <action>" : "Message cannot be empty.");
          return;
        }

        let privateTo: string | null = null;
        let privateToNick: string | null = null;
        if (privateNickReq) {
          const holder = this.findNickHolder(privateNickReq);
          if (!holder) {
            if (clientId) this.sendJson(ws, { type: "ack", clientId, status: "rejected", reason: "user_offline" });
            else this.sendNotice(ws, `Private message failed: @${privateNickReq} is not online.`);
            return;
          }
          privateTo = holder.att.authorId;
          privateToNick = holder.att.nick;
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
              .exec<{ id: number; nick: string; text: string; author_id: string | null; private_to: string | null; deleted: number }>(
                "SELECT id, nick, text, author_id, private_to, deleted FROM messages WHERE id = ?",
                rId,
              )
              .toArray()[0];
            if (
              target &&
              target.deleted === 0 &&
              (!target.private_to || target.author_id === att.authorId || target.private_to === att.authorId)
            ) {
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
          privateTo,
          privateToNick,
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

  private async reportMessage(ws: WebSocket, room: string, messageId: number, reasonRaw?: string): Promise<void> {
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
    if (!row || (row.private_to && row.author_id !== att.authorId && row.private_to !== att.authorId)) {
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
      room,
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
        if (!this.reclaimNickIfSameAuthor(check.nick, att)) {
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
        const expected = this.env.ADMIN_TOKEN?.trim();
        if (!expected) {
          this.sendNotice(ws, "Admin mode is not configured. Run: npx wrangler secret put ADMIN_TOKEN");
          return;
        }
        if (!arg) {
          this.sendNotice(ws, "Usage: /auth <admin-token>");
          return;
        }
        if (timingSafeEqual(arg, expected)) {
          att.isAdmin = true;
          this.setAttachment(ws, att);
          this.sendJson(ws, { type: "admin", isAdmin: true });
          this.sendNotice(ws, "Admin privileges enabled. You can now use /topic, /kick, /mute.");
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
