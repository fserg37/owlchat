# OwlChat

**Sprache:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | **Deutsch** | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) ist ein schneller, selbst hostbarer Echtzeit-Terminal-Chat für **omalauncher** (OWL-29-Widget) und das **Web**, betrieben auf **Cloudflare Workers + Durable Objects (SQLite)**.

---

## Funktionen im Detail

- **Mehrraum-Architektur in Echtzeit**: WebSocket Hibernation API und persistentes SQLite je Raum (`#general`, `#dev`, `#random`, `#ru` sowie eigene Räume über `+` oder `/join`), Verlaufspaginierung (`history_before`), `ACK`-Zustellbestätigung, Online-Liste und Tippindikator.
- **Private Nachrichten im Gruppenchat**: serverseitig per `authorId` erzwungen — nur Sender und Empfänger erhalten sie. Versand über den **🔒**-Button in den Nachrichtenaktionen, den Schalter in der Antwortleiste, **🔒** in der Benutzerliste oder via `!@nick Text` / `/w nick Text`. Private Bilder sind mit einem geheimen Schlüssel `?k=<accessKey>` geschützt (`403` ohne Schlüssel, `private, no-store`) und werden beim Löschen der Nachricht mitentfernt.
- **Kamera- & Datei-Upload**: `POST /upload` (JPEG/PNG/WebP/GIF bis 350 KB, letzte 100 Bilder pro Raum) und `GET /img/<raum>/<id>.<ext>`. Die Web-UI bietet `📁 File` und `📷 Camera` mit adaptiver `<canvas>`-Komprimierung. Im Widget öffnet `📷` den Upload direkt im Smartphone-Browser (`?room=<r>&upload=1`). Bilder im Widget laden erst beim Antippen.
- **Auto-Übersetzung & 50 Sprachen**: automatische Systemsprache aus 50 Sprachen. Übersetzung per Google Translate und Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`). Die Übersetzung privater Nachrichten ist **standardmäßig aus**; beim Aktivieren erscheint ein Hinweis, dass private Nachrichten nur innerhalb dieses Chats privat sind (keine Ende-zu-Ende-Verschlüsselung) und unverschlüsselter Text an Drittanbieter gesendet wird (ohne gemeinsamen Cache).
- **Interaktionen, Themes & Moderation**: Zitat-Antworten, Emoji-Reaktionen (`keys()`/`get()`), Bearbeiten/Löschen mit `authorToken`, `@nick`-Benachrichtigungen, `/`-Befehlsmenü, System-/Dunkel-/Hell-Theme, Blockieren & Melden (`reports`) sowie `/topic`, `/kick`, `/mute` nach `/auth <ADMIN_TOKEN>`.

## Schnellstart

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

Widget: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## Lizenz

MIT — siehe [LICENSE](../../LICENSE).
