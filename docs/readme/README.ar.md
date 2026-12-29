# OwlChat

**اللغة:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | **العربية** | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) هو تطبيق دردشة فوري بأسلوب الطرفية لـ **omalauncher** (أداة OWL 29) والويب، يعمل على **Cloudflare Workers + Durable Objects (SQLite)**.

---

## الميزات بالتفصيل

- **غرف متعددة بالوقت الفعلي**: WebSocket Hibernation API وتخزين SQLite دائم لكل غرفة (`#general`، `#dev`، `#random`، `#ru` وأي غرفة مخصصة عبر `+` أو `/join`) مع تحميل الرسائل الأقدم (`history_before`) وتأكيدات التسليم (`ACK`) ومؤشر الكتابة.
- **رسائل خاصة داخل الدردشة الجماعية**: خصوصية مفروضة على الخادم عبر `authorId` فلا تصل إلا للمرسل والمستلم ولا تظهر في سجل الآخرين. أرسل عبر زر **🔒** في إجراءات الرسالة أو شريط الرد أو قائمة المتصلين أو بكتابة `!@nick الرسالة` أو `/w nick الرسالة`. الصور الخاصة محمية بمفتاح `?k=<accessKey>` (تعيد `403` بدونه) وتُحذف عند حذف الرسالة الخاصة.
- **رفع الصور من الكاميرا والملفات**: `POST /upload` (JPEG/PNG/WebP/GIF حتى 350 كيلوبايت، آخر 100 صورة لكل غرفة) و`GET /img/<room>/<id>.<ext>`. في الويب أزرار `📁 File` و`📷 Camera` مع ضغط `<canvas>` التلقائي؛ وفي الأداة يفتح زر `📷` صفحة الرفع في متصفح الهاتف (`?room=<r>&upload=1`). تُحمّل الصور في الأداة عند النقر فقط.
- **ترجمة تلقائية و50 لغة**: تختار الأداة لغة نظام الهاتف تلقائياً من بين 50 لغة. الترجمة عبر Google Translate مع احتياطي Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`). ترجمة الرسائل الخاصة **معطّلة افتراضياً** مع تنبيه واضح بأن الرسائل خاصة داخل هذه الدردشة فقط (ليست مشفّرة من طرف إلى طرف) وأن الترجمة ترسل نصاً غير مشفر لخدمات خارجية، ولا تُخزّن في ذاكرة التخزين المشتركة.
- **تفاعل وإدارة**: ردود مقتبسة، تفاعلات إيموجي (`keys()`/`get()`)، تعديل وحذف عبر `authorToken`، إشعارات `@nick`، قائمة أوامر `/` منسدلة، سمات النظام/الداكن/الفاتح، حظر وبلاغات (`reports`)، وأوامر المشرف `/topic` و`/kick` و`/mute` بعد `/auth <ADMIN_TOKEN>`.

## البدء السريع

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

تثبيت الأداة: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## الرخصة

MIT — انظر [LICENSE](../../LICENSE).
