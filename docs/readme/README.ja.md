# OwlChat

**言語:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | **日本語** | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) は、**Cloudflare Workers + Durable Objects (SQLite)** 上で動作する **omalauncher**（OWL 29 ウィジェット）および **Web** 向けの高速リアルタイム・ターミナルチャットです。

---

## 主な機能

- **マルチルーム・リアルタイム通信**: WebSocket Hibernation API とルームごとの永続 SQLite（`#general`、`#dev`、`#random`、`#ru` および `+` / `/join` でのカスタムルーム）、履歴ページング（`history_before`）、配信確認（`ACK`）、オンライン一覧、入力中インジケーター。
- **グループチャット内のプライベートメッセージ**: サーバー側で `authorId` に基づき厳密に制御し、送信者と受信者のみに配信します。メッセージ操作バーの **🔒**、返信バーのトグル、ユーザー一覧の **🔒**、または `!@nick メッセージ` / `/w nick メッセージ` で送信できます。プライベート画像は `?k=<accessKey>` で保護され（キーなしは `403`）、メッセージ削除時に自動削除されます。
- **カメラ・ファイルアップロード**: `POST /upload`（JPEG/PNG/WebP/GIF、最大 350 KB、ルームあたり最新 100 件）と `GET /img/<room>/<id>.<ext>`。Web 版は `📁 File` / `📷 Camera` と `<canvas>` 自動圧縮に対応。ウィジェットの `📷` はスマホのブラウザでアップロード画面を開きます（`?room=<r>&upload=1`）。ウィジェット内の画像はタップ時のみ読み込みます。
- **自動翻訳と 50 言語対応**: 端末のシステム言語を自動選択（50 言語）。Google Translate と Cloudflare Workers AI（`@cf/meta/m2m100-1.2b`）で翻訳します。プライベートメッセージの翻訳は**デフォルトでオフ**。有効化時は「プライバシーはこのチャット内のみ（E2E 暗号化なし）であり、未暗号化テキストが外部翻訳サービスへ送信される」旨の警告を表示し、共有キャッシュには保存しません。
- **操作・テーマ・モデレーション**: 引用返信、絵文字リアクション（`keys()`/`get()`）、`authorToken` による編集・削除、`@nick` 通知、`/` コマンドドロップダウン、システム/ダーク/ライトテーマ、ブロック/通報（`reports`）、`/auth <ADMIN_TOKEN>` による `/topic`・`/kick`・`/mute`。

## クイックスタート

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

ウィジェット: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## ライセンス

MIT — [LICENSE](../../LICENSE) を参照。
