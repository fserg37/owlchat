# OwlChat — Agent Handoff Guide (v1.2.7)

## Project & Deployment
- **Repo:** `https://github.com/fserg37/owlchat` (local: `/root/owlchat`, branch `main`)
- **Live Cloudflare Worker:** `https://owlchat.omch.workers.dev`
  - Health: `GET /health` (reports `version: "1.2.7"`)
  - WebSocket: `wss://owlchat.omch.workers.dev/ws?room=<slug>`
  - Image upload: `POST /upload` (`{room, mime, dataBase64, private?}` ≤ 350 KB) → `GET /img/<room>/<id>.<ext>` (with `?k=<accessKey>` for private images)
  - Translate: `POST /translate` (`{text, target, source?}`)
- **Version registry:** `GET /systems`, `POST /systems/vote`, `GET /systems/election`, authenticated `POST /systems/activate`
- **Branch names:** stable `major.minor`; experimental `major.minor.patch`; branch Workers are `owlchat-<dots-as-dashes>.omch.workers.dev`
- **Community promotion:** previous completed UTC week; one ballot per author token and week; at least 20 unique IDs and strictly more than 50% for the same branch commit
- **Installed OWL widget:** `/root/.config/omalauncher/widgets/owlchat.owl` (synced with `widget/owlchat.owl`, v1.3.0; version menu supports compiled endpoints `1.2` and `1.3.0`)
- **Server deploy:** `cd /root/owlchat/server && npm run typecheck && npm test && npx wrangler deploy`
- **GitHub deployment secrets still needed:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `SYSTEMS_DEPLOY_TOKEN`; set `SYSTEMS_DEPLOY_TOKEN` and read-only `GITHUB_API_TOKEN` on production Worker. The `preview-deploy` environment should require maintainer approval.
- **Enable admin `/auth`, `/topic`, `/kick`, `/mute`:**
  ```bash
  cd /root/owlchat/server
  npx wrangler secret put ADMIN_TOKEN
  ```
  You choose any strong secret string yourself. In chat, under any nickname, send `/auth <your-token>`.

## Architecture Map
- `server/src/index.ts` — Worker router (`/health`, `/translate`, `/upload`, `/img/:room/:id(.ext)?`, `/ws`, `/`)
- `server/src/room.ts` — `ChatRoom` Durable Object (WebSocket Hibernation + SQLite chat, image, report, and system-vote tables)
- `server/src/translate.ts` — GTX auto-detect + Cloudflare Workers AI `@cf/meta/m2m100-1.2b` fallback
- `server/src/protocol.ts` — validators, room/nick/URL/emoji checks, `parseWhisper` (`!@nick`), rate limiter, 50-lang allowlist
- `server/src/web.ts` — single-file embedded responsive web client (themes, 50 langs, camera/file upload with adaptive JPEG compression, private messages & private images, opt-in private auto-translate with warning dialog, slash menu, mentions)
- `widget/owlchat.owl` — omalauncher OWL 29 widget (50-language `strings`, system-language default, themes, auto-translate + opt-in private translate with warning banner, private messages & `🔒` toggles, slash menu, replies, fixed emoji reactions, tap-to-load images, camera upload button, block/report)
- `.github/workflows/` — versioned branch deployment, PR previews, and weekly winner promotion; see `docs/systems.md` for required secrets and approval setup

## Key Fixes Applied Through v1.2.7
1. **Reactions rendering in OWL:** switched from `entries(msg.reactions)` + `entry[0]`/`entry[1]` to `keys(msg.reactions)` + `get(msg.reactions, emoji, [])` (fixed literal `… 0` bug).
2. **Nickname save button fix:** replaced single-backslash regex `\s\p{Cc}\p{Cf}` with safe whitespace checks (`" "`, `"\t"`, `"\n"`, `"\r"`) and prevented `hello` from overwriting `nickDraft` while `editingNick`.
3. **Slash command dropdown:** implemented in both `web.ts` and `owlchat.owl` (including `/w <nick> <msg>`).
4. **Camera & file image upload:** deployed `POST /upload` + `GET /img/:room/:id.<ext>` with DO SQLite `images` table (keeps last 100 per room), adaptive `<canvas>` JPEG compression in `web.ts`, and `📷` buttons in `owlchat.owl` opening `?room=<r>&upload=1` (plus `&private=1` when in private mode).
5. **Server-enforced private messages & private images:** `!@nick`, `/w`, `/pm`, `privateTo`, `🔒` toggles in both UIs; history/broadcast/edit/delete/react/report scoped to sender & recipient `authorId`; private images protected with 192-bit `?k=<accessKey>` and `Cache-Control: private, no-store` and deleted when the private message is deleted.
6. **Opt-in private auto-translate + privacy notice:** disabled by default; explicit toggle (`translatePrivate`) in auto-translate settings on both clients; private translations never touch the shared SQLite `translations` cache; clear warning that private messages are private only within the chat (not end-to-end encrypted) and auto-translate sends unencrypted text to Google Translate / Workers AI.
7. **Admin `/auth` & `/topic`:** timing-safe `env.ADMIN_TOKEN` validation with setup notice when unset, plus `admin` packet.
8. **Moderation & safety:** server `reports` table + client `BLOCK` / `UNBLOCK` / `REPORT` actions and tap-to-load images.
9. **Multilingual GitHub READMEs:** `README.md` (English) + 14 translations in `docs/readme/README.<lang>.md` (total 15 languages, including `en`, `ru`, `kk`, `uk`, `be`).

## Optional Next Steps
- Complete translations for the newer moderation/privacy keys in the remaining 48 `strings` sets of `widget/owlchat.owl` (currently English fallback outside `en` and `ru`).
- Set `ADMIN_TOKEN` via `npx wrangler secret put ADMIN_TOKEN` if admin commands are needed.
- Prepare PR for `SimonSchubert/omarchy-widgets` if publishing to the store.
