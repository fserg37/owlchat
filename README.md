# OwlChat

A fast, self-hostable terminal-style real-time chat system built for **omalauncher** (OWL widget) and the web, powered by **Cloudflare Workers + Durable Objects (SQLite)**.

Inspired by the protocol ideas of [OmaChat](https://chat.omachat.workers.dev/) (`tarikyolak/omachat`, MIT) and redesigned from the ground up with persistent rooms, replies, reactions, message editing/deletion, typing indicators, and a theme-aware OWL client.

## Features

### Server (Cloudflare Workers + Durable Objects)
- **WebSocket Hibernation API** — minimal cost on Cloudflare's free tier
- **Durable Object SQLite storage** — persistent message history (no 24h cutoff), reactions, room topic, and mutes
- **Multi-room architecture** — each room (`#general`, `#dev`, `#random`, `#ru`, or any custom slug) runs in its own Durable Object
- **Delivery ACKs** (`clientId` → `accepted` / `rejected` with structured reason)
- **Replies / quotes** (`replyTo`)
- **Emoji reactions** (toggle per user, synced live)
- **Edit & delete own messages** using SHA-256 hashed opaque `authorToken` (never exposed in UI)
- **History pagination** (`history_before`)
- **Typing indicators** (ephemeral, throttled)
- **Moderation & anti-abuse**: per-socket token-bucket rate limiter, 1000-char limit, Unicode nick validation, `resumeToken` mute continuity across reconnects, optional `ADMIN_TOKEN` for `/kick`, `/mute`, `/topic`
- **Built-in web client** served at `/` with strict CSP and zero external dependencies
- **Health endpoint** at `GET /health`

### OWL Widget (`widget/owlchat.owl`)
- Targets **OWL 29** (uses theme colors, `hash()` + `hsl()` deterministic nick colors, `strings { en, ru }` localization, multiline `Input`, `paste()`, `copy()`, `haptic()`, `notify()` on `@nick` mentions)
- **Rooms switcher** (`#general`, `#dev`, `#random`, `#ru` + `/join <room>`)
- **Optimistic delivery status** with per-message pending/confirmed/error feedback
- **Tap a message** to open quick action bar: Reply, React (`👍`, `❤️`, `😂`, `🔥`, `👀`), Copy, Edit/Delete (own messages)
- **Live typing indicator** & online users overlay
- **Encrypted secrets** (`authorToken`, `resumeToken`) stored by omalauncher
- **Clean offline-first toggle** & character counter (`len/1000`)

## Repository Structure

```text
owlchat/
├── docs/
│   ├── protocol.md          # Complete OwlChat v1 WebSocket protocol spec
│   └── omachat-notes.md     # Study notes on OmaChat v1.0 protocol & trade-offs
├── reference/
│   └── omachat-v1.0.0.owl   # Original MIT-licensed OmaChat widget kept for reference
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── wrangler.jsonc
│   ├── src/
│   │   ├── index.ts         # Worker router (/ws, /health, /)
│   │   ├── protocol.ts      # Shared types, validation & command helpers
│   │   ├── room.ts          # ChatRoom Durable Object (SQLite + WS Hibernation)
│   │   └── web.ts           # Embedded responsive terminal web client
│   └── test/
│       └── protocol.test.mjs
└── widget/
    └── owlchat.owl          # Upgraded omalauncher OWL widget
```

## Quick Start

### 1. Deploy the Server (Cloudflare Workers)

```bash
cd server
npm install
npm test
npm run typecheck
npx wrangler login
npx wrangler deploy
```

Optional secrets:
```bash
# Enable /kick, /mute, /topic admin commands
npx wrangler secret put ADMIN_TOKEN
```

### 2. Install the OWL Widget

1. Open `widget/owlchat.owl` and replace `owlchat.example.com` with your deployed Worker domain (e.g. `owlchat.<subdomain>.workers.dev`).
2. Copy the file to your omalauncher widgets folder:
   ```bash
   cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl
   owl-check ~/.config/omalauncher/widgets/owlchat.owl
   ```
3. The tile appears on your home screen within a second.

## RU (кратко)

**OwlChat** — свой чат для **omalauncher** (OWL-виджет) + лёгкий веб-клиент на базе **Cloudflare Workers + Durable Objects (SQLite)**.

Что улучшено по сравнению с OmaChat v1.0:
- постоянная история в SQLite вместо 24-часового окна на 100 сообщений;
- комнаты (`#general`, `#dev`, `#random`, `#ru` и произвольные через `/join`);
- ответы (replies), реакции (emoji), редактирование и удаление своих сообщений;
- индикатор печати (`typing`), пинг (`/ping`), пагинация истории;
- виджет на **OWL 29**: цвета по теме Omarchy, хеш-цвета ников, локализация `RU / EN`, многострочный ввод, счётчик символов, `paste()` / `copy()`, вибрация и уведомления при упоминании `@ник`.

## License

MIT — see [LICENSE](LICENSE).
