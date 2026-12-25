# OwlChat v1 WebSocket Protocol

Endpoint: `wss://<your-worker>/ws?room=<slug>`

- `room` matches `^[a-z0-9][a-z0-9_-]{0,23}$` (defaults to `general`).
- All frames are UTF-8 JSON objects with a `type` string field.
- All timestamps (`time`, `editedAt`, `until`) are Unix epoch **milliseconds**.
- Maximum message text length: **1000** Unicode characters.
- Maximum nickname length: **24** characters (no whitespace or control characters).

## Client → Server Packets

| `type` | Fields | Description |
|---|---|---|
| `input` | `text: string`, `imageUrl?: string`, `clientId?: string`, `replyTo?: number` | Sends a chat message (with optional `https://` image URL) or slash command (`/nick`, `/me`, `/lang`, `/users`, `/rooms`, `/join`, `/topic`, `/ping`, `/help`, `/kick`, `/mute`, `/auth`). |
| `set_lang` | `lang: string` | Sets target auto-translation language (one of 50 ISO codes, or `""` to disable). |
| `restore_nick` | `nick: string` | Sent once after `hello` to reclaim a preferred nickname. |
| `restore_auth` | `token: string` | Sent once after `hello` with the client's opaque `authorToken` so edit/delete ownership persists across reconnects. Server hashes it with SHA-256 and never stores or broadcasts the raw token. |
| `resume_moderation` | `token: string` | Sent once after `hello` if the client holds a previous `resumeToken`. |
| `react` | `messageId: number`, `emoji: string` | Toggles an emoji reaction (`👍`, `❤️`, `😂`, `🔥`, `👀`, `✅`, `🎉`, `🚀` or any short emoji up to 8 chars) on a message. |
| `edit` | `messageId: number`, `text: string` | Edits a message owned by the sender's `authorId`. |
| `delete` | `messageId: number` | Soft-deletes a message owned by the sender's `authorId` (or admin). |
| `typing` | `active: boolean` | Broadcasts ephemeral typing state to other users in the room (throttled server-side). |
| `history_before` | `beforeId: number`, `limit?: number` | Requests up to 50 older messages with `id < beforeId`. |
| `ping` | `ts: number` | Lightweight latency check; server replies with `pong`. |

## Server → Client Packets

| `type` | Fields | Description |
|---|---|---|
| `hello` | `session`, `room`, `topic`, `nick`, `latestId`, `history[]`, `users[]`, `rooms[]`, `authorToken`, `resumeToken`, `isAdmin` | Sent immediately after WebSocket upgrade. `history` contains up to the latest 50 messages (oldest → newest). |
| `event` | `id`, `room`, `kind` (`"message"` \| `"action"` \| `"system"`), `nick`, `text`, `imageUrl?`, `time`, `replyTo?`, `replyNick?`, `replyPreview?`, `editedAt?`, `deleted?`, `reactions?`, `mine?`, `clientId?` | Broadcast for every new message, `/me` action, or room system event. |
| `translation` | `id: number`, `lang: string`, `source: string`, `text: string` | Cached auto-translation sent to sockets with matching `set_lang`. |
| `lang_set` | `lang: string` | Confirms active translation language. |
| `ack` | `clientId`, `status` (`"accepted"` \| `"rejected"`), `id?`, `reason?` | Private delivery confirmation (`muted`, `rate_limited`, `too_long`, `empty`, `invalid_reply`). |
| `history_page` | `beforeId`, `items[]`, `hasMore` | Response to `history_before`. |
| `reaction` | `messageId`, `reactions: Record<string, string[]>` | Updated reaction map `{ "👍": ["Alice", "Bob"] }` for a message. |
| `message_updated` | `id`, `text`, `editedAt` | Broadcast when a message is edited. |
| `message_deleted` | `id` | Broadcast when a message is deleted. |
| `nick` | `nick` | Confirmation of the caller's nickname change. |
| `presence` | `users: string[]` | Updated list of online nicknames in the room. |
| `typing` | `users: string[]` | Ephemeral list of nicknames currently typing. |
| `topic` | `topic: string` | Updated room topic. |
| `notice` | `text: string`, `time: number` | Private informational or error notice (not stored in history). |
| `pong` | `ts: number`, `serverTime: number` | Reply to `ping`. |
| `switch_room` | `room: string` | Sent in response to `/join <room>`; client should reconnect with `?room=<room>`. |
| `clear` | — | Tells the client to advance its local cutoff to `latestId`. |
