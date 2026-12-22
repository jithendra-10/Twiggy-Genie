/** Speech to text for the chat's mic button: raw audio in, { text, language } out. */
import { DomainError } from "@/domain/errors";
import { MAX_AUDIO_BYTES, transcribe } from "@/services/voice";
import { handle, requireUser } from "../_lib/http";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES) throw new DomainError("BAD_REQUEST", "The recording is too long");
  return Response.json(await transcribe(user, await req.arrayBuffer(), req.headers.get("content-type") ?? ""));
});
