# OwlChat

**Idioma:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | [Español](README.es.md) | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | **Português** | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) é um chat em tempo real em estilo terminal para **omalauncher** (widget OWL 29) e **web**, executado em **Cloudflare Workers + Durable Objects (SQLite)**.

---

## Recursos detalhados

- **Múltiplas salas em tempo real**: WebSocket Hibernation API e SQLite persistente por sala (`#general`, `#dev`, `#random`, `#ru` e salas personalizadas com `+` ou `/join`), paginação (`history_before`), confirmações `ACK`, lista online e indicador de digitação.
- **Mensagens privadas no chat em grupo**: privacidade aplicada no servidor via `authorId` — apenas remetente e destinatário recebem as mensagens. Envie usando o botão **🔒**, o seletor na barra de resposta, **🔒** na lista de usuários, ou `!@nick mensagem` / `/w nick mensagem`. Imagens privadas exigem a chave `?k=<accessKey>` (`403` sem chave, `private, no-store`) e são excluídas junto com a mensagem.
- **Câmera e envio de arquivos**: `POST /upload` (JPEG/PNG/WebP/GIF até 350 KB, últimas 100 imagens por sala) e `GET /img/<sala>/<id>.<ext>`. Na web há `📁 File` e `📷 Camera` com compressão adaptativa `<canvas>`. No widget OWL, `📷` abre o enviador no navegador do celular (`?room=<r>&upload=1`). Imagens no widget só carregam ao tocar.
- **Tradução automática e 50 idiomas**: idioma automático do sistema do telefone (50 idiomas). Tradução via Google Translate e fallback Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`). A tradução de mensagens privadas vem **desativada por padrão** e exibe aviso de que a privacidade é apenas dentro deste chat (sem criptografia ponta a ponta) e que o texto não criptografado é enviado a serviços externos, sem cache compartilhado.
- **Interações, temas e moderação**: respostas, reações emoji (`keys()`/`get()`), edição/exclusão via `authorToken`, menções `@nick`, menu suspenso de comandos `/`, temas Sistema/Escuro/Claro, bloqueio e denúncias (`reports`), além de `/topic`, `/kick`, `/mute` com `/auth <ADMIN_TOKEN>`.

## Início rápido

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

Widget: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## Licença

MIT — veja [LICENSE](../../LICENSE).
