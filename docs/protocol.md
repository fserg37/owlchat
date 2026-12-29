# OwlChat v1.2.7 Protocol Specification

- **WebSocket endpoint:** `wss://<your-worker>/ws?room=<slug>`
- **Health endpoint:** `GET /health`
- **Image upload endpoint:** `POST /upload` (`{ room, mime, dataBase64, private? }` ≤ 350 KB) → `{ ok, id, url, private }`
- **Image fetch endpoint:** `GET /img/<room>/<id>.<ext>` (private images require `?k=<accessKey>`)
- **HTTP translate endpoint:** `POST /translate` (`{ text, target, source? }`)
- **Version catalog and ratings:** `GET /systems`
- **Vote endpoint:** `POST /systems/vote` (`{ token, branch, commit }`)
- **Weekly election endpoint:** `GET /systems/election`
- **Production activation endpoint:** `POST /systems/activate` (internal GitHub Actions use; requires the `SYSTEMS_DEPLOY_TOKEN` bearer secret)

Rules:
- `room` matches `^[a-z0-9][a-z0-9_-]{0,23}$` (defaults to `general`).
- All WebSocket frames are UTF-8 JSON objects with a `type` string field.
- All timestamps (`time`, `editedAt`, `until`) are Unix epoch **milliseconds**.
- Maximum message text length: **1000** Unicode characters.
- Maximum nickname length: **24** characters (no whitespace or control characters).
- Stable system branches match `major.minor`; experimental branches match `major.minor.patch`.
- Votes are keyed by the SHA-256 hash of a chat `authorToken`, branch, exact branch commit, and UTC week. One identity can change its ballot during the week.
- A weekly promotion requires at least 20 unique identities and strictly more than 50% of all eligible ballots for the same branch commit.

`GET /systems` returns live branch endpoints, branch readiness, current-week ratings, and the previous completed week's election result. A branch is voteable only when its isolated Worker reports the same branch name and commit SHA as GitHub. `POST /systems/vote` accepts only a ready branch and a valid client `authorToken`; the server stores its hash, never the token. Exact tie ordering prefers older stable branches, but a tie does not qualify as a winner.

## Client → Server Packets

| `type` | Fields | Description |
|---|---|---|
| `input` | `text: string`, `imageUrl?: string`, `clientId?: string`, `replyTo?: number`, `privateTo?: string` | Sends a public message, a private message (via `privateTo`, `!@nick <msg>`, or `/w <nick> <msg>` / `/pm <nick> <msg>`), an optional `https://` image URL, or a slash command (`/nick`, `/me`, `/w`, `/pm`, `/lang`, `/users`, `/rooms`, `/join`, `/topic`, `/ping`, `/clear`, `/help`, `/kick`, `/mute`, `/auth`). |
| `set_lang` | `lang: string`, `translatePrivate?: boolean` | Sets target auto-translation language (one of 50 ISO codes, or `""` to disable) and whether private messages may be sent to external translation services (default `false`). |
| `restore_nick` | `nick: string` | Reclaims a preferred nickname after reconnect (evicts stale same-author socket if needed). |
| `restore_auth` | `token: string` | Sent before `restore_nick` with the client's opaque `authorToken` so edit/delete/private-history ownership persists across reconnects. Server hashes it with SHA-256 and never stores or broadcasts the raw token. |
| `resume_moderation` | `token: string` | Restores mute state continuity across reconnects. |
| `react` | `messageId: number`, `emoji: string` | Toggles an emoji reaction (`👍`, `❤️`, `😂`, `🔥`, `👀`, `✅`, `🎉`, `🚀`, or any short emoji up to 8 chars). Private message reactions are visible and editable only by participants. |
| `edit` | `messageId: number`, `text: string` | Edits a message owned by the sender's `authorId`. Private edits broadcast only to participants. |
| `delete` | `messageId: number` | Soft-deletes a message owned by the sender's `authorId` (or admin for public messages only). Also deletes attached private image bytes. |
| `report` | `messageId: number`, `reason?: string` | Records an abuse report in the Durable Object `reports` table (deduplicated per reporter and message). |
| `typing` | `active: boolean` | Broadcasts ephemeral typing state to other users in the room (throttled server-side). |
| `history_before` | `beforeId: number`, `limit?: number` | Requests up to 50 older visible messages (`private_to IS NULL OR author_id = viewer OR private_to = viewer`). |
| `ping` | `ts: number` | Lightweight latency check; server replies with `pong`. |

## Server → Client Packets

| `type` | Fields | Description |
|---|---|---|
| `hello` | `session`, `room`, `topic`, `nick`, `latestId`, `history[]`, `users[]`, `rooms[]`, `authorToken`, `resumeToken`, `isAdmin` | Sent immediately after WebSocket upgrade with the latest 50 visible messages (oldest → newest). |
| `event` | `id`, `room`, `kind`, `nick`, `text`, `imageUrl?`, `time`, `replyTo?`, `replyNick?`, `replyPreview?`, `editedAt?`, `deleted?`, `private?`, `privateToNick?`, `reactions?`, `mine?`, `clientId?` | Sent to all users (public) or only sender and recipient sockets (private). |
| `translation` | `id: number`, `lang: string`, `source: string`, `text: string` | Auto-translation for matching `set_lang`. Private translations are never stored in the shared SQLite `translations` cache and are sent only to opted-in participants. |
| `lang_set` | `lang: string`, `translatePrivate: boolean` | Confirms active translation settings. |
| `admin` | `isAdmin: boolean` | Confirms `/auth <ADMIN_TOKEN>` status. |
| `ack` | `clientId`, `status` (`"accepted"` \| `"rejected"`), `id?`, `reason?` | Private delivery confirmation (`muted`, `rate_limited`, `too_long`, `empty`, `user_offline`, `usage`). |
| `history_page` | `beforeId`, `items[]`, `hasMore`, `replace?` | Response to `history_before` or `restore_auth`. |
| `reaction` | `messageId`, `reactions: Record<string, string[]>` | Updated reaction map (participants-only for private messages). |
| `message_updated` | `id`, `text`, `editedAt` | Sent when a message is edited (participants-only for private messages). |
| `message_deleted` | `id` | Sent when a message is deleted (participants-only for private messages). |
| `nick` | `nick` | Confirmation of the caller's nickname change. |
| `presence` | `users: string[]` | Updated list of online nicknames in the room. |
| `typing` | `users: string[]` | Ephemeral list of nicknames currently typing. |
| `topic` | `topic: string` | Updated room topic. |
| `notice` | `text: string`, `time: number` | Private informational or error notice (not stored in history). |
| `pong` | `ts: number`, `serverTime: number` | Reply to `ping`. |
| `switch_room` | `room: string` | Sent in response to `/join <room>`; client should reconnect with `?room=<room>`. |
| `clear` | — | Tells the client to advance its local cutoff to `latestId`. |
