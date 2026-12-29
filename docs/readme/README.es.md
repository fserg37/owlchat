# OwlChat

**Idioma:** [English](../../README.md) | [Русский](README.ru.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [中文](README.zh.md) | **Español** | [हिन्दी](README.hi.md) | [العربية](README.ar.md) | [Français](README.fr.md) | [Português](README.pt.md) | [বাংলা](README.bn.md) | [日本語](README.ja.md) | [Deutsch](README.de.md) | [Türkçe](README.tr.md)

**OwlChat** (v1.2.7) es un chat en tiempo real estilo terminal y autoalojable para **omalauncher** (widget OWL 29) y la **web**, impulsado por **Cloudflare Workers + Durable Objects (SQLite)**.

---

## Descripción detallada de funciones

- **Salas múltiples en tiempo real**: WebSocket Hibernation API y SQLite persistente por sala (`#general`, `#dev`, `#random`, `#ru` y salas personalizadas con `+` o `/join`), paginación del historial (`history_before`), confirmaciones `ACK`, lista de conectados e indicador de escritura.
- **Mensajes privados dentro del chat grupal**: privacidad aplicada en el servidor mediante `authorId`; solo emisor y receptor los reciben en directo o en el historial. Envíalos con el botón **🔒** en las acciones del mensaje, el interruptor en la barra de respuesta, **🔒** junto al usuario en línea, o escribiendo `!@nick mensaje` / `/w nick mensaje`. Las imágenes privadas requieren una clave secreta `?k=<accessKey>` (`403` sin clave, `private, no-store`) y se borran al eliminar el mensaje privado.
- **Subida desde cámara y archivos**: `POST /upload` (JPEG/PNG/WebP/GIF hasta 350 KB, últimas 100 por sala) y `GET /img/<sala>/<id>.<ext>`. La web ofrece `📁 File` y `📷 Camera` con compresión `<canvas>` adaptativa. En el widget OWL, `📷` abre el cargador en el navegador del móvil (`?room=<r>&upload=1`, más `&private=1` en modo privado). Las imágenes se cargan solo al tocar.
- **Traducción automática y 50 idiomas**: interfaz localizada en 50 idiomas según el idioma del sistema del teléfono. Traducción con Google Translate y respaldo de Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`). La traducción de mensajes privados está **desactivada por defecto** e incluye un aviso claro: los mensajes privados son privados solo dentro de este chat (sin cifrado de extremo a extremo) y la traducción envía texto sin cifrar a servicios externos; las traducciones privadas no se guardan en la caché compartida.
- **Interacciones completas**: respuestas con cita, reacciones emoji (`keys()`/`get()` en OWL), edición y borrado con `authorToken` (SHA-256), menciones `@nick` con notificaciones, menú desplegable de comandos `/` y restauración fiable de apodos.
- **Temas y moderación**: temas Sistema, Oscuro y Claro; bloqueo local y denuncias (`reports`); comandos `/topic`, `/kick`, `/mute` tras `/auth <ADMIN_TOKEN>`; límite de velocidad y de 1000 caracteres.

## Inicio rápido

```bash
cd server
npm install && npm run typecheck && npm test
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

Widget: `cp widget/owlchat.owl ~/.config/omalauncher/widgets/owlchat.owl && owl-check ~/.config/omalauncher/widgets/owlchat.owl`

## Licencia

MIT — ver [LICENSE](../../LICENSE).
