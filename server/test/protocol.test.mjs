import test from "node:test";
import assert from "node:assert/strict";

// Mirror pure validation helpers from src/protocol.ts without requiring a TS build step.
const ROOM_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/;
const NICK_BAD_RE = /[\s\p{Cc}\p{Cf}]/u;
const CLIENT_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

const sanitizeRoom = (raw) => {
  const cleaned = (raw ?? "general").trim().toLowerCase().replace(/^#+/, "");
  return ROOM_RE.test(cleaned) ? cleaned : "general";
};

const validateNick = (raw) => {
  const nick = raw.trim();
  if (!nick) return { ok: false };
  if ([...nick].length > 24) return { ok: false };
  if (NICK_BAD_RE.test(nick)) return { ok: false };
  return { ok: true, nick };
};

const parseSlashCommand = (text) => {
  if (!text.startsWith("/")) return null;
  const m = text.match(/^\/([a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/);
  return m ? { cmd: m[1].toLowerCase(), arg: (m[2] ?? "").trim() } : null;
};

const consumeRateToken = (state, nowMs, capacity = 5, refillPerSec = 0.85) => {
  const elapsedSec = Math.max(0, (nowMs - state.lastRefill) / 1000);
  const tokens = Math.min(capacity, state.tokens + elapsedSec * refillPerSec);
  if (tokens < 1) return { allowed: false, next: { tokens, lastRefill: nowMs } };
  return { allowed: true, next: { tokens: tokens - 1, lastRefill: nowMs } };
};

test("sanitizeRoom normalizes valid rooms and falls back on invalid", () => {
  assert.equal(sanitizeRoom("#Dev"), "dev");
  assert.equal(sanitizeRoom("ru_chat-1"), "ru_chat-1");
  assert.equal(sanitizeRoom("../evil"), "general");
  assert.equal(sanitizeRoom(""), "general");
  assert.equal(sanitizeRoom("a".repeat(30)), "general");
});

test("validateNick allows unicode and rejects spaces/control/too-long", () => {
  assert.deepEqual(validateNick("Рок_42"), { ok: true, nick: "Рок_42" });
  assert.equal(validateNick("bad nick").ok, false);
  assert.equal(validateNick("bad\x00nick").ok, false);
  assert.equal(validateNick("").ok, false);
  assert.equal(validateNick("x".repeat(25)).ok, false);
});

test("parseSlashCommand parses commands and multiline args", () => {
  assert.deepEqual(parseSlashCommand("/me waves hello"), { cmd: "me", arg: "waves hello" });
  assert.deepEqual(parseSlashCommand("/JOIN dev"), { cmd: "join", arg: "dev" });
  assert.equal(parseSlashCommand("hello world"), null);
});

test("clientId validation matches ASCII contract", () => {
  assert.equal(CLIENT_ID_RE.test("owl_123_456:1"), true);
  assert.equal(CLIENT_ID_RE.test("bad id"), false);
  assert.equal(CLIENT_ID_RE.test("x".repeat(65)), false);
});

test("token bucket rate limiter enforces burst and refills", () => {
  let state = { tokens: 5, lastRefill: 1000 };
  for (let i = 0; i < 5; i++) {
    const res = consumeRateToken(state, 1000);
    assert.equal(res.allowed, true);
    state = res.next;
  }
  const blocked = consumeRateToken(state, 1000);
  assert.equal(blocked.allowed, false);

  const refilled = consumeRateToken(blocked.next, 3000);
  assert.equal(refilled.allowed, true);
});

const SUPPORTED_LANGS = new Set([
  "en","ru","kk","uk","be","uz","ky","az","hy","ka",
  "tr","de","fr","es","pt","it","nl","pl","cs","sk",
  "ro","bg","sr","hr","sl","hu","el","sv","no","da",
  "fi","et","lv","lt","zh","ja","ko","vi","th","id",
  "ms","tl","hi","bn","ur","ar","fa","he","sw","ca",
]);
const normalizeLang = (raw) => {
  if (!raw) return "";
  const cleaned = raw.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return SUPPORTED_LANGS.has(cleaned) ? cleaned : "";
};
const sanitizeHttpsUrl = (raw) => {
  if (typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch { return null; }
};
const IMAGE_URL_RE = /https:\/\/[^\s<>"]+\.(?:png|jpe?g|gif|webp|svg)(?:\?[^\s<>"]*)?/i;

test("normalizeLang supports 50 languages including ru, kk, en and rejects unknown", () => {
  assert.equal(SUPPORTED_LANGS.size, 50);
  assert.equal(normalizeLang("ru-RU"), "ru");
  assert.equal(normalizeLang("kk_KZ"), "kk");
  assert.equal(normalizeLang("EN"), "en");
  assert.equal(normalizeLang("xx"), "");
});

test("sanitizeHttpsUrl allows only https URLs and extracts images", () => {
  assert.equal(sanitizeHttpsUrl("https://example.com/a.png"), "https://example.com/a.png");
  assert.equal(sanitizeHttpsUrl("http://example.com/a.png"), null);
  assert.equal(sanitizeHttpsUrl("javascript:alert(1)"), null);
  assert.equal("look https://cdn.site.org/pic.webp?v=2!".match(IMAGE_URL_RE)?.[0], "https://cdn.site.org/pic.webp?v=2!");
  assert.equal("https://owlchat.omch.workers.dev/img/general/abcd12345678.jpg?k=deadbeef".match(IMAGE_URL_RE)?.[0], "https://owlchat.omch.workers.dev/img/general/abcd12345678.jpg?k=deadbeef");
});

const parseWhisper = (text) => {
  const m = text.match(/^!@([^\s\p{Cc}\p{Cf}]+)(?:\s+([\s\S]*))?$/u);
  return m ? { target: m[1].trim(), body: (m[2] ?? "").trim() } : null;
};

test("parseWhisper extracts target nick and message body including unicode", () => {
  assert.deepEqual(parseWhisper("!@Рок_42 привет лично"), { target: "Рок_42", body: "привет лично" });
  assert.deepEqual(parseWhisper("!@Rock"), { target: "Rock", body: "" });
  assert.equal(parseWhisper("hello !@Rock"), null);
  assert.equal(parseWhisper("@Rock public mention"), null);
});
