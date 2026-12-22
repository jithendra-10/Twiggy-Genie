import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { DomainError } from "@/domain/errors";
import type { UserCtx } from "./context";

/** The site is public and speech is paid per second, so clips are capped per user and for everyone together. */
const CLIPS_PER_USER = 20;
const clipsPerDay = () => Number(process.env.VOICE_DAILY_CLIPS || 100);
export const MAX_AUDIO_BYTES = 1_000_000; // 15 s from a browser is 100-300 KB
const FORMATS = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg"];

const sarvamReply = z.object({ transcript: z.string(), language_code: z.string().nullish() });

/**
 * Speech to text with Sarvam. The audio is not stored. The text goes back to the user to check and send;
 * it never reaches Genie directly.
 * "codemix" writes amounts as digits ("₹300"), which the price-limit check needs. The Latin-script mode
 * writes "teen sau rupaye".
 */
export async function transcribe(user: UserCtx, audio: ArrayBuffer, contentType: string) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new DomainError("VOICE_UNAVAILABLE", "Voice input is not set up. Please type instead.");
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (!FORMATS.includes(type)) throw new DomainError("BAD_REQUEST", `Send audio as one of: ${FORMATS.join(", ")}`);
  if (!audio.byteLength || audio.byteLength > MAX_AUDIO_BYTES) throw new DomainError("BAD_REQUEST", "The recording is empty or too long");
  await countClip(user.userId);

  const form = new FormData();
  form.set("file", new Blob([audio], { type }), `clip.${type.split("/")[1]}`);
  form.set("model", "saaras:v4");
  form.set("mode", "codemix");
  let reply;
  try {
    const res = await fetch("https://api.sarvam.ai/speech-to-text", { method: "POST", headers: { "api-subscription-key": key }, body: form, signal: AbortSignal.timeout(25_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    reply = sarvamReply.parse(await res.json());
  } catch (e) {
    console.error("[voice] Sarvam failed:", e instanceof Error ? e.message : e);
    throw new DomainError("VOICE_UNAVAILABLE", "Voice input is not working right now. Please type instead.");
  }
  const text = reply.transcript.trim().slice(0, 500);
  if (!text) throw new DomainError("VOICE_NOT_HEARD", "I didn't catch that. Please try again.");
  return { text, language: reply.language_code ?? null };
}

/** Records the clip only while both daily limits allow it, in one statement. */
async function countClip(userId: string) {
  const { rows } = await getDb().execute(sql`
    insert into voice_clips (user_id)
    select ${userId}::uuid
    where (select count(*) from voice_clips where user_id = ${userId}::uuid and created_at > now() - interval '1 day') < ${CLIPS_PER_USER}
      and (select count(*) from voice_clips where created_at > now() - interval '1 day') < ${clipsPerDay()}
    returning id`);
  if (!rows.length) throw new DomainError("VOICE_LIMIT", "Voice input has reached its limit for today. Please type instead.");
}
