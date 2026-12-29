export const MAX_NICK_LENGTH = 24;
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_CLIENT_ID_LENGTH = 64;
export const MAX_TOPIC_LENGTH = 160;
export const MAX_EMOJI_LENGTH = 8;
export const MAX_URL_LENGTH = 512;
export const HISTORY_DEFAULT_LIMIT = 50;
export const HISTORY_MAX_LIMIT = 50;

export const DEFAULT_ROOMS = ["general", "dev", "random", "ru"] as const;
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "🔥", "👀", "✅", "🎉", "🚀"] as const;

export const SUPPORTED_LANGS = [
  "en", "ru", "kk", "uk", "be", "uz", "ky", "az", "hy", "ka",
  "tr", "de", "fr", "es", "pt", "it", "nl", "pl", "cs", "sk",
  "ro", "bg", "sr", "hr", "sl", "hu", "el", "sv", "no", "da",
  "fi", "et", "lv", "lt", "zh", "ja", "ko", "vi", "th", "id",
  "ms", "tl", "hi", "bn", "ur", "ar", "fa", "he", "sw", "ca",
] as const;

export type SystemBranchKind = "stable" | "preview";

export interface SystemVoteCount {
  branch: string;
  commit: string;
  votes: number;
}

const LANG_SET = new Set<string>(SUPPORTED_LANGS);
const SYSTEM_BRANCH_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/;

export function systemBranchKind(branch: string): SystemBranchKind | null {
  const match = branch.match(SYSTEM_BRANCH_RE);
  if (!match) return null;
  return match[3] === undefined ? "stable" : "preview";
}

export function systemBranchWorkerName(branch: string): string | null {
  return systemBranchKind(branch) ? `owlchat-${branch.replaceAll(".", "-")}` : null;
}

export function systemBranchTieBreak(a: string, b: string): number {
  const aKind = systemBranchKind(a);
  const bKind = systemBranchKind(b);
  if (aKind !== bKind) return aKind === "stable" ? -1 : 1;
  const aParts = a.split(".").map(Number);
  const bParts = b.split(".").map(Number);
  for (let i = 0; i < Math.min(aParts.length, bParts.length); i++) {
    if (aParts[i] !== bParts[i]) return aParts[i] - bParts[i];
  }
  return aParts.length - bParts.length;
}

export function utcWeekStart(timestamp: number): number {
  const date = new Date(timestamp);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  return date.getTime();
}

export function strictMajorityWinner(
  counts: SystemVoteCount[],
  totalVotes: number,
  minimumVotes = 20,
): SystemVoteCount | null {
  if (totalVotes < minimumVotes) return null;
  const winners = counts.filter((entry) => entry.votes * 2 > totalVotes);
  return winners.length === 1 ? winners[0] : null;
}

export type EventKind = "message" | "action" | "system";

export interface ChatEvent {
  type: "event";
  id: number;
  room: string;
  kind: EventKind;
  nick: string;
  text: string;
  imageUrl?: string | null;
  time: number;
  replyTo?: number | null;
  replyNick?: string | null;
  replyPreview?: string | null;
  editedAt?: number | null;
  deleted?: boolean;
  private?: boolean;
  privateToNick?: string | null;
  reactions?: Record<string, string[]>;
  mine?: boolean;
  clientId?: string;
}

export type StoredMessageRow = {
  id: number;
  room: string;
  kind: EventKind;
  nick: string;
  author_id: string | null;
  text: string;
  image_url: string | null;
  reply_to: number | null;
  reply_nick: string | null;
  reply_preview: string | null;
  private_to: string | null;
  private_to_nick: string | null;
  edited_at: number | null;
  deleted: number;
  time: number;
};

export type ClientPacket =
  | { type: "input"; text: string; imageUrl?: string; clientId?: string; replyTo?: number; privateTo?: string }
  | { type: "restore_nick"; nick: string }
  | { type: "restore_auth"; token: string }
  | { type: "resume_moderation"; token: string }
  | { type: "set_lang"; lang: string; translatePrivate?: boolean }
  | { type: "react"; messageId: number; emoji: string }
  | { type: "edit"; messageId: number; text: string }
  | { type: "delete"; messageId: number }
  | { type: "typing"; active: boolean }
  | { type: "history_before"; beforeId: number; limit?: number }
  | { type: "ping"; ts: number }
  | { type: "report"; messageId: number; reason?: string };

const ROOM_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/;
const NICK_BAD_RE = /[\s\p{Cc}\p{Cf}]/u;
const CLIENT_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const IMAGE_URL_RE = /https:\/\/[^\s<>"]+\.(?:png|jpe?g|gif|webp|svg)(?:\?[^\s<>"]*)?/i;

export function normalizeLang(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return LANG_SET.has(cleaned) ? cleaned : "";
}

export function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractFirstImageUrl(text: string): string | null {
  const m = text.match(IMAGE_URL_RE);
  return m ? sanitizeHttpsUrl(m[0]) : null;
}

export function sanitizeRoom(raw: string | null | undefined): string {
  const cleaned = (raw ?? "general").trim().toLowerCase().replace(/^#+/, "");
  return ROOM_RE.test(cleaned) ? cleaned : "general";
}

export function isValidRoom(raw: string): boolean {
  const cleaned = raw.trim().toLowerCase().replace(/^#+/, "");
  return ROOM_RE.test(cleaned);
}

export function validateNick(raw: string): { ok: true; nick: string } | { ok: false; reason: string } {
  const nick = raw.trim();
  if (nick.length === 0) return { ok: false, reason: "Nickname cannot be empty." };
  if ([...nick].length > MAX_NICK_LENGTH) {
    return { ok: false, reason: `Nickname must be at most ${MAX_NICK_LENGTH} characters.` };
  }
  if (NICK_BAD_RE.test(nick)) {
    return { ok: false, reason: "Nickname cannot contain spaces or control characters." };
  }
  return { ok: true, nick };
}

export function sanitizeText(raw: string, maxLen = MAX_MESSAGE_LENGTH): { ok: true; text: string } | { ok: false; reason: string } {
  const cleaned = raw.replace(/\r\n?/g, "\n").replace(CONTROL_RE, "").trim();
  if (cleaned.length === 0) return { ok: false, reason: "empty" };
  if ([...cleaned].length > maxLen) return { ok: false, reason: "too_long" };
  return { ok: true, text: cleaned };
}

export function sanitizeClientId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  return CLIENT_ID_RE.test(raw) ? raw : undefined;
}

export function validateEmoji(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || [...trimmed].length > MAX_EMOJI_LENGTH) return null;
  if (/[\s\p{Cc}]/u.test(trimmed)) return null;
  return trimmed;
}

export function makePreview(text: string, max = 80): string {
  const single = text.replace(/\s+/g, " ").trim();
  const chars = [...single];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : single;
}

export function parseDefaultRooms(raw: string | undefined): string[] {
  if (!raw) return [...DEFAULT_ROOMS];
  const list = raw
    .split(",")
    .map((r) => r.trim().toLowerCase().replace(/^#+/, ""))
    .filter((r) => ROOM_RE.test(r));
  return list.length > 0 ? [...new Set(list)] : [...DEFAULT_ROOMS];
}

export function parseSlashCommand(text: string): { cmd: string; arg: string } | null {
  if (!text.startsWith("/")) return null;
  const match = text.match(/^\/([a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/);
  if (!match) return null;
  return { cmd: match[1].toLowerCase(), arg: (match[2] ?? "").trim() };
}

export function parseWhisper(text: string): { target: string; body: string } | null {
  const m = text.match(/^!@([^\s\p{Cc}\p{Cf}]+)(?:\s+([\s\S]*))?$/u);
  if (!m) return null;
  return { target: m[1].trim(), body: (m[2] ?? "").trim() };
}

export function randomToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

export interface RateState {
  tokens: number;
  lastRefill: number;
}

export function consumeRateToken(
  state: RateState,
  nowMs: number,
  capacity = 5,
  refillPerSec = 0.85,
): { allowed: boolean; next: RateState } {
  const elapsedSec = Math.max(0, (nowMs - state.lastRefill) / 1000);
  const tokens = Math.min(capacity, state.tokens + elapsedSec * refillPerSec);
  if (tokens < 1) {
    return { allowed: false, next: { tokens, lastRefill: nowMs } };
  }
  return { allowed: true, next: { tokens: tokens - 1, lastRefill: nowMs } };
}
