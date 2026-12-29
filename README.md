# OwlChat

**Language:** **English** | [Русский](docs/readme/README.ru.md) | [Қазақша](docs/readme/README.kk.md) | [Українська](docs/readme/README.uk.md) | [Беларуская](docs/readme/README.be.md) | [中文](docs/readme/README.zh.md) | [Español](docs/readme/README.es.md) | [हिन्दी](docs/readme/README.hi.md) | [العربية](docs/readme/README.ar.md) | [Français](docs/readme/README.fr.md) | [Português](docs/readme/README.pt.md) | [বাংলা](docs/readme/README.bn.md) | [日本語](docs/readme/README.ja.md) | [Deutsch](docs/readme/README.de.md) | [Türkçe](docs/readme/README.tr.md)

**OwlChat** (v1.2.7) is a fast, self-hostable terminal-style real-time chat system for **omalauncher** (native OWL 29 widget) and the **web**, powered by **Cloudflare Workers + Durable Objects (SQLite)**.

Inspired by the protocol ideas of [OmaChat](https://chat.omachat.workers.dev/) (`tarikyolak/omachat`, MIT) and significantly expanded with persistent multi-room history, private messages and private images, auto-translation across 50 languages, camera/file uploads, slash command menus, moderation tools, and themes.

---

## Detailed Feature Overview

### 1. Multi-Room Real-Time Architecture
- **WebSocket Hibernation API** on Cloudflare Durable Objects for low latency and minimal cost on the free tier.
- **Persistent SQLite storage per room** (no 24-hour expiration or 100-message cap), with `history_before` pagination to load older messages.
- **Custom rooms & quick filter**: built-in rooms (`#general`, `#dev`, `#random`, `#ru`) plus live room filtering and creating/joining any custom room slug (`^[a-z0-9][a-z0-9_-]{0,23}$`) via the `+` button or `/join <room>`.
- **Delivery acknowledgements (`ACK`)**: optimistic UI sends with `clientId` tracking (`sending…`, `accepted`, or `rejected` with clear reason).
- **Live presence & typing indicators**: real-time online user list and throttled ephemeral typing indicators.

### 2. Private Messages (Whispers) Inside Group Chats
- **Server-enforced privacy**: private messages are delivered **only** to the sender's and recipient's connections (matched by hashed `authorId`, not just nickname). Other users never receive them in live broadcasts or history pagination.
- **Multiple ways to send**:
  - Tap the **🔒** button in the action bar of any message to reply privately.
  - Toggle **🔒** directly inside the reply banner.
  - Tap **🔒** next to any online user in the `USERS` overlay (or web sidebar).
  - Type `!@nick <message>` or `/w <nick> <message>` (alias `/pm <nick> <message>`).
- **Offline safety**: if the recipient is offline, the server rejects delivery instead of posting publicly.
- **Isolated actions**: reactions, edits, deletes, and reports on a private message are strictly scoped to the two participants (not even admins receive or delete private messages).
- **Private images**: images uploaded in private mode receive a 192-bit random secret key (`?k=<accessKey>`), return `403 Forbidden` without the key, use `Cache-Control: private, no-store`, and are automatically removed from SQLite when the private message is deleted.
- **Privacy note**: private messages are private **only within this chat** (not end-to-end encrypted).

### 3. Camera & File Image Uploads + Tap-to-Load Previews
- **Server upload backend**: `POST /upload` stores JPEG/PNG/WebP/GIF images (up to 350 KB, last 100 images per room) in Durable Object SQLite and serves them at `GET /img/<room>/<id>.<ext>` (so URLs are recognized as images even when pasted as plain text).
- **Smartphone camera & file picker**: the responsive web UI includes `📁 File` and `📷 Camera` (`capture="environment"`) buttons with multi-step `<canvas>` JPEG compression (1024px → 768px → 640px, reducing quality as needed) so large smartphone photos fit cleanly under the limit. Uploaded URLs are automatically attached and copied to the clipboard.
- **OWL widget integration**: tap `📷` in the composer or image bar to open the current room's uploader directly in Android's browser (`?room=<r>&upload=1`, plus `&private=1` when replying privately). Because OWL `pickImage()` returns launcher-local handles without raw bytes, the browser upload bridge works reliably on every phone.
- **Safe viewing**: images in the OWL widget load only on tap (`🖼 Show image`) to protect bandwidth and privacy. Clicking a loaded image opens the full URL; web links open via clickable `↗` chips.

### 4. Auto-Translation & 50-Language Localization
- **Automatic system language UI**: the OWL widget includes a `strings` block with **50 languages** (including English, Russian, Kazakh, Ukrainian, Belarusian, Chinese, Spanish, Hindi, Arabic, French, Portuguese, Bengali, Japanese, German, Turkish, and 35 more). omalauncher automatically selects the phone's system language (falling back to English). Newer moderation/privacy keys are translated in `en` and `ru` and fall back to English in other sets.
- **Server-side auto-translate**: powered by Google Translate (`GTX`) with automatic language detection and **Cloudflare Workers AI** (`@cf/meta/m2m100-1.2b`) fallback. Public translations are cached in SQLite (`translations` table).
- **Explicit opt-in for private message translation**: disabled by default! Users can toggle **Translate private** (`🔒`) inside the auto-translate settings in both the widget and web client. When enabled, private translations are sent only to opted-in participants and are **never** stored in the shared SQLite cache.
- **Clear privacy notice**: both clients clearly inform users (plus a warning banner/dialog when enabling) that auto-translate sends unencrypted original and translated text to Google Translate / Workers AI.

### 5. Rich Chat Interactions
- **Replies / quotes** (`replyTo`) with quoted nickname and preview.
- **Emoji reactions** (`👍`, `❤️`, `😂`, `🔥`, `👀`, `✅`, `🎉`, `🚀` or custom short emoji up to 8 chars) — rendered via `keys()` + `get()` in OWL for full compatibility.
- **Edit & delete own messages** across reconnects using SHA-256 hashed opaque `authorToken` (stored as an encrypted `secret` in omalauncher).
- **Mentions highlighting**: `@nick` mentions stand out visually and trigger Android `notify()` alerts in the OWL widget (and optional audio ping in the web client).
- **Slash command dropdown**: typing `/` (with no space yet) opens an interactive command picker in both the widget and web client (`/help`, `/nick`, `/me`, `/w`, `/join`, `/lang`, `/users`, `/rooms`, `/topic`, `/auth`, `/ping`, `/clear`).
- **Robust nickname persistence**: automatic `restore_auth` before `restore_nick`, server-side stale socket eviction (`reclaimNickIfSameAuthor`), `nickQuietUntil` guard while editing, and whitespace-safe Unicode nickname validation (up to 24 characters).

### 6. Themes, Moderation & Security
- **Themes**: switch between **System** (follows Omarchy theme colors), **Dark**, and **Light** in both widget and web UI.
- **User blocking & reporting**: block/unblock noisy users locally (`BLOCK` / `UNBLOCK`), and report messages (`REPORT`) which copies details and records a deduplicated report on the server (`reports` table).
- **Admin moderation (`/auth`, `/topic`, `/kick`, `/mute`)**: set your own secret `ADMIN_TOKEN` on Cloudflare Workers (`npx wrangler secret put ADMIN_TOKEN`). In chat, under any nickname, run `/auth <your-token>` (validated timing-safely) to unlock `/topic`, `/kick`, and `/mute` for that session.
- **Anti-abuse**: per-socket token-bucket rate limiter, 1000-character message cap, `resumeToken` mute continuity across reconnects, strict CSP headers on the web UI, and safe URL extraction.

### 7. Versioned Systems, Community Ratings & Safe Promotion
- **Stable and experimental branches**: `major.minor` (such as `1.2`) deploys a stable Worker; `major.minor.patch` (such as `1.3.0`) deploys an isolated preview Worker. Stable commits update their own endpoint and only update production when that line is community-selected.
- **Fork-based contribution flow**: public contributors can submit PRs. A maintainer can approve an isolated PR preview; it has separate Durable Object storage and no production secrets or Workers AI binding. A reviewed and merged version branch is then eligible for voting.
- **Weekly branch ratings**: the version menu shows live branches and current-week votes. Each local `authorToken` can vote once per UTC week and change that vote until the week ends; the server stores only its SHA-256 hash. This is a lightweight poll, not verified one-person-one-vote.
- **Automatic stable promotion**: every Monday, a candidate needs at least 20 unique author IDs and strictly more than half of eligible votes for the exact commit. If nobody qualifies, production stays unchanged. A winning preview is merged into its matching stable line, tested, and deployed; ties do not promote.
- **Branch menu and sharing**: the widget shows weekly ratings, readiness, voting, sharing, and a confirmed `.owl` download; the web client can switch to any ready branch. The widget can connect only to Workers explicitly compiled into its `.owl` release (the launcher requires literal WebSocket hosts to protect its secret identity token); other ready branches are marked **Get** so users can import that branch's widget first.
- **Deployment prerequisites**: GitHub Actions needs `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `SYSTEMS_DEPLOY_TOKEN`; production also needs `SYSTEMS_DEPLOY_TOKEN` and a read-only `GITHUB_API_TOKEN` as Worker secrets. See [version branches and voting](docs/systems.md) (English) and [русская версия](docs/systems.ru.md).

---

## Repository Structure

```text
owlchat/
├── README.md                  # English documentation (default)
├── HANDOFF.md                 # Concise maintainer / agent handoff notes
├── docs/
│   ├── protocol.md            # WebSocket and HTTP protocol spec
│   ├── systems.md             # Versioned branches, votes, previews, deploy setup
│   ├── systems.ru.md          # Russian version of the systems guide
│   ├── omachat-notes.md       # Study notes on OmaChat v1.0
│   └── readme/                # 14 translated READMEs (15 languages total)
├── reference/
│   └── omachat-v1.0.0.owl     # Original MIT OmaChat reference
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── wrangler.jsonc
│   ├── wrangler.preview.jsonc
│   ├── wrangler.preview-upload.jsonc
│   ├── src/
│   │   ├── index.ts           # Worker router (/health, /translate, /upload, /img, /ws, /)
│   │   ├── protocol.ts        # Types, validators, branch and vote rules, 50-lang allowlist
│   │   ├── room.ts            # ChatRoom Durable Object (chat, ratings, votes, SQLite)
│   │   ├── translate.ts       # GTX + Workers AI translation helper
│   │   └── web.ts             # Single-file responsive web client
│   └── test/
│       └── protocol.test.mjs  # Protocol, version-branch, and election tests
├── .github/workflows/
│   ├── versioned-deploy.yml   # Deploy stable and experimental branches
│   ├── weekly-promotion.yml   # Promote a qualified weekly vote winner
│   └── pr-preview.yml         # Build PR previews without deployment credentials
└── widget/
    ├── owlchat.owl            # omalauncher OWL 29 widget (v1.2.7)
    ├── preview.png            # Home tile preview
    └── preview-screen.png     # Full-screen preview
```

---

## Quick Start

### 1. Deploy the Server (Cloudflare Workers)

```bash
cd server
npm install
npm run typecheck
npm test
npx wrangler login
npx wrangler deploy
```

Enable admin commands (choose any strong password/string as `ADMIN_TOKEN`):
```bash
npx wrangler secret put ADMIN_TOKEN
```
Then in chat (from any nickname):
```text
/auth <your-admin-token>
/topic Welcome to OwlChat!
```

### 2. Install the OWL Widget

1. If using your own Worker domain, replace `owlchat.omch.workers.dev` in `widget/owlchat.owl`.
2. Copy into omalauncher's widgets directory and verify:
   ```bash
   cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl
   owl-check ~/.config/omalauncher/widgets/owlchat.owl
   ```

---

## License

MIT — see [LICENSE](LICENSE).
