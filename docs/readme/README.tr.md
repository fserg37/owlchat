# OwlChat

**Dil:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | **Türkçe**

**OwlChat** (v1.2.7), **omalauncher** (OWL 29 widget) ve **web** için **Cloudflare Workers + Durable Objects (SQLite)** üzerinde çalışan hızlı, terminal tarzı bir gerçek zamanlı sohbet sistemidir.

---

## Ayrıntılı Özellikler

- **Çok odalı gerçek zamanlı mimari**: WebSocket Hibernation API ve oda başına kalıcı SQLite (`#general`, `#dev`, `#random`, `#ru` ve `+` / `/join` ile özel odalar), geçmiş sayfalama (`history_before`), `ACK` teslim onayı, çevrimiçi listesi ve yazıyor göstergesi.
- **Grup sohbetinde özel mesajlar**: sunucu tarafında `authorId` ile korunur; yalnızca gönderen ve alıcı görür. Mesaj eylemlerindeki **🔒**, yanıt çubuğundaki anahtar, çevrimiçi listesindeki **🔒** düğmesi veya `!@nick mesaj` / `/w nick mesaj` ile gönderilir. Özel görseller `?k=<accessKey>` anahtarıyla korunur (anahtarsız `403`, `private, no-store`) ve mesaj silinince silinir.
- **Kamera ve dosya yükleme**: `POST /upload` (JPEG/PNG/WebP/GIF, 350 KB'a kadar, oda başına son 100 görsel) ve `GET /img/<oda>/<id>.<ext>`. Web arayüzünde `📁 File` ve `📷 Camera` ile uyarlamalı `<canvas>` sıkıştırma bulunur. Widget'taki `📷` düğmesi telefon tarayıcısında yükleyiciyi açar (`?room=<r>&upload=1`). Widget'ta görseller yalnızca dokunulduğunda yüklenir.
- **Otomatik çeviri ve 50 dil**: telefonun sistem dili otomatik seçilir (50 dil). Google Translate ve Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`) desteği. Özel mesaj çevirisi **varsayılan olarak kapalıdır**; açıldığında özel mesajların yalnızca bu sohbet içinde gizli olduğu (uçtan uca şifreli olmadığı) ve şifrelenmemiş metnin üçüncü taraf servislere gönderildiği bildirilir (ortak önbelleğe kaydedilmez).
- **Etkileşimler, temalar ve moderasyon**: alıntılı yanıt, emoji tepkileri (`keys()`/`get()`), `authorToken` ile düzenleme/silme, `@nick` bildirimleri, `/` komut menüsü, Sistem/Koyu/Açık temaları, engelleme ve şikayet (`reports`), `/auth <ADMIN_TOKEN>` ile `/topic`, `/kick`, `/mute`.

## Hızlı Başlangıç

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

Widget: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## Lisans

MIT — bkz. [LICENSE](../../LICENSE).
