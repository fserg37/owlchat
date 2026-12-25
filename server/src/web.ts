export function renderWebHtml(defaultRooms: string[]): string {
  const roomsJson = JSON.stringify(defaultRooms);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0d1117">
  <title>OwlChat</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b0f14;
      --panel: #111821;
      --border: #243242;
      --fg: #d9e2ec;
      --muted: #7b8fa3;
      --accent: #7aa2f7;
      --green: #9ece6a;
      --yellow: #e0af68;
      --red: #f7768e;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    }
    * { box-sizing: border-box; }
    html, body { height: 100%; margin: 0; background: var(--bg); color: var(--fg); font: 14px/1.45 var(--mono); }
    .app { display: grid; grid-template-rows: auto auto 1fr auto auto; height: 100%; max-width: 1120px; margin: 0 auto; border-inline: 1px solid var(--border); background: var(--panel); }
    header { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
    header strong { color: var(--accent); letter-spacing: .04em; }
    #topic { color: var(--muted); font-size: 12px; flex: 1; min-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #status { font-size: 12px; padding: 2px 8px; border: 1px solid var(--border); color: var(--muted); }
    #status.ok { color: var(--green); border-color: rgba(158,206,106,.45); }
    .rooms { display: flex; gap: 6px; padding: 6px 14px; border-bottom: 1px solid var(--border); overflow-x: auto; align-items: center; }
    .room-btn { background: transparent; color: var(--muted); border: 1px solid var(--border); padding: 3px 9px; font: inherit; font-size: 12px; cursor: pointer; }
    .room-btn.active { color: var(--bg); background: var(--accent); border-color: var(--accent); font-weight: 700; }
    .main { display: grid; grid-template-columns: 1fr 220px; min-height: 0; }
    #transcript { overflow-y: auto; padding: 10px 14px; display: flex; flex-direction: column; gap: 6px; min-height: 0; }
    .load-more { align-self: center; background: transparent; color: var(--accent); border: 1px solid var(--border); padding: 3px 10px; font: inherit; font-size: 12px; cursor: pointer; margin-bottom: 6px; }
    .msg { display: flex; flex-direction: column; gap: 2px; padding: 4px 6px; border-radius: 3px; }
    .msg:hover { background: rgba(255,255,255,.03); }
    .msg.pending { opacity: .6; }
    .msg.system { color: var(--yellow); font-size: 12px; }
    .msg.notice { color: var(--accent); font-size: 12px; }
    .msg-line { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
    .time { color: var(--muted); font-size: 11px; flex: 0 0 auto; }
    .nick { font-weight: 700; cursor: pointer; }
    .body { white-space: pre-wrap; word-break: break-word; flex: 1; min-width: 120px; }
    .msg.deleted .body { color: var(--muted); font-style: italic; }
    .edited { color: var(--muted); font-size: 11px; }
    .reply-ref { font-size: 11px; color: var(--muted); border-left: 2px solid var(--accent); padding-left: 6px; margin-left: 44px; }
    .actions { display: none; gap: 4px; margin-left: auto; }
    .msg:hover .actions { display: flex; }
    .act { background: var(--bg); color: var(--muted); border: 1px solid var(--border); padding: 0 5px; font: inherit; font-size: 11px; cursor: pointer; }
    .act:hover { color: var(--fg); border-color: var(--accent); }
    .reactions { display: flex; flex-wrap: wrap; gap: 4px; margin-left: 44px; }
    .rx { background: rgba(122,162,247,.1); color: var(--fg); border: 1px solid var(--border); padding: 1px 6px; font: inherit; font-size: 11px; cursor: pointer; }
    .rx.mine { border-color: var(--accent); }
    aside { border-left: 1px solid var(--border); padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; min-height: 0; }
    aside h3 { margin: 0; font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; }
    #users { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
    #users li { cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .side-btn { margin-top: auto; background: transparent; color: var(--muted); border: 1px solid var(--border); padding: 5px; font: inherit; font-size: 12px; cursor: pointer; }
    .side-btn:hover { color: var(--fg); border-color: var(--accent); }
    #typing { min-height: 18px; padding: 2px 14px; font-size: 11px; color: var(--muted); border-top: 1px solid var(--border); }
    .composer-wrap { border-top: 1px solid var(--border); padding: 8px 14px; display: flex; flex-direction: column; gap: 6px; }
    #reply-bar { display: none; align-items: center; gap: 8px; font-size: 12px; color: var(--accent); background: rgba(122,162,247,.08); padding: 4px 8px; }
    #reply-bar button { background: none; border: none; color: var(--red); cursor: pointer; font: inherit; margin-left: auto; }
    form { display: flex; gap: 8px; align-items: center; }
    #input { flex: 1; background: var(--bg); color: var(--fg); border: 1px solid var(--border); padding: 8px 10px; font: inherit; }
    #input:focus { outline: none; border-color: var(--accent); }
    #send { background: var(--accent); color: var(--bg); border: none; padding: 8px 14px; font: inherit; font-weight: 700; cursor: pointer; }
    .meta-bar { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
    @media (max-width: 720px) {
      .main { grid-template-columns: 1fr; }
      aside { display: none; }
      .msg .actions { display: flex; opacity: .75; }
    }
  </style>
</head>
<body>
  <div class="app">
    <header>
      <strong>OWLCHAT</strong>
      <span id="room-label">#general</span>
      <span id="topic"></span>
      <span id="nick-label"></span>
      <span id="status">CONNECTING</span>
    </header>
    <nav class="rooms" id="rooms"></nav>
    <div class="main">
      <div id="transcript" role="log" aria-live="polite"></div>
      <aside>
        <h3>ONLINE <span id="user-count">0</span></h3>
        <ul id="users"></ul>
        <button class="side-btn" id="clear-btn" type="button">CLEAR LOCAL</button>
      </aside>
    </div>
    <div id="typing"></div>
    <div class="composer-wrap">
      <div id="reply-bar"><span id="reply-text"></span><button type="button" id="reply-cancel">✕</button></div>
      <form id="composer" autocomplete="off">
        <input id="input" maxlength="1000" placeholder="Message #general or /help">
        <button id="send" type="submit">SEND</button>
      </form>
      <div class="meta-bar">
        <span>/nick /me /join /rooms /users /ping /clear /help</span>
        <span id="counter">0/1000</span>
      </div>
    </div>
  </div>
  <script>
    (() => {
      "use strict";
      const DEFAULT_ROOMS = ${roomsJson};
      const $ = id => document.getElementById(id);
      const transcript = $("transcript");
      const input = $("input");
      const statusEl = $("status");
      const roomsEl = $("rooms");

      let room = new URLSearchParams(location.search).get("room") || DEFAULT_ROOMS[0] || "general";
      let socket = null;
      let reconnectTimer = null;
      let retryDelay = 500;
      let session = "";
      let latestId = 0;
      let cutoff = 0;
      let myNick = "";
      let events = [];
      let hasMore = false;
      let replyTarget = null;
      let editTarget = null;
      let seq = 0;
      let typingStopTimer = null;
      let pingStart = 0;
      const pending = new Map();

      const nickColor = n => {
        let h = 0;
        for (const c of (n || "").toLowerCase()) h = ((h * 31) + c.charCodeAt(0)) | 0;
        return \`hsl(\${Math.abs(h) % 360} 78% 72%)\`;
      };
      const fmtTime = ms => new Date(ms).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" });
      const clearKey = () => \`owlchat-clear-\${room}\`;

      function renderRooms() {
        roomsEl.replaceChildren();
        const all = DEFAULT_ROOMS.includes(room) ? DEFAULT_ROOMS : [...DEFAULT_ROOMS, room];
        for (const r of all) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "room-btn" + (r === room ? " active" : "");
          btn.textContent = "#" + r;
          btn.onclick = () => switchRoom(r);
          roomsEl.append(btn);
        }
      }

      function switchRoom(next) {
        if (!next || next === room) return;
        room = next.toLowerCase().replace(/^#+/, "");
        history.replaceState(null, "", "?room=" + encodeURIComponent(room));
        replyTarget = null;
        editTarget = null;
        updateReplyBar();
        events = [];
        hasMore = false;
        latestId = 0;
        $("room-label").textContent = "#" + room;
        input.placeholder = \`Message #\${room} or /help\`;
        renderRooms();
        renderMessages();
        connect();
      }

      function updateReplyBar() {
        const bar = $("reply-bar");
        if (editTarget) {
          bar.style.display = "flex";
          $("reply-text").textContent = \`Editing message #\${editTarget.id}\`;
        } else if (replyTarget) {
          bar.style.display = "flex";
          $("reply-text").textContent = \`Replying to \${replyTarget.nick}: \${replyTarget.text.slice(0, 60)}\`;
        } else {
          bar.style.display = "none";
        }
      }

      function renderMessages(keepScroll = false) {
        const prevHeight = transcript.scrollHeight;
        const nearBottom = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 90;
        transcript.replaceChildren();
        if (hasMore && events.length > 0) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "load-more";
          btn.textContent = "Load older messages";
          btn.onclick = () => {
            if (socket && socket.readyState === WebSocket.OPEN) {
              const oldest = events.find(e => e.id > 0);
              if (oldest) socket.send(JSON.stringify({ type: "history_before", beforeId: oldest.id, limit: 50 }));
            }
          };
          transcript.append(btn);
        }
        for (const ev of events) {
          if (ev.id && ev.id <= cutoff) continue;
          const row = document.createElement("div");
          row.className = "msg " + ev.kind + (ev.deleted ? " deleted" : "") + (ev.pending ? " pending" : "");

          if (ev.replyTo && ev.replyNick) {
            const ref = document.createElement("div");
            ref.className = "reply-ref";
            ref.textContent = \`↪ \${ev.replyNick}: \${ev.replyPreview || ""}\`;
            row.append(ref);
          }

          const line = document.createElement("div");
          line.className = "msg-line";
          const t = document.createElement("span");
          t.className = "time";
          t.textContent = \`[\${fmtTime(ev.time)}]\`;
          line.append(t);

          if (ev.kind === "message" || ev.kind === "action") {
            const n = document.createElement("span");
            n.className = "nick";
            n.textContent = ev.kind === "action" ? \`* \${ev.nick}\` : \`\${ev.nick}:\`;
            n.style.color = nickColor(ev.nick);
            n.onclick = () => {
              input.value = (input.value ? input.value + " " : "") + \`@\${ev.nick} \`;
              input.focus();
            };
            line.append(n);
          } else {
            const mark = document.createElement("span");
            mark.textContent = ev.kind === "notice" ? "!" : "***";
            line.append(mark);
          }

          const body = document.createElement("span");
          body.className = "body";
          body.textContent = ev.text;
          line.append(body);

          if (ev.editedAt && !ev.deleted) {
            const ed = document.createElement("span");
            ed.className = "edited";
            ed.textContent = "(edited)";
            line.append(ed);
          }

          if (ev.id > 0 && !ev.deleted && ev.kind !== "system" && ev.kind !== "notice") {
            const actions = document.createElement("span");
            actions.className = "actions";
            const mk = (label, fn) => {
              const b = document.createElement("button");
              b.type = "button";
              b.className = "act";
              b.textContent = label;
              b.onclick = fn;
              return b;
            };
            actions.append(mk("↩", () => { editTarget = null; replyTarget = ev; updateReplyBar(); input.focus(); }));
            actions.append(mk("👍", () => socket?.send(JSON.stringify({ type: "react", messageId: ev.id, emoji: "👍" }))));
            actions.append(mk("❤️", () => socket?.send(JSON.stringify({ type: "react", messageId: ev.id, emoji: "❤️" }))));
            if (ev.mine) {
              actions.append(mk("edit", () => { replyTarget = null; editTarget = ev; input.value = ev.text; updateReplyBar(); input.focus(); }));
              actions.append(mk("del", () => socket?.send(JSON.stringify({ type: "delete", messageId: ev.id }))));
            }
            line.append(actions);
          }
          row.append(line);

          const rxEntries = Object.entries(ev.reactions || {});
          if (rxEntries.length > 0 && !ev.deleted) {
            const rxWrap = document.createElement("div");
            rxWrap.className = "reactions";
            for (const [emoji, users] of rxEntries) {
              const b = document.createElement("button");
              b.type = "button";
              b.className = "rx" + (users.includes(myNick) ? " mine" : "");
              b.title = users.join(", ");
              b.textContent = \`\${emoji} \${users.length}\`;
              b.onclick = () => socket?.send(JSON.stringify({ type: "react", messageId: ev.id, emoji }));
              rxWrap.append(b);
            }
            row.append(rxWrap);
          }
          transcript.append(row);
        }
        if (keepScroll) transcript.scrollTop = transcript.scrollHeight - prevHeight;
        else if (nearBottom) transcript.scrollTop = transcript.scrollHeight;
      }

      function addNotice(text, time = Date.now()) {
        events.push({ id: 0, kind: "notice", nick: "", text, time });
        renderMessages();
      }

      function clearLocal() {
        cutoff = latestId;
        localStorage.setItem(clearKey(), JSON.stringify({ session, cutoff }));
        events = [];
        renderMessages();
      }

      function connect() {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        if (socket) { try { socket.close(); } catch {} socket = null; }
        statusEl.textContent = "CONNECTING";
        statusEl.className = "";
        const proto = location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(\`\${proto}//\${location.host}/ws?room=\${encodeURIComponent(room)}\`);
        socket = ws;

        ws.onmessage = e => {
          if (socket !== ws) return;
          let pkt;
          try { pkt = JSON.parse(e.data); } catch { return; }

          if (pkt.type === "hello") {
            session = pkt.session;
            latestId = pkt.latestId || 0;
            myNick = pkt.nick;
            $("room-label").textContent = "#" + pkt.room;
            $("topic").textContent = pkt.topic || "";
            $("nick-label").textContent = myNick;
            statusEl.textContent = "CONNECTED";
            statusEl.className = "ok";
            retryDelay = 500;
            try {
              const saved = JSON.parse(localStorage.getItem(clearKey()) || "{}");
              cutoff = saved.session === session ? Number(saved.cutoff) || 0 : 0;
            } catch { cutoff = 0; }
            events = Array.isArray(pkt.history) ? pkt.history : [];
            hasMore = events.length >= 50;
            renderUsers(pkt.users || []);
            renderMessages();

            const savedNick = localStorage.getItem("owlchat-nick");
            if (savedNick) ws.send(JSON.stringify({ type: "restore_nick", nick: savedNick }));
            const savedAuth = localStorage.getItem("owlchat-auth");
            if (savedAuth) ws.send(JSON.stringify({ type: "restore_auth", token: savedAuth }));
            else if (pkt.authorToken) localStorage.setItem("owlchat-auth", pkt.authorToken);
            const savedResume = localStorage.getItem("owlchat-resume");
            if (savedResume && savedResume !== pkt.resumeToken) {
              ws.send(JSON.stringify({ type: "resume_moderation", token: savedResume }));
            }
            if (pkt.resumeToken) localStorage.setItem("owlchat-resume", pkt.resumeToken);
          } else if (pkt.type === "history_page") {
            if (pkt.replace) {
              events = pkt.items || [];
              hasMore = Boolean(pkt.hasMore);
              renderMessages();
            } else {
              const existingIds = new Set(events.map(m => m.id));
              const older = (pkt.items || []).filter(m => !existingIds.has(m.id));
              events = [...older, ...events];
              hasMore = Boolean(pkt.hasMore);
              renderMessages(true);
            }
          } else if (pkt.type === "event") {
            latestId = Math.max(latestId, pkt.id || 0);
            if (pkt.clientId && pending.has(pkt.clientId)) {
              const idx = events.findIndex(m => m.clientId === pkt.clientId && m.pending);
              if (idx >= 0) events.splice(idx, 1);
              pending.delete(pkt.clientId);
            }
            events.push(pkt);
            if (events.length > 300) events = events.slice(-300);
            renderMessages();
          } else if (pkt.type === "ack") {
            if (pkt.status === "rejected" && pkt.clientId) {
              const idx = events.findIndex(m => m.clientId === pkt.clientId && m.pending);
              if (idx >= 0) events.splice(idx, 1);
              pending.delete(pkt.clientId);
              addNotice(\`Message rejected: \${pkt.reason || "error"}\`);
            }
          } else if (pkt.type === "reaction") {
            const m = events.find(x => x.id === pkt.messageId);
            if (m) { m.reactions = pkt.reactions || {}; renderMessages(); }
          } else if (pkt.type === "message_updated") {
            const m = events.find(x => x.id === pkt.id);
            if (m) { m.text = pkt.text; m.editedAt = pkt.editedAt; renderMessages(); }
          } else if (pkt.type === "message_deleted") {
            const m = events.find(x => x.id === pkt.id);
            if (m) { m.deleted = true; m.text = "[deleted]"; m.reactions = {}; renderMessages(); }
          } else if (pkt.type === "nick") {
            myNick = pkt.nick;
            $("nick-label").textContent = myNick;
            localStorage.setItem("owlchat-nick", myNick);
          } else if (pkt.type === "presence") {
            renderUsers(pkt.users || []);
          } else if (pkt.type === "typing") {
            const others = (pkt.users || []).filter(n => n !== myNick);
            $("typing").textContent = others.length ? \`\${others.join(", ")} typing…\` : "";
          } else if (pkt.type === "topic") {
            $("topic").textContent = pkt.topic || "";
          } else if (pkt.type === "switch_room") {
            switchRoom(pkt.room);
          } else if (pkt.type === "notice") {
            addNotice(pkt.text, pkt.time);
          } else if (pkt.type === "pong") {
            if (pingStart > 0) {
              addNotice(\`pong: \${Date.now() - pingStart} ms\`);
              pingStart = 0;
            }
          } else if (pkt.type === "clear") {
            clearLocal();
          }
        };

        ws.onclose = () => {
          if (socket !== ws) return;
          statusEl.textContent = "RECONNECTING";
          statusEl.className = "";
          reconnectTimer = setTimeout(() => { connect(); }, retryDelay);
          retryDelay = Math.min(retryDelay * 2, 10000);
        };
      }

      function renderUsers(users) {
        $("user-count").textContent = users.length;
        const ul = $("users");
        ul.replaceChildren();
        for (const u of users) {
          const li = document.createElement("li");
          li.textContent = u === myNick ? \`● \${u} (you)\` : \`● \${u}\`;
          li.style.color = nickColor(u);
          li.onclick = () => { input.value = (input.value ? input.value + " " : "") + \`@\${u} \`; input.focus(); };
          ul.append(li);
        }
      }

      $("reply-cancel").onclick = () => { replyTarget = null; editTarget = null; updateReplyBar(); };
      $("clear-btn").onclick = clearLocal;

      input.addEventListener("input", () => {
        $("counter").textContent = \`\${input.value.length}/1000\`;
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "typing", active: input.value.length > 0 }));
          clearTimeout(typingStopTimer);
          typingStopTimer = setTimeout(() => socket?.send(JSON.stringify({ type: "typing", active: false })), 2500);
        }
      });

      $("composer").addEventListener("submit", e => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text || !socket || socket.readyState !== WebSocket.OPEN) return;

        if (editTarget) {
          socket.send(JSON.stringify({ type: "edit", messageId: editTarget.id, text }));
          editTarget = null;
          updateReplyBar();
          input.value = "";
          $("counter").textContent = "0/1000";
          return;
        }
        if (text.toLowerCase() === "/clear") {
          clearLocal();
          input.value = "";
          $("counter").textContent = "0/1000";
          return;
        }
        if (text.toLowerCase() === "/ping") {
          pingStart = Date.now();
          socket.send(JSON.stringify({ type: "ping", ts: pingStart }));
          input.value = "";
          $("counter").textContent = "0/1000";
          return;
        }

        const isCmd = text.startsWith("/") && !text.toLowerCase().startsWith("/me ");
        if (!isCmd) {
          const clientId = \`web_\${++seq}_\${Date.now()}\`;
          pending.set(clientId, true);
          events.push({
            id: 0, clientId, pending: true, kind: text.startsWith("/me ") ? "action" : "message",
            nick: myNick, text: text.startsWith("/me ") ? text.slice(4) : text, time: Date.now(),
            replyTo: replyTarget?.id, replyNick: replyTarget?.nick, replyPreview: replyTarget?.text?.slice(0, 70),
          });
          renderMessages();
          socket.send(JSON.stringify({ type: "input", text, clientId, replyTo: replyTarget?.id }));
          replyTarget = null;
          updateReplyBar();
        } else {
          socket.send(JSON.stringify({ type: "input", text }));
        }
        input.value = "";
        $("counter").textContent = "0/1000";
        socket.send(JSON.stringify({ type: "typing", active: false }));
      });

      $("room-label").textContent = "#" + room;
      input.placeholder = \`Message #\${room} or /help\`;
      renderRooms();
      connect();
    })();
  </script>
</body>
</html>`;
}
