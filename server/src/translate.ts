import type { Env } from "./index";
import { normalizeLang } from "./protocol";

const M2M_MAX_CHARS = 1000;

interface TranslationResult {
  translated: string;
  source: string;
  target: string;
  provider: "workers-ai" | "gtx" | "identity";
}

function splitChunks(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];
  const out: string[] = [];
  let rest = text;
  while (rest.length > 0) {
    if (rest.length <= maxLen) {
      out.push(rest);
      break;
    }
    let cut = rest.lastIndexOf("\n", maxLen);
    if (cut < maxLen / 2) cut = rest.lastIndexOf(" ", maxLen);
    if (cut < maxLen / 3) cut = maxLen;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  return out;
}

async function translateWithWorkersAi(
  ai: Ai,
  text: string,
  targetLang: string,
  sourceLang?: string,
): Promise<TranslationResult | null> {
  try {
    const input: Record<string, string> = {
      text: text.slice(0, M2M_MAX_CHARS),
      target_lang: targetLang,
    };
    if (sourceLang && sourceLang !== "auto") input.source_lang = sourceLang;
    const res = (await (ai as unknown as { run: (m: string, i: Record<string, string>) => Promise<{ translated_text?: string }> }).run(
      "@cf/meta/m2m100-1.2b",
      input,
    )) as { translated_text?: string };
    const translated = res?.translated_text?.trim();
    if (!translated) return null;
    return { translated, source: sourceLang || "auto", target: targetLang, provider: "workers-ai" };
  } catch {
    return null;
  }
}

async function translateWithGtx(text: string, targetLang: string, sourceLang = "auto"): Promise<TranslationResult | null> {
  try {
    const parts = splitChunks(text, 800);
    const outParts: string[] = [];
    let detected = sourceLang;
    for (const part of parts) {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(part)}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "OwlChat/1.1" },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
      const translatedPart = (data[0] as unknown[])
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
        .join("");
      if (!translatedPart) return null;
      outParts.push(translatedPart);
      if (typeof data[2] === "string") detected = data[2];
    }
    return {
      translated: outParts.join(" ").trim(),
      source: detected,
      target: targetLang,
      provider: "gtx",
    };
  } catch {
    return null;
  }
}

export async function translateText(
  env: Env,
  rawText: string,
  rawTarget: string,
  rawSource?: string,
): Promise<TranslationResult | null> {
  const text = rawText.trim();
  const target = normalizeLang(rawTarget);
  if (!text || !target) return null;

  const source = rawSource ? normalizeLang(rawSource) || "auto" : "auto";
  if (source === target) {
    return { translated: text, source, target, provider: "identity" };
  }

  // Prefer GTX for auto-detection (Workers AI m2m100 requires a known source_lang for best quality),
  // and fall back to Workers AI when source_lang is specified or GTX is unavailable.
  if (source !== "auto" && env.AI) {
    const aiRes = await translateWithWorkersAi(env.AI, text, target, source);
    if (aiRes) return aiRes;
  }

  const gtxRes = await translateWithGtx(text, target, source);
  if (gtxRes) return gtxRes;

  if (env.AI) {
    const aiFallback = await translateWithWorkersAi(env.AI, text, target, source === "auto" ? "en" : source);
    if (aiFallback) return aiFallback;
  }

  return null;
}
