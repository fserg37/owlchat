# OwlChat

**ভাষা:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | **বাংলা** | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) হলো **omalauncher** (OWL 29 উইজেট) এবং **ওয়েবের** জন্য **Cloudflare Workers + Durable Objects (SQLite)** ভিত্তিক দ্রুত রিয়েল-টাইম টার্মিনাল চ্যাট।

---

## প্রধান বৈশিষ্ট্য

- **মাল্টি-রুম রিয়েল-টাইম চ্যাট**: WebSocket Hibernation API এবং প্রতিটি রুমের জন্য স্থায়ী SQLite স্টোরেজ (`#general`, `#dev`, `#random`, `#ru` এবং `+` বা `/join` দিয়ে কাস্টম রুম), হিস্ট্রি পেজিনেশন (`history_before`), `ACK`, অনলাইন তালিকা ও টাইপিং সূচক।
- **গ্রুপ চ্যাটের মধ্যে প্রাইভেট মেসেজ**: সার্ভার-স্তরে প্রাইভেসি (`authorId`) — কেবল প্রেরক ও প্রাপক দেখতে পান। **🔒** বাটন, রিপ্লাই বার টগল, ইউজার লিস্টের **🔒**, অথবা `!@nick বার্তা` / `/w nick বার্তা` ব্যবহার করে পাঠান। প্রাইভেট ছবি `?k=<accessKey>` দিয়ে সুরক্ষিত (`403` ছাড়া কী) এবং মেসেজ মুছলে ছবিও মুছে যায়।
- **ক্যামেরা ও ফাইল আপলোড**: `POST /upload` (JPEG/PNG/WebP/GIF, সর্বোচ্চ 350 KB, প্রতি রুমে শেষ 100টি ছবি) ও `GET /img/<room>/<id>.<ext>`। ওয়েবে `📁 File` ও `📷 Camera` এবং `<canvas>` কম্প্রেশন রয়েছে। উইজেটের `📷` বাটন ফোনের ব্রাউজারে আপলোড পেজ খোলে (`?room=<r>&upload=1`)। উইজেটে ছবি ট্যাপ করলেই লোড হয়।
- **অটো-ট্রান্সলেট ও ৫০টি ভাষা**: ফোনের সিস্টেম ভাষা স্বয়ংক্রিয়ভাবে নির্বাচিত হয় (৫০টি ভাষা)। Google Translate ও Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`) দ্বারা অনুবাদ। প্রাইভেট মেসেজ অনুবাদ **ডিফল্টভাবে বন্ধ**; চালু করলে সতর্কবার্তা দেখায় যে প্রাইভেসি কেবল এই চ্যাটের মধ্যে (এন্ড-টু-এন্ড এনক্রিপ্টেড নয়) এবং অনুবাদের জন্য টেক্সট বাহ্যিক সেবায় পাঠানো হয়।
- **ইন্টারঅ্যাকশন ও মডারেশন**: রিপ্লাই, ইমোজি রিঅ্যাকশন (`keys()`/`get()`), `authorToken` দিয়ে এডিট/ডিলিট, `@nick` নোটিফিকেশন, `/` কমান্ড মেনু, সিস্টেম/ডার্ক/লাইট থিম, ব্লক/রিপোর্ট (`reports`) এবং `/auth <ADMIN_TOKEN>` দিয়ে `/topic`, `/kick`, `/mute`।

## দ্রুত শুরু

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

উইজেট: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## লাইসেন্স

MIT — দেখুন [LICENSE](../../LICENSE)।
