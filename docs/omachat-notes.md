# OmaChat v1.0 Analysis Notes

Reference copy saved at [reference/omachat-v1.0.0.owl](../reference/omachat-v1.0.0.owl) (MIT license, `tarikyolak/omachat`).

## What OmaChat v1.0 Did Well
- Clean native OWL WebSocket integration (`ws(...) json status` + `on chat each`)
- `Origin` header pinning on WebSocket upgrade
- Explicit offline-by-default connection toggle (`connectionRequested` not persisted)
- `clearMark` local cutoff persistence (`/clear` never wipes the server for others)
- `clientId` + private `ack` delivery confirmation (`accepted` / `rejected` with reasons)
- `moderationResumeToken` kept in an encrypted `secret` state (never displayed)
- `lazy: true; reverse: true` transcript scrolling in a `Box` underneath the `users` overlay

## Protocol Observed on `wss://chat.omachat.workers.dev/ws`
- Client → Server: `input` (`{text, clientId?}`), `restore_nick`, `resume_moderation`
- Server → Client: `hello`, `event`, `ack`, `nick`, `presence`, `notice`, `clear`
- Client input limit in web UI: `500` chars
- Local retention in OWL widget: 100 events / 24h window

## Why OwlChat Improves on It
| Area | OmaChat v1.0 | OwlChat v1.0 |
|---|---|---|
| Storage | Ephemeral / 100 events / 24h | Durable Object SQLite + pagination |
| Rooms | Single `#general` | Multi-room (`#general`, `#dev`, `#random`, `#ru`, custom) |
| Messages | Plain text, 500 chars | 1000 chars, replies, emoji reactions, edit/delete own |
| Colors | Hardcoded green/cyan + 2 hardcoded nicks | Theme-aware Omarchy colors + deterministic `hash()` nick colors |
| UX | Single-line input, no actions on messages | Multiline input, char counter, paste/copy, tap actions, haptic, `@nick` notifications |
| Typing | None | Live ephemeral typing indicator |
| i18n | English only | `strings { en, ru }` |
| Moderation | Opaque server | Optional `ADMIN_TOKEN` + `/kick`, `/mute`, `/topic` + token-bucket rate limiter |
