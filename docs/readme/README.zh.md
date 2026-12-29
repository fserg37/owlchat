# OwlChat

**语言：** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | **中文** | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) 是一款面向 **omalauncher**（原生 OWL 29 小组件）和**网页端**的快速终端风格实时聊天系统，后端基于 **Cloudflare Workers + Durable Objects (SQLite)**。

---

## 核心功能详述

- **多房间实时架构**：基于 WebSocket Hibernation API，每个房间独立拥有持久化 SQLite 存储（无 24 小时限制），支持 `#general`、`#dev`、`#random`、`#ru` 及通过 `+` 或 `/join` 创建任意自定义房间，支持历史分页（`history_before`）、送达确认（`ACK`）、在线列表和正在输入提示。
- **群聊内私密消息（耳语）**：由服务端严格按 `authorId` 隔离，仅发送方与接收方可见，不会出现在他人历史记录中。可通过消息操作栏的 **🔒**、回复栏开关、在线列表中的 **🔒** 按钮，或直接输入 `!@昵称 内容` / `/w 昵称 内容` 发送。若接收方离线则拒绝发送。私密图片带有 192 位随机访问密钥（`?k=<accessKey>`），无密钥返回 `403`，禁止公共缓存，并在删除私密消息时自动删除图片。
- **相机拍照与文件上传**：`POST /upload` 支持 JPEG/PNG/WebP/GIF（最高 350 KB，每房间保留最近 100 张），通过 `GET /img/<room>/<id>.<ext>` 访问。网页端提供 `📁 File` 和 `📷 Camera` 按钮与多级 `<canvas>` 压缩；OWL 小组件的 `📷` 按钮会在手机浏览器中打开当前房间的上传页（`?room=<r>&upload=1`，私密模式附带 `&private=1`）。小组件中图片仅在点击时加载。
- **自动翻译与 50 种语言界面**：内置 50 种语言的 `strings`（包含中、英、俄、哈、乌、白俄等），omalauncher 自动匹配系统语言。服务端翻译采用 Google Translate + Cloudflare Workers AI（`@cf/meta/m2m100-1.2b`）双引擎。**翻译私密消息**默认关闭；开启时会显示提示，说明私密性仅限本聊天室（非端到端加密），且自动翻译会将未加密原文及译文发送至第三方翻译服务。私密翻译绝不写入公共 SQLite 缓存。
- **完整互动体验**：引用回复、表情反应（OWL 中通过 `keys()`/`get()` 正确渲染）、基于加密 `authorToken`（SHA-256）的编辑与删除、`@昵称` 高亮与通知、输入 `/` 自动弹出的斜杠命令菜单，以及可靠的昵称恢复机制。
- **主题与管理**：系统/深色/浅色三套主题、本地屏蔽与服务端举报（`reports`）、通过 `ADMIN_TOKEN` + `/auth <token>` 启用的 `/topic`、`/kick`、`/mute` 管理命令、速率限制与 1000 字上限。

## 快速开始

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

安装小组件：`cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## 许可证

MIT — 见 [LICENSE](../../LICENSE)。
