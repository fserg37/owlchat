# OwlChat

**Langue :** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | **Français** | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) est un chat temps réel style terminal et auto-hébergeable pour **omalauncher** (widget OWL 29) et le **web**, propulsé par **Cloudflare Workers + Durable Objects (SQLite)**.

---

## Fonctionnalités détaillées

- **Multi-salons en temps réel** : WebSocket Hibernation API et SQLite persistant par salon (`#general`, `#dev`, `#random`, `#ru` et salons personnalisés via `+` ou `/join`), pagination de l'historique (`history_before`), accusés `ACK`, liste des connectés et indicateur de frappe.
- **Messages privés dans le salon public** : confidentialité imposée côté serveur via `authorId` (seuls l'expéditeur et le destinataire les reçoivent). Envoi via le bouton **🔒**, la bascule dans la barre de réponse, **🔒** dans la liste des utilisateurs, ou `!@nick message` / `/w nick message`. Les images privées sont protégées par une clé secrète `?k=<accessKey>` (`403` sans clé, `private, no-store`) et supprimées avec le message.
- **Envoi via appareil photo et fichiers** : `POST /upload` (JPEG/PNG/WebP/GIF jusqu'à 350 Ko, 100 dernières images par salon) et `GET /img/<salon>/<id>.<ext>`. Le web propose `📁 File` et `📷 Camera` avec compression `<canvas>` adaptative. Le bouton `📷` du widget ouvre l'outil d'envoi dans le navigateur (`?room=<r>&upload=1`, `&private=1` en privé). Chargement des images uniquement au clic dans le widget.
- **Traduction automatique et 50 langues** : interface automatiquement adaptée à la langue système du téléphone (50 langues). Traduction via Google Translate avec secours Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`). La traduction des messages privés est **désactivée par défaut** avec avertissement clair (privé uniquement dans ce chat, sans chiffrement de bout en bout ; le texte non chiffré est envoyé aux services tiers et jamais mis en cache partagé).
- **Interactions, thèmes et modération** : réponses citées, réactions emoji (`keys()`/`get()`), édition/suppression via `authorToken` (SHA-256), mentions `@nick`, menu déroulant `/`, thèmes Système/Sombre/Clair, blocage et signalements (`reports`), commandes admin `/topic`, `/kick`, `/mute` après `/auth <ADMIN_TOKEN>`.

## Démarrage rapide

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

Widget : `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## Licence

MIT — voir [LICENSE](../../LICENSE).
