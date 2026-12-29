# OwlChat

**भाषा:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | **हिन्दी** | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) **omalauncher** (OWL 29 विजेट) और **वेब** के लिए **Cloudflare Workers + Durable Objects (SQLite)** पर आधारित तेज़, रीयल-टाइम टर्मिनल चैट है।

---

## सभी प्रमुख सुविधाएँ

- **मल्टी-रूम रीयल-टाइम चैट**: WebSocket Hibernation API और हर रूम के लिए स्थायी SQLite स्टोरेज (`#general`, `#dev`, `#random`, `#ru` और `+` या `/join` से कस्टम रूम), इतिहास पेजिनेशन (`history_before`), `ACK` डिलीवरी पुष्टि, ऑनलाइन सूची और टाइपिंग इंडिकेटर।
- **ग्रुप चैट के अंदर प्राइवेट मैसेज**: सर्वर-स्तरीय प्राइवेसी (`authorId` के आधार पर) — केवल भेजने वाला और प्राप्तकर्ता देख सकते हैं। संदेश के **🔒** बटन, रिप्लाई बार टॉगल, ऑनलाइन सूची के **🔒** आइकन, या `!@nick संदेश` / `/w nick संदेश` से भेजें। प्राइवेट इमेज `?k=<accessKey>` कुंजी से सुरक्षित रहती हैं (बिना कुंजी `403`, बिना पब्लिक कैश) और संदेश हटाने पर हट जाती हैं।
- **कैमरा और फ़ाइल अपलोड**: `POST /upload` (JPEG/PNG/WebP/GIF, अधिकतम 350 KB, प्रति रूम अंतिम 100 फ़ोटो) और `GET /img/<room>/<id>.<ext>`। वेब UI में `📁 File` और `📷 Camera` बटन तथा `<canvas>` कम्प्रेशन है। विजेट का `📷` बटन फ़ोन के ब्राउज़र में अपलोड पेज खोलता है (`?room=<r>&upload=1`, प्राइवेट में `&private=1`)। विजेट में इमेज टैप करने पर ही लोड होती हैं।
- **ऑटो-ट्रांसलेशन और 50 भाषाएँ**: फ़ोन की सिस्टम भाषा अपने-आप चुनी जाती है (50 भाषाएँ)। अनुवाद Google Translate और Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`) से होता है। प्राइवेट मैसेज का अनुवाद **डिफ़ॉल्ट रूप से बंद** है; चालू करने पर स्पष्ट चेतावनी दिखती है कि प्राइवेट मैसेज केवल इसी चैट में निजी हैं (एंड-टू-एंड एन्क्रिप्टेड नहीं) और अनुवाद के लिए बिना एन्क्रिप्शन टेक्स्ट बाहरी सेवाओं को भेजा जाता है।
- **रिच चैट और कमांड**: कोट के साथ रिप्लाई, इमोजी रिएक्शन (`keys()`/`get()`), `authorToken` से एडिट/डिलीट, `@nick` नोटिफ़िकेशन, `/` कमांड ड्रॉपडाउन मेनू और भरोसेमंद निकनेम सेविंग।
- **थीम और मॉडरेशन**: सिस्टम, डार्क और लाइट थीम; ब्लॉक/रिपोर्ट (`reports`); `/auth <ADMIN_TOKEN>` के साथ `/topic`, `/kick`, `/mute`; रेट लिमिटर और 1000 अक्षर सीमा।

## त्वरित शुरुआत

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

विजेट: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## लाइसेंस

MIT — [LICENSE](../../LICENSE) देखें।
