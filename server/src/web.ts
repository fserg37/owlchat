export function renderWebHtml(defaultRooms: string[], buildBranch = "1.2"): string {
  const roomsJson = JSON.stringify(defaultRooms);
  const buildBranchJson = JSON.stringify(buildBranch);
  return `<!doctype html>
<html lang="en" data-theme="system">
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
      --panel-2: #0d131b;
      --border: #243242;
      --fg: #d9e2ec;
      --muted: #7b8fa3;
      --accent: #7aa2f7;
      --accent-soft: rgba(122,162,247,.18);
      --green: #9ece6a;
      --yellow: #e0af68;
      --red: #f7768e;
      --cyan: #7dcfff;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    }
    html[data-theme="light"] {
      color-scheme: light;
      --bg: #edf1f5;
      --panel: #ffffff;
      --panel-2: #f4f7fa;
      --border: #cbd5e1;
      --fg: #1e293b;
      --muted: #64748b;
      --accent: #2563eb;
      --accent-soft: rgba(37,99,235,.12);
      --green: #16a34a;
      --yellow: #b45309;
      --red: #dc2626;
      --cyan: #0284c7;
    }
    @media (prefers-color-scheme: light) {
      html[data-theme="system"] {
        color-scheme: light;
        --bg: #edf1f5;
        --panel: #ffffff;
        --panel-2: #f4f7fa;
        --border: #cbd5e1;
        --fg: #1e293b;
        --muted: #64748b;
        --accent: #2563eb;
        --accent-soft: rgba(37,99,235,.12);
        --green: #16a34a;
        --yellow: #b45309;
        --red: #dc2626;
        --cyan: #0284c7;
      }
    }
    * { box-sizing: border-box; }
    html, body { height: 100%; margin: 0; background: var(--bg); color: var(--fg); font: 14px/1.45 var(--mono); }
    .app { display: grid; grid-template-rows: auto auto 1fr auto auto; height: 100%; max-width: 1180px; margin: 0 auto; border-inline: 1px solid var(--border); background: var(--panel); position: relative; }
    header { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
    header strong { color: var(--accent); letter-spacing: .04em; }
    #topic { color: var(--muted); font-size: 12px; flex: 1; min-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hdr-btn, .hdr-select { background: var(--panel-2); color: var(--fg); border: 1px solid var(--border); padding: 3px 7px; font: inherit; font-size: 11.5px; cursor: pointer; border-radius: 3px; }
    .hdr-btn:hover, .hdr-select:hover { border-color: var(--accent); }
    .hdr-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }
    .systems-panel { position: absolute; top: 48px; right: 8px; z-index: 20; width: min(440px, calc(100vw - 20px)); max-height: 72vh; overflow: auto; padding: 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); box-shadow: 0 8px 24px rgba(0,0,0,.4); }
    .systems-panel[hidden] { display: none; }
    .systems-info { color: var(--muted); font-size: 11px; margin: 4px 0 8px; }
    .system-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 8px; padding: 7px 0; border-top: 1px solid var(--border); }
    .system-name { font-weight: 700; }
    .system-meta { color: var(--muted); font-size: 11px; overflow-wrap: anywhere; }
    .system-actions { display: flex; flex-wrap: wrap; gap: 4px; grid-column: 1 / -1; }
    .system-btn { background: var(--panel-2); color: var(--fg); border: 1px solid var(--border); padding: 3px 7px; font: inherit; font-size: 11px; cursor: pointer; border-radius: 3px; }
    .system-btn:disabled { opacity: .5; cursor: default; }
    #status { font-size: 11px; padding: 2px 7px; border: 1px solid var(--border); color: var(--muted); border-radius: 3px; }
    #status.ok { color: var(--green); border-color: var(--green); }
    #nick-editor { display: none; gap: 6px; padding: 6px 12px; background: var(--panel-2); border-bottom: 1px solid var(--border); align-items: center; }
    #nick-editor input { background: var(--panel); color: var(--fg); border: 1px solid var(--border); padding: 4px 8px; font: inherit; font-size: 12px; width: 200px; max-width: 55vw; }
    .rooms-bar { display: flex; gap: 6px; padding: 6px 12px; border-bottom: 1px solid var(--border); align-items: center; flex-wrap: wrap; background: var(--panel-2); }
    .rooms-list { display: flex; gap: 5px; overflow-x: auto; flex: 1; min-width: 140px; align-items: center; }
    .room-btn { background: var(--panel); color: var(--muted); border: 1px solid var(--border); padding: 3px 8px; font: inherit; font-size: 12px; cursor: pointer; border-radius: 3px; white-space: nowrap; }
    .room-btn.active { color: #fff; background: var(--accent); border-color: var(--accent); font-weight: 700; }
    .room-create { display: flex; gap: 4px; align-items: center; }
    #room-input { background: var(--panel); color: var(--fg); border: 1px solid var(--border); padding: 3px 7px; font: inherit; font-size: 12px; width: 135px; border-radius: 3px; }
    .main { display: grid; grid-template-columns: 1fr 220px; min-height: 0; position: relative; }
    #transcript-wrap { position: relative; min-height: 0; display: flex; flex-direction: column; }
    #transcript { overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; flex: 1; min-height: 0; }
    #scroll-down { display: none; position: absolute; right: 16px; bottom: 12px; background: var(--accent); color: #fff; border: none; border-radius: 16px; padding: 6px 12px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.35); }
    .load-more { align-self: center; background: var(--panel-2); color: var(--accent); border: 1px solid var(--border); padding: 3px 10px; font: inherit; font-size: 12px; cursor: pointer; margin-bottom: 6px; border-radius: 3px; }
    .msg { display: flex; flex-direction: column; gap: 3px; padding: 4px 6px; border-radius: 4px; border-left: 2px solid transparent; }
    .msg:hover { background: var(--accent-soft); }
    .msg.mention { background: var(--accent-soft); border-left-color: var(--accent); }
    .msg.private { background: rgba(227, 179, 65, 0.12); border: 1px solid rgba(227, 179, 65, 0.45); border-left: 3px solid var(--yellow); }
    .priv-badge { font-size: 10px; font-weight: 700; color: var(--yellow); background: rgba(227, 179, 65, 0.16); padding: 0 5px; border-radius: 3px; }
    .sub-bar label.priv-chk { display: inline-flex; align-items: center; gap: 4px; color: var(--yellow); font-size: 11px; cursor: pointer; white-space: nowrap; }
    #users li { display: flex; align-items: center; justify-content: space-between; gap: 4px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #users li .u-priv { background: none; border: 1px solid var(--border); color: var(--yellow); border-radius: 3px; padding: 0 4px; font-size: 10px; cursor: pointer; flex: 0 0 auto; }
    .msg.pending { opacity: .6; }
    .msg.system { color: var(--yellow); font-size: 12px; }
    .msg.notice { color: var(--cyan); font-size: 12px; }
    .msg-line { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
    .time { color: var(--muted); font-size: 11px; flex: 0 0 auto; }
    .nick { font-weight: 700; cursor: pointer; }
    .body { white-space: pre-wrap; word-break: break-word; flex: 1; min-width: 120px; }
    .body a { color: var(--cyan); text-decoration: underline; }
    .mention-tag { background: var(--accent-soft); color: var(--accent); padding: 0 3px; border-radius: 3px; font-weight: 700; }
    .msg.deleted .body { color: var(--muted); font-style: italic; }
    .edited { color: var(--muted); font-size: 11px; }
    .tr-line { margin-left: 44px; font-size: 12px; color: var(--muted); border-left: 2px solid var(--cyan); padding-left: 6px; white-space: pre-wrap; word-break: break-word; }
    .img-preview { margin-left: 44px; max-width: min(360px, 80vw); max-height: 260px; border-radius: 4px; border: 1px solid var(--border); cursor: pointer; display: block; object-fit: contain; background: var(--panel-2); }
    .reply-ref { font-size: 11px; color: var(--muted); border-left: 2px solid var(--accent); padding-left: 6px; margin-left: 44px; }
    .actions { display: none; gap: 4px; margin-left: auto; }
    .msg:hover .actions { display: flex; }
    .act { background: var(--panel-2); color: var(--muted); border: 1px solid var(--border); padding: 0 5px; font: inherit; font-size: 11px; cursor: pointer; border-radius: 3px; }
    .act:hover { color: var(--fg); border-color: var(--accent); }
    .reactions { display: flex; flex-wrap: wrap; gap: 4px; margin-left: 44px; }
    .rx { background: var(--accent-soft); color: var(--fg); border: 1px solid var(--border); padding: 1px 6px; font: inherit; font-size: 11px; cursor: pointer; border-radius: 3px; }
    .rx.mine { border-color: var(--accent); }
    aside { border-left: 1px solid var(--border); padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; min-height: 0; background: var(--panel-2); }
    aside h3 { margin: 0; font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; align-items: center; }
    #users { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
    #users li { cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .side-btn { margin-top: auto; background: var(--panel); color: var(--muted); border: 1px solid var(--border); padding: 5px; font: inherit; font-size: 12px; cursor: pointer; border-radius: 3px; }
    .side-btn:hover { color: var(--fg); border-color: var(--accent); }
    #users-toggle { display: none; }
    #typing { min-height: 18px; padding: 2px 12px; font-size: 11px; color: var(--accent); border-top: 1px solid var(--border); }
    .composer-wrap { border-top: 1px solid var(--border); padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; background: var(--panel-2); }
    .sub-bar { display: none; align-items: center; gap: 8px; font-size: 12px; color: var(--accent); background: var(--accent-soft); padding: 4px 8px; border-radius: 3px; }
    .sub-bar input { flex: 1; background: var(--panel); color: var(--fg); border: 1px solid var(--border); padding: 4px 7px; font: inherit; font-size: 12px; }
    .sub-bar button { background: none; border: none; color: var(--red); cursor: pointer; font: inherit; margin-left: auto; }
    .cmd-menu { display: none; flex-wrap: wrap; gap: 4px; padding: 5px 6px; background: var(--panel); border: 1px solid var(--border); border-radius: 4px; }
    .cmd-item { background: var(--panel-2); color: var(--accent); border: 1px solid var(--border); padding: 3px 7px; font: inherit; font-size: 11.5px; cursor: pointer; border-radius: 3px; }
    .cmd-item:hover { border-color: var(--accent); background: var(--accent-soft); }
    .cmd-item span { color: var(--muted); font-size: 10.5px; }
    form { display: flex; gap: 6px; align-items: center; }
    #input { flex: 1; background: var(--panel); color: var(--fg); border: 1px solid var(--border); padding: 8px 10px; font: inherit; border-radius: 3px; }
    #input:focus, #room-input:focus { outline: none; border-color: var(--accent); }
    #send { background: var(--accent); color: #fff; border: none; padding: 8px 13px; font: inherit; font-weight: 700; cursor: pointer; border-radius: 3px; }
    .meta-bar { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); gap: 8px; }
    @media (max-width: 760px) {
      .main { grid-template-columns: 1fr; }
      aside { display: none; position: absolute; inset: 0 0 0 auto; width: 220px; z-index: 10; box-shadow: -4px 0 18px rgba(0,0,0,.35); }
      aside.open { display: flex; }
      #users-toggle { display: inline-block; }
      .msg .actions { display: flex; opacity: .8; }
      .tr-line, .reply-ref, .reactions, .img-preview { margin-left: 10px; }
    }
  </style>
</head>
<body>
  <div class="app">
    <header>
      <strong>OWLCHAT</strong>
      <span id="room-label">#general</span>
      <span id="topic"></span>
      <button class="hdr-btn" id="nick-btn" type="button" title="Change nickname">@guest</button>
      <select class="hdr-select" id="lang-select" title="Auto-translate language"></select>
      <button class="hdr-btn" id="tr-toggle" type="button" title="Toggle auto-translation">🌐 OFF</button>
      <label class="priv-chk" id="tr-priv-wrap" style="font-size:11px;display:inline-flex;align-items:center;gap:3px;color:var(--yellow);cursor:pointer;white-space:nowrap" title="Translate private messages (sends unencrypted text to Google Translate / Workers AI)"><input type="checkbox" id="tr-priv-chk"> 🔒 TR</label>
      <button class="hdr-btn" id="sound-btn" type="button" title="Mention sound">🔕</button>
      <button class="hdr-btn" id="theme-btn" type="button" title="Theme">◐ system</button>
      <button class="hdr-btn" id="systems-btn" type="button" aria-expanded="false">★ ${buildBranch}</button>
      <button class="hdr-btn" id="users-toggle" type="button">👥 0</button>
      <span id="status">CONNECTING</span>
    </header>
    <div class="systems-panel" id="systems-panel" role="dialog" aria-label="OwlChat systems" hidden></div>
    <div id="nick-editor">
      <input id="nick-input" maxlength="24" placeholder="New nickname">
      <button class="hdr-btn active" id="nick-save" type="button">SAVE</button>
      <button class="hdr-btn" id="nick-cancel" type="button">CANCEL</button>
    </div>
    <nav class="rooms-bar">
      <div class="rooms-list" id="rooms"></div>
      <div class="room-create">
        <input id="room-input" maxlength="24" placeholder="filter / +room">
        <button class="hdr-btn" id="room-go" type="button">+</button>
      </div>
    </nav>
    <div class="main">
      <div id="transcript-wrap">
        <div id="transcript" role="log" aria-live="polite"></div>
        <button id="scroll-down" type="button">↓ New</button>
      </div>
      <aside id="sidebar">
        <h3><span>ONLINE <span id="user-count">0</span></span><button class="hdr-btn" id="sidebar-close" type="button" style="display:none">✕</button></h3>
        <ul id="users"></ul>
        <button class="side-btn" id="clear-btn" type="button">CLEAR LOCAL</button>
      </aside>
    </div>
    <div id="typing"></div>
    <div class="composer-wrap">
      <div class="sub-bar" id="reply-bar"><span id="reply-text"></span><label class="priv-chk" id="priv-wrap" style="display:none"><input type="checkbox" id="priv-chk"> 🔒 Private</label><button type="button" id="reply-cancel">✕</button></div>
      <div class="sub-bar" id="img-bar">
        <span>🖼</span>
        <input id="img-input" maxlength="512" placeholder="https://… or upload">
        <label class="priv-chk" title="Upload image privately"><input type="checkbox" id="img-priv-chk"> 🔒</label>
        <button class="hdr-btn" id="file-btn" type="button" style="color:var(--fg);margin-left:0" title="Choose file">📁 File</button>
        <button class="hdr-btn" id="cam-btn" type="button" style="color:var(--fg);margin-left:0" title="Take photo">📷 Camera</button>
        <input id="file-input" type="file" accept="image/*" style="display:none">
        <input id="cam-input" type="file" accept="image/*" capture="environment" style="display:none">
        <button type="button" id="img-cancel">✕</button>
      </div>
      <div class="cmd-menu" id="cmd-menu"></div>
      <form id="composer" autocomplete="off">
        <button class="hdr-btn" id="img-btn" type="button" title="Attach image URL">🖼</button>
        <input id="input" maxlength="1000" placeholder="Message #general or /help">
        <button id="send" type="submit">SEND</button>
      </form>
      <div class="meta-bar">
        <span>/nick /me /lang /join /rooms /users /ping /clear /help</span>
        <span id="counter">0/1000</span>
      </div>
    </div>
  </div>
  <script>
    (() => {
      "use strict";
      const DEFAULT_ROOMS = ${roomsJson};
      const BUILD_BRANCH = ${buildBranchJson};
      const LANGS = [
        ["en","English"],["ru","Русский"],["kk","Қазақша"],["uk","Українська"],["be","Беларуская"],
        ["uz","Oʻzbek"],["ky","Кыргызча"],["az","Azərbaycan"],["hy","Հայերեն"],["ka","ქართული"],
        ["tr","Türkçe"],["de","Deutsch"],["fr","Français"],["es","Español"],["pt","Português"],
        ["it","Italiano"],["nl","Nederlands"],["pl","Polski"],["cs","Čeština"],["sk","Slovenčina"],
        ["ro","Română"],["bg","Български"],["sr","Српски"],["hr","Hrvatski"],["sl","Slovenščina"],
        ["hu","Magyar"],["el","Ελληνικά"],["sv","Svenska"],["no","Norsk"],["da","Dansk"],
        ["fi","Suomi"],["et","Eesti"],["lv","Latviešu"],["lt","Lietuvių"],["zh","中文"],
        ["ja","日本語"],["ko","한국어"],["vi","Tiếng Việt"],["th","ไทย"],["id","Bahasa Indonesia"],
        ["ms","Bahasa Melayu"],["tl","Filipino"],["hi","हिन्दी"],["bn","বাংলা"],["ur","اردو"],
        ["ar","العربية"],["fa","فارسی"],["he","עברית"],["sw","Kiswahili"],["ca","Català"]
      ];
      const THEMES = ["system", "dark", "light"];
      const $ = id => document.getElementById(id);
      const transcript = $("transcript");
      const input = $("input");
      const statusEl = $("status");
      const roomsEl = $("rooms");

      let room = new URLSearchParams(location.search).get("room") || DEFAULT_ROOMS[0] || "general";
      let savedRooms = [];
      try { savedRooms = JSON.parse(localStorage.getItem("owlchat-rooms") || "[]"); } catch {}
      let roomFilter = "";
      let themeMode = localStorage.getItem("owlchat-theme") || "system";
      let targetLang = localStorage.getItem("owlchat-lang") || (navigator.language || "en").slice(0, 2);
      if (!LANGS.some(([c]) => c === targetLang)) targetLang = "en";
      let autoTranslate = localStorage.getItem("owlchat-autotr") === "1";
      let translatePrivate = localStorage.getItem("owlchat-tr-priv") === "1";
      let soundOn = localStorage.getItem("owlchat-sound") === "1";

      let socket = null;
      let reconnectTimer = null;
      let retryDelay = 500;
      let session = "";
      let latestId = 0;
      let cutoff = 0;
      let unreadCount = 0;
      let myNick = "";
      let events = [];
      let translations = {};
      let hasMore = false;
      let replyTarget = null;
      let editTarget = null;
      let privateTarget = "";
      let attachedImg = "";
      let seq = 0;
      let typingStopTimer = null;
      let pingStart = 0;
      const pending = new Map();

      function applyTheme() {
        document.documentElement.setAttribute("data-theme", themeMode);
        $("theme-btn").textContent = (themeMode === "light" ? "☀ " : themeMode === "dark" ? "🌙 " : "◐ ") + themeMode;
      }

      function systemTargetUrl(system) {
        const raw = system.active && system.productionUrl ? system.productionUrl : system.url;
        const target = new URL(raw);
        if (target.protocol !== "https:" || !target.hostname.endsWith(".workers.dev")) {
          throw new Error("This system has an invalid URL.");
        }
        target.search = "";
        target.hash = "";
        return target;
      }

      async function loadSystems() {
        const panel = $("systems-panel");
        panel.replaceChildren();
        const title = document.createElement("strong");
        title.textContent = \`Systems · widget \${BUILD_BRANCH}\`;
        panel.append(title);
        const info = document.createElement("div");
        info.className = "systems-info";
        info.textContent = "Loading current ratings…";
        panel.append(info);
        try {
          const response = await fetch("https://owlchat.omch.workers.dev/systems", { cache: "no-store" });
          if (!response.ok) throw new Error(\`Systems API returned HTTP \${response.status}.\`);
          const catalog = await response.json();
          if (!catalog.ok || !Array.isArray(catalog.systems)) throw new Error("Systems API returned an invalid catalog.");
          info.textContent = \`Week ends \${new Date(catalog.week.endsAt).toLocaleString()} · \${catalog.week.voters}/\${catalog.week.minimumVotes} minimum votes. Promotion needs >50%.\`;
          const election = document.createElement("div");
          election.className = "systems-info";
          election.textContent = catalog.election.winner
            ? \`Last winner: \${catalog.election.winner.branch} (\${catalog.election.winner.votes}/\${catalog.election.voters}); promotion runs Monday UTC.\`
            : \`No qualified winner last week; production remains \${catalog.activeBranch}.\`;
          panel.append(election);

          for (const system of catalog.systems) {
            const row = document.createElement("div");
            row.className = "system-row";
            const name = document.createElement("div");
            name.className = "system-name";
            name.textContent = \`\${system.branch}\${system.active ? " · production" : ""}\`;
            const meta = document.createElement("div");
            meta.className = "system-meta";
            meta.textContent = \`\${system.ready ? "READY" : "OFFLINE"} · \${system.votes}/\${catalog.week.voters} votes · \${system.commit.slice(0, 7)}\`;
            const actions = document.createElement("div");
            actions.className = "system-actions";
            const addButton = (label, action, disabled = false) => {
              const button = document.createElement("button");
              button.type = "button";
              button.className = "system-btn";
              button.textContent = label;
              button.disabled = disabled;
              button.addEventListener("click", action);
              actions.append(button);
            };
            addButton("Use", () => {
              const target = systemTargetUrl(system);
              target.searchParams.set("room", room);
              location.assign(target.toString());
            }, !system.ready);
            addButton("Vote", async () => {
              const token = localStorage.getItem("owlchat-auth");
              if (!token) {
                info.textContent = "Connect to chat first to get your voter identity.";
                return;
              }
              try {
                const voteResponse = await fetch("https://owlchat.omch.workers.dev/systems/vote", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ token, branch: system.branch, commit: system.commit }),
                });
                const result = await voteResponse.json();
                if (!voteResponse.ok || !result.ok) throw new Error(result.error || \`HTTP \${voteResponse.status}\`);
                await loadSystems();
              } catch (error) {
                info.textContent = \`Vote failed: \${error.message}\`;
              }
            }, !system.ready);
            addButton("Share", async () => {
              try {
                const target = systemTargetUrl(system);
                target.searchParams.set("room", room);
                if (navigator.share) await navigator.share({ title: \`OwlChat \${system.branch}\`, url: target.toString() });
                else {
                  await navigator.clipboard.writeText(target.toString());
                  info.textContent = "System link copied.";
                }
              } catch (error) {
                info.textContent = \`Could not share: \${error.message}\`;
              }
            }, !system.ready);
            addButton("Get widget", () => {
              if (!confirm(\`Download the \${system.branch} widget? Import it manually in omalauncher.\`)) return;
              const download = new URL(\`https://github.com/fserg37/owlchat/raw/refs/heads/\${encodeURIComponent(system.branch)}/widget/owlchat.owl\`);
              window.open(download.toString(), "_blank", "noopener,noreferrer");
            });
            row.append(name, meta, actions);
            panel.append(row);
          }
        } catch (error) {
          info.textContent = \`Could not load systems: \${error.message}\`;
        }
      }

      function playPing() {
        if (!soundOn) return;
        try {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 880;
          gain.gain.value = 0.06;
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(); osc.stop(ctx.currentTime + 0.12);
        } catch {}
      }

      function updateTitle() {
        document.title = (unreadCount > 0 ? \`(\${unreadCount}) \` : "") + \`OwlChat — #\${room}\`;
      }

      const nickColor = n => {
        let h = 0;
        for (const c of (n || "").toLowerCase()) h = ((h * 31) + c.charCodeAt(0)) | 0;
        return \`hsl(\${Math.abs(h) % 360} 72% \${themeMode === "light" ? "38%" : "72%"})\`;
      };
      const fmtTime = ms => new Date(ms).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" });
      const clearKey = () => \`owlchat-clear-\${room}\`;
      const isHttpsUrl = u => { try { return new URL(u).protocol === "https:"; } catch { return false; } };

      function appendRichText(container, text) {
        const tokenRe = /(https:\\/\\/[^\\s<>"]+|@[A-Za-z0-9_\\u0400-\\u04FF.-]+)/g;
        let last = 0;
        let m;
        while ((m = tokenRe.exec(text)) !== null) {
          if (m.index > last) container.append(text.slice(last, m.index));
          const tok = m[0];
          if (tok.startsWith("https://") && isHttpsUrl(tok)) {
            const a = document.createElement("a");
            a.href = tok; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = tok;
            container.append(a);
          } else if (tok.startsWith("@")) {
            const span = document.createElement("span");
            span.className = "mention-tag";
            span.textContent = tok;
            container.append(span);
          } else {
            container.append(tok);
          }
          last = m.index + tok.length;
        }
        if (last < text.length) container.append(text.slice(last));
      }

      function allRooms() {
        const set = new Set([...DEFAULT_ROOMS, ...savedRooms, room]);
        return [...set];
      }

      function renderRooms() {
        roomsEl.replaceChildren();
        const q = roomFilter.trim().toLowerCase().replace(/^#+/, "");
        const list = allRooms().filter(r => !q || r.includes(q));
        for (const r of list) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "room-btn" + (r === room ? " active" : "");
          btn.textContent = "#" + r;
          btn.onclick = () => switchRoom(r);
          roomsEl.append(btn);
        }
      }

      function switchRoom(next) {
        const slug = (next || "").trim().toLowerCase().replace(/^#+/, "");
        if (!/^[a-z0-9][a-z0-9_-]{0,23}$/.test(slug)) return;
        if (!DEFAULT_ROOMS.includes(slug) && !savedRooms.includes(slug)) {
          savedRooms.push(slug);
          localStorage.setItem("owlchat-rooms", JSON.stringify(savedRooms.slice(-20)));
        }
        if (slug === room) return;
        room = slug;
        roomFilter = "";
        $("room-input").value = "";
        history.replaceState(null, "", "?room=" + encodeURIComponent(room));
        replyTarget = null; editTarget = null; privateTarget = ""; unreadCount = 0;
        updateReplyBar();
        events = []; translations = {}; hasMore = false; latestId = 0;
        $("room-label").textContent = "#" + room;
        input.placeholder = \`Message #\${room} or /help\`;
        updateTitle();
        renderRooms();
        renderMessages();
        connect();
      }

      function updateReplyBar() {
        const bar = $("reply-bar");
        const privWrap = $("priv-wrap");
        const privChk = $("priv-chk");
        if (editTarget) {
          bar.style.display = "flex";
          privWrap.style.display = "none";
          $("reply-text").textContent = \`Editing message #\${editTarget.id}\`;
        } else if (replyTarget || privateTarget) {
          bar.style.display = "flex";
          privWrap.style.display = "inline-flex";
          const targetNick = privateTarget || replyTarget?.nick || "";
          privChk.checked = Boolean(privateTarget);
          if (privateTarget) {
            $("reply-text").textContent = \`🔒 Private to @\${privateTarget}\` + (replyTarget ? \` (re: \${replyTarget.text.slice(0, 40)})\` : "");
          } else {
            $("reply-text").textContent = \`Replying to \${replyTarget.nick}: \${replyTarget.text.slice(0, 60)}\`;
          }
          if ($("img-priv-chk") && privateTarget) $("img-priv-chk").checked = true;
          privChk.onchange = () => {
            privateTarget = privChk.checked ? targetNick : "";
            updateReplyBar();
          };
        } else {
          bar.style.display = "none";
          privWrap.style.display = "none";
        }
      }

      function isNearBottom() {
        return transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 100;
      }

      function renderMessages(keepScroll = false) {
        const prevHeight = transcript.scrollHeight;
        const nearBottom = isNearBottom();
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
          const isMention = myNick && ev.kind === "message" && ev.nick !== myNick && (ev.text || "").toLowerCase().includes("@" + myNick.toLowerCase());
          const row = document.createElement("div");
          row.className = "msg " + ev.kind + (ev.deleted ? " deleted" : "") + (ev.pending ? " pending" : "") + (ev.private ? " private" : isMention ? " mention" : "");

          if (ev.private && !ev.deleted) {
            const pb = document.createElement("span");
            pb.className = "priv-badge";
            pb.textContent = \`🔒 PRIVATE \${ev.nick} → @\${ev.privateToNick || ""}\`;
            row.append(pb);
          }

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
            n.onclick = () => { input.value = (input.value ? input.value + " " : "") + \`@\${ev.nick} \`; input.focus(); };
            line.append(n);
          } else {
            const mark = document.createElement("span");
            mark.textContent = ev.kind === "notice" ? "!" : "***";
            line.append(mark);
          }

          const body = document.createElement("span");
          body.className = "body";
          if (ev.deleted) body.textContent = ev.text;
          else appendRichText(body, ev.text || "");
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
              b.type = "button"; b.className = "act"; b.textContent = label; b.onclick = fn;
              return b;
            };
            actions.append(mk("↩", () => { editTarget = null; replyTarget = ev; privateTarget = ev.private ? (ev.mine ? (ev.privateToNick || ev.nick) : ev.nick) : ""; updateReplyBar(); input.focus(); }));
            if (ev.nick && ev.nick !== myNick) {
              actions.append(mk("🔒", () => { editTarget = null; replyTarget = ev; privateTarget = ev.nick; updateReplyBar(); input.focus(); }));
            }
            actions.append(mk("👍", () => socket?.send(JSON.stringify({ type: "react", messageId: ev.id, emoji: "👍" }))));
            actions.append(mk("❤️", () => socket?.send(JSON.stringify({ type: "react", messageId: ev.id, emoji: "❤️" }))));
            actions.append(mk("copy", () => navigator.clipboard?.writeText(ev.text || "")));
            if (ev.mine) {
              actions.append(mk("edit", () => { replyTarget = null; editTarget = ev; input.value = ev.text; updateReplyBar(); input.focus(); }));
              actions.append(mk("del", () => socket?.send(JSON.stringify({ type: "delete", messageId: ev.id }))));
            }
            line.append(actions);
          }
          row.append(line);

          const trText = translations[ev.id];
          if (autoTranslate && trText && !ev.deleted) {
            const tr = document.createElement("div");
            tr.className = "tr-line";
            tr.textContent = \`🌐 [\${targetLang}] \${trText}\`;
            row.append(tr);
          }

          if (ev.imageUrl && !ev.deleted && isHttpsUrl(ev.imageUrl)) {
            const img = document.createElement("img");
            img.className = "img-preview";
            img.src = ev.imageUrl;
            img.alt = "attachment";
            img.loading = "lazy";
            img.onclick = () => window.open(ev.imageUrl, "_blank", "noopener,noreferrer");
            row.append(img);
          }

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
        $("scroll-down").style.display = isNearBottom() ? "none" : "block";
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

      function syncLangToServer() {
        $("tr-toggle").textContent = autoTranslate ? \`🌐 \${targetLang.toUpperCase()}\` : "🌐 OFF";
        $("tr-toggle").classList.toggle("active", autoTranslate);
        if ($("tr-priv-chk")) $("tr-priv-chk").checked = translatePrivate;
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({
            type: "set_lang",
            lang: autoTranslate ? targetLang : "",
            translatePrivate: translatePrivate
          }));
        }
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
            $("nick-btn").textContent = "@" + myNick;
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

            const savedAuth = localStorage.getItem("owlchat-auth");
            if (savedAuth) ws.send(JSON.stringify({ type: "restore_auth", token: savedAuth }));
            else if (pkt.authorToken) localStorage.setItem("owlchat-auth", pkt.authorToken);
            const savedNick = localStorage.getItem("owlchat-nick");
            if (savedNick) ws.send(JSON.stringify({ type: "restore_nick", nick: savedNick }));
            const savedResume = localStorage.getItem("owlchat-resume");
            if (savedResume && savedResume !== pkt.resumeToken) {
              ws.send(JSON.stringify({ type: "resume_moderation", token: savedResume }));
            }
            if (pkt.resumeToken) localStorage.setItem("owlchat-resume", pkt.resumeToken);
            if (autoTranslate) syncLangToServer();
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
            if (document.hidden && pkt.kind === "message" && pkt.nick !== myNick) {
              unreadCount++;
              updateTitle();
            }
            if (myNick && pkt.kind === "message" && pkt.nick !== myNick && (pkt.text || "").toLowerCase().includes("@" + myNick.toLowerCase())) {
              playPing();
            }
            renderMessages();
          } else if (pkt.type === "translation") {
            if (pkt.lang === targetLang && pkt.id) {
              translations[pkt.id] = pkt.text;
              renderMessages();
            }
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
            if (m) { m.text = pkt.text; m.editedAt = pkt.editedAt; delete translations[pkt.id]; renderMessages(); }
          } else if (pkt.type === "message_deleted") {
            const m = events.find(x => x.id === pkt.id);
            if (m) { m.deleted = true; m.text = "[deleted]"; m.imageUrl = null; m.reactions = {}; delete translations[pkt.id]; renderMessages(); }
          } else if (pkt.type === "nick") {
            myNick = pkt.nick;
            $("nick-btn").textContent = "@" + myNick;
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
            if (pingStart > 0) { addNotice(\`pong: \${Date.now() - pingStart} ms\`); pingStart = 0; }
          } else if (pkt.type === "clear") {
            clearLocal();
          } else if (pkt.type === "admin") {
            addNotice("Admin mode: " + (pkt.isAdmin ? "ON" : "OFF"));
          }
        };

        ws.onclose = () => {
          if (socket !== ws) return;
          statusEl.textContent = "RECONNECTING";
          statusEl.className = "";
          reconnectTimer = setTimeout(() => connect(), retryDelay);
          retryDelay = Math.min(retryDelay * 2, 10000);
        };
      }

      function renderUsers(users) {
        $("user-count").textContent = users.length;
        $("users-toggle").textContent = \`👥 \${users.length}\`;
        const ul = $("users");
        ul.replaceChildren();
        for (const u of users) {
          const li = document.createElement("li");
          const nameSpan = document.createElement("span");
          nameSpan.textContent = u === myNick ? \`● \${u} (you)\` : \`● \${u}\`;
          nameSpan.style.color = nickColor(u);
          nameSpan.style.flex = "1";
          nameSpan.onclick = () => { input.value = (input.value ? input.value + " " : "") + \`@\${u} \`; $("sidebar").classList.remove("open"); input.focus(); };
          li.append(nameSpan);
          if (u !== myNick) {
            const pm = document.createElement("button");
            pm.type = "button";
            pm.className = "u-priv";
            pm.textContent = "🔒";
            pm.title = "Private message to @" + u;
            pm.onclick = e => {
              e.stopPropagation();
              editTarget = null; replyTarget = null; privateTarget = u;
              if ($("img-priv-chk")) $("img-priv-chk").checked = true;
              updateReplyBar();
              $("sidebar").classList.remove("open");
              input.focus();
            };
            li.append(pm);
          }
          ul.append(li);
        }
      }

      // Populate language selector
      for (const [code, label] of LANGS) {
        const opt = document.createElement("option");
        opt.value = code; opt.textContent = \`\${code} · \${label}\`;
        if (code === targetLang) opt.selected = true;
        $("lang-select").append(opt);
      }

      $("lang-select").onchange = e => {
        targetLang = e.target.value;
        localStorage.setItem("owlchat-lang", targetLang);
        translations = {};
        if (autoTranslate) syncLangToServer();
        renderMessages();
      };
      $("tr-toggle").onclick = () => {
        autoTranslate = !autoTranslate;
        localStorage.setItem("owlchat-autotr", autoTranslate ? "1" : "0");
        translations = {};
        syncLangToServer();
        renderMessages();
      };
      if ($("tr-priv-chk")) {
        $("tr-priv-chk").onchange = e => {
          if (e.target.checked) {
            const ok = confirm("Private messages are private only inside this chat (not end-to-end encrypted). Auto-translate sends unencrypted original and translated text to Google Translate / Workers AI. Enable translation for private messages?");
            if (!ok) { e.target.checked = false; return; }
          }
          translatePrivate = Boolean(e.target.checked);
          localStorage.setItem("owlchat-tr-priv", translatePrivate ? "1" : "0");
          translations = {};
          syncLangToServer();
          if (translatePrivate) addNotice("Private auto-translate ON (text sent to Google Translate / Workers AI).");
          renderMessages();
        };
      }
      $("theme-btn").onclick = () => {
        themeMode = THEMES[(THEMES.indexOf(themeMode) + 1) % THEMES.length];
        localStorage.setItem("owlchat-theme", themeMode);
        const systemsButton = $("systems-btn");
        const systemsPanel = $("systems-panel");
        systemsButton.addEventListener("click", async () => {
          systemsPanel.hidden = !systemsPanel.hidden;
          systemsButton.setAttribute("aria-expanded", String(!systemsPanel.hidden));
          if (!systemsPanel.hidden) await loadSystems();
        });
        document.addEventListener("click", event => {
          if (!systemsPanel.hidden && !systemsPanel.contains(event.target) && event.target !== systemsButton) {
            systemsPanel.hidden = true;
            systemsButton.setAttribute("aria-expanded", "false");
          }
        });

        applyTheme();
        renderMessages();
      };
      $("sound-btn").textContent = soundOn ? "🔔" : "🔕";
      $("sound-btn").onclick = () => {
        soundOn = !soundOn;
        localStorage.setItem("owlchat-sound", soundOn ? "1" : "0");
        $("sound-btn").textContent = soundOn ? "🔔" : "🔕";
      };

      $("nick-btn").onclick = () => {
        const open = $("nick-editor").style.display === "flex";
        $("nick-editor").style.display = open ? "none" : "flex";
        if (!open) { $("nick-input").value = myNick; $("nick-input").focus(); }
      };
      $("nick-cancel").onclick = () => { $("nick-editor").style.display = "none"; };
      const submitNick = () => {
        const next = $("nick-input").value.trim();
        if (!next) return;
        localStorage.setItem("owlchat-nick", next);
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "input", text: "/nick " + next }));
        }
        $("nick-editor").style.display = "none";
      };
      $("nick-save").onclick = submitNick;
      $("nick-input").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); submitNick(); } });

      $("room-input").addEventListener("input", e => { roomFilter = e.target.value; renderRooms(); });
      $("room-input").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); switchRoom(e.target.value); } });
      $("room-go").onclick = () => switchRoom($("room-input").value);

      $("users-toggle").onclick = () => { $("sidebar").classList.toggle("open"); $("sidebar-close").style.display = "inline-block"; };
      $("sidebar-close").onclick = () => { $("sidebar").classList.remove("open"); };
      $("scroll-down").onclick = () => { transcript.scrollTop = transcript.scrollHeight; $("scroll-down").style.display = "none"; };
      transcript.addEventListener("scroll", () => { $("scroll-down").style.display = isNearBottom() ? "none" : "block"; });
      document.addEventListener("visibilitychange", () => { if (!document.hidden) { unreadCount = 0; updateTitle(); } });

      $("img-btn").onclick = () => {
        const open = $("img-bar").style.display === "flex";
        $("img-bar").style.display = open ? "none" : "flex";
        if (!open) $("img-input").focus();
      };
      $("img-cancel").onclick = () => { attachedImg = ""; $("img-input").value = ""; $("img-bar").style.display = "none"; };
      $("reply-cancel").onclick = () => { replyTarget = null; editTarget = null; privateTarget = ""; updateReplyBar(); };
      $("clear-btn").onclick = clearLocal;

      const COMMANDS = [
        ["/help", "commands", true],
        ["/nick", "<name>", false],
        ["/me", "<action>", false],
        ["/join", "<room>", false],
        ["/w", "<nick> <msg>", false],
        ["/lang", "<code>", false],
        ["/users", "online", true],
        ["/rooms", "list", true],
        ["/topic", "[text]", false],
        ["/auth", "<token>", false],
        ["/ping", "latency", true],
        ["/clear", "local", true]
      ];
      function renderCmdMenu(val) {
        const menu = $("cmd-menu");
        if (!val.startsWith("/") || val.includes(" ")) { menu.style.display = "none"; return; }
        const q = val.toLowerCase();
        const matches = COMMANDS.filter(([c]) => c.startsWith(q));
        if (!matches.length) { menu.style.display = "none"; return; }
        menu.replaceChildren();
        for (const [cmd, desc, runNow] of matches) {
          const b = document.createElement("button");
          b.type = "button"; b.className = "cmd-item";
          b.innerHTML = cmd + " <span>" + desc + "</span>";
          b.onclick = () => {
            if (runNow) { input.value = cmd; $("composer").requestSubmit(); }
            else { input.value = cmd + " "; input.focus(); }
            menu.style.display = "none";
          };
          menu.append(b);
        }
        menu.style.display = "flex";
      }

      async function uploadPickedFile(file) {
        if (!file) return;
        addNotice("Uploading image…");
        try {
          const objUrl = URL.createObjectURL(file);
          const img = await new Promise((res, rej) => {
            const el = new Image();
            el.onload = () => res(el);
            el.onerror = rej;
            el.src = objUrl;
          });
          let b64 = "";
          const tries = [
            [1024, 0.78],
            [1024, 0.6],
            [768, 0.65],
            [640, 0.55]
          ];
          for (const [maxDim, q] of tries) {
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const c = document.createElement("canvas");
            c.width = Math.max(1, Math.round((img.width || 1) * scale));
            c.height = Math.max(1, Math.round((img.height || 1) * scale));
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            b64 = c.toDataURL("image/jpeg", q).split(",")[1] || "";
            if (b64.length > 0 && b64.length <= 450000) break;
          }
          URL.revokeObjectURL(objUrl);
          if (!b64 || b64.length > 470000) {
            addNotice("Image is too large even after compression.");
            return;
          }
          const isPrivUpload = Boolean($("img-priv-chk")?.checked || privateTarget);
          const resp = await fetch("/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ room, mime: "image/jpeg", dataBase64: b64, private: isPrivUpload })
          });
          const out = await resp.json();
          if (out && out.ok && out.url) {
            $("img-input").value = out.url;
            attachedImg = out.url;
            try { await navigator.clipboard.writeText(out.url); } catch {}
            addNotice((isPrivUpload ? "🔒 Private image ready" : "Image ready") + " — press SEND (URL copied).");
            input.focus();
          } else {
            addNotice("Upload failed: " + (out?.error || resp.status));
          }
        } catch (err) {
          addNotice("Upload error.");
        }
      }
      $("file-btn").onclick = () => $("file-input").click();
      $("cam-btn").onclick = () => $("cam-input").click();
      $("file-input").onchange = e => { uploadPickedFile(e.target.files?.[0]); e.target.value = ""; };
      $("cam-input").onchange = e => { uploadPickedFile(e.target.files?.[0]); e.target.value = ""; };
      const qsParams = new URLSearchParams(location.search);
      if (qsParams.get("upload") === "1") {
        $("img-bar").style.display = "flex";
      }
      if (qsParams.get("private") === "1" && $("img-priv-chk")) {
        $("img-priv-chk").checked = true;
      }

      input.addEventListener("input", () => {
        $("counter").textContent = \`\${input.value.length}/1000\`;
        renderCmdMenu(input.value);
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "typing", active: input.value.length > 0 }));
          clearTimeout(typingStopTimer);
          typingStopTimer = setTimeout(() => socket?.send(JSON.stringify({ type: "typing", active: false })), 2500);
        }
      });

      $("composer").addEventListener("submit", e => {
        e.preventDefault();
        const text = input.value.trim();
        attachedImg = $("img-input").value.trim();
        if ((!text && !attachedImg) || !socket || socket.readyState !== WebSocket.OPEN) return;

        if (editTarget) {
          socket.send(JSON.stringify({ type: "edit", messageId: editTarget.id, text }));
          editTarget = null; updateReplyBar();
          input.value = ""; $("counter").textContent = "0/1000";
          return;
        }
        if (text.toLowerCase() === "/clear") {
          clearLocal(); input.value = ""; $("counter").textContent = "0/1000"; return;
        }
        if (text.toLowerCase() === "/ping") {
          pingStart = Date.now();
          socket.send(JSON.stringify({ type: "ping", ts: pingStart }));
          input.value = ""; $("counter").textContent = "0/1000"; return;
        }

        const isCmd = text.startsWith("/") && !text.toLowerCase().startsWith("/me ") && !text.toLowerCase().startsWith("/w ") && !text.toLowerCase().startsWith("/pm ");
        if (!isCmd) {
          const clientId = \`web_\${++seq}_\${Date.now()}\`;
          const img = attachedImg && isHttpsUrl(attachedImg) ? attachedImg : null;
          const whisperMatch = !privateTarget ? text.match(/^!@([^\\s]+)(?:\\s+([\\s\\S]*))?$/) : null;
          const privTo = privateTarget || (whisperMatch ? whisperMatch[1] : "");
          const displayText = whisperMatch ? (whisperMatch[2] || img || "") : (text || img || "");
          pending.set(clientId, true);
          events.push({
            id: 0, clientId, pending: true, kind: text.startsWith("/me ") ? "action" : "message",
            nick: myNick, text: text.startsWith("/me ") ? text.slice(4) : displayText, imageUrl: img, time: Date.now(),
            replyTo: replyTarget?.id, replyNick: replyTarget?.nick, replyPreview: replyTarget?.text?.slice(0, 70),
            private: Boolean(privTo), privateToNick: privTo || undefined,
          });
          renderMessages();
          socket.send(JSON.stringify({
            type: "input",
            text: text || img || "",
            imageUrl: img || undefined,
            clientId,
            replyTo: replyTarget?.id,
            privateTo: privateTarget || undefined,
          }));
          replyTarget = null; privateTarget = ""; attachedImg = ""; $("img-input").value = ""; $("img-bar").style.display = "none";
          if ($("img-priv-chk")) $("img-priv-chk").checked = false;
          updateReplyBar();
        } else {
          socket.send(JSON.stringify({ type: "input", text }));
        }
        input.value = ""; $("counter").textContent = "0/1000";
        socket.send(JSON.stringify({ type: "typing", active: false }));
      });

      applyTheme();
      syncLangToServer();
      $("room-label").textContent = "#" + room;
      input.placeholder = \`Message #\${room} or /help\`;
      updateTitle();
      renderRooms();
      connect();
    })();
  </script>
</body>
</html>`;
}
