/** Voice input against the real database, with Sarvam faked: limits hold, and bad input never reaches (or bills) Sarvam. */
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { voiceClips } from "@/db/schema";
import { MAX_AUDIO_BYTES, transcribe } from "@/services/voice";
import { cleanup, expectCode, makeUser } from "./helpers";

const realFetch = globalThis.fetch;
const sarvam = vi.fn<(init: RequestInit) => Response>();
const hears = (transcript: string) => sarvam.mockImplementation(() => Response.json({ transcript, language_code: "hi-IN" }));
const clip = new Uint8Array(2000).buffer;

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", "test-key");
  vi.stubEnv("VOICE_DAILY_CLIPS", "100000");
  vi.stubGlobal("fetch", async (url: RequestInfo | URL, init: RequestInit = {}) => (String(url).includes("sarvam.ai") ? sarvam(init) : realFetch(url, init)));
  sarvam.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
afterAll(cleanup);

const T = { timeout: 60_000 };

it("returns the text and asks for amounts as digits", T, async () => {
  const { ctx } = await makeUser({ diet: "veg" });
  hears(" ₹300 के अंदर veg खाना ");
  expect(await transcribe(ctx, clip, "audio/webm;codecs=opus")).toEqual({ text: "₹300 के अंदर veg खाना", language: "hi-IN" });
  const form = sarvam.mock.calls[0][0].body as FormData;
  expect(form.get("mode")).toBe("codemix");
  expect((form.get("file") as Blob).type).toBe("audio/webm");
});

it("refuses bad input before paying for it", T, async () => {
  const { ctx } = await makeUser({ diet: "veg" });
  await expectCode(transcribe(ctx, clip, "text/html"), "BAD_REQUEST");
  await expectCode(transcribe(ctx, new ArrayBuffer(0), "audio/webm"), "BAD_REQUEST");
  await expectCode(transcribe(ctx, new ArrayBuffer(MAX_AUDIO_BYTES + 1), "audio/webm"), "BAD_REQUEST");
  vi.stubEnv("SARVAM_API_KEY", "");
  await expectCode(transcribe(ctx, clip, "audio/webm"), "VOICE_UNAVAILABLE");
  expect(sarvam).not.toHaveBeenCalled();
});

it("says so when nothing was heard or Sarvam fails, without leaking its reply", T, async () => {
  const { ctx } = await makeUser({ diet: "veg" });
  hears("  ");
  await expectCode(transcribe(ctx, clip, "audio/webm"), "VOICE_NOT_HEARD");
  sarvam.mockImplementation(() => new Response("secret detail", { status: 402 }));
  expect((await expectCode(transcribe(ctx, clip, "audio/webm"), "VOICE_UNAVAILABLE")).message).not.toContain("secret");
});

it("stops one user at 20 clips a day, and everyone at the shared limit", T, async () => {
  const [{ ctx: heavy }, { ctx: other }] = await Promise.all([makeUser({ diet: "veg" }), makeUser({ diet: "veg" })]);
  await getDb().insert(voiceClips).values(Array.from({ length: 19 }, () => ({ userId: heavy.userId })));
  hears("haan");
  await transcribe(heavy, clip, "audio/webm"); // the 20th
  await expectCode(transcribe(heavy, clip, "audio/webm"), "VOICE_LIMIT");
  await transcribe(other, clip, "audio/webm"); // someone else is not affected
  vi.stubEnv("VOICE_DAILY_CLIPS", "20");
  await expectCode(transcribe(other, clip, "audio/webm"), "VOICE_LIMIT");
  expect(sarvam).toHaveBeenCalledTimes(2);
});
