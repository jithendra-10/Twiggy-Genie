/** Minimal HTTP client for /api/chat (used by the CLI and the eval). Parses the UI message SSE stream. */
import { readUIMessageStream, type UIMessage, type UIMessageChunk } from "ai";

export type Turn = { message: UIMessage; ms: number };

export class ChatError extends Error {
  /** True when the provider said slow down; worth waiting and retrying the same turn. */
  get rateLimited() {
    return /rate-limited|HTTP 429|HTTP 5\d\d|unavailable|empty response/i.test(this.message);
  }
}

function sseToChunks(body: ReadableStream<Uint8Array>): ReadableStream<UIMessageChunk> {
  const decoder = new TextDecoder();
  let buffer = "";
  return body.pipeThrough(
    new TransformStream<Uint8Array, UIMessageChunk>({
      transform(bytes, controller) {
        buffer += decoder.decode(bytes, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const ev of events) {
          const data = ev.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("");
          if (data && data !== "[DONE]") controller.enqueue(JSON.parse(data) as UIMessageChunk);
        }
      },
    }),
  );
}

export async function chatTurn(base: string, token: string, history: UIMessage[], text: string): Promise<Turn> {
  const t0 = Date.now();
  const user: UIMessage = { id: `u${history.length}`, role: "user", parts: [{ type: "text", text }] };
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ messages: [...history, user] }),
  });
  if (!res.ok || !res.body) throw new Error(`chat ${res.status}: ${await res.text()}`);
  let last: UIMessage | undefined;
  let streamError: string | undefined;
  let finished = false;
  const chunks = sseToChunks(res.body).pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      transform(chunk, controller) {
        if (chunk.type === "error") streamError = chunk.errorText;
        if (chunk.type === "finish") finished = true;
        controller.enqueue(chunk);
      },
    }),
  );
  for await (const m of readUIMessageStream({ stream: chunks, terminateOnError: false })) last = m;
  if (streamError) throw new ChatError(streamError);
  if (!last) throw new ChatError("empty response");
  // readUIMessageStream swallows a dropped connection, which would look like a finished turn.
  if (!finished) throw new ChatError("the stream was cut off before the reply finished");
  history.push(user, last);
  return { message: last, ms: Date.now() - t0 };
}

export function describe(m: UIMessage): string {
  const out: string[] = [];
  for (const p of m.parts as unknown as Array<{ type: string; text: string; toolName?: string; input?: unknown; output?: unknown; errorText?: string }>) {
    if (p.type === "text" && p.text.trim()) out.push(`  💬 ${p.text.trim().replace(/\n+/g, " ⏎ ").slice(0, 400)}`);
    const name = p.type === "dynamic-tool" ? p.toolName : p.type.startsWith("tool-") ? p.type.slice(5) : null;
    if (name) {
      const o = p.output as { isError?: boolean; content?: { text: string }[] } | undefined;
      const res = o?.isError ? `❌ ${o.content?.[0]?.text.slice(0, 140)}` : p.errorText ? `❌ ${p.errorText}` : "✓";
      out.push(`  🔧 ${name}(${JSON.stringify(p.input)}) ${res}`);
    }
  }
  if (m.metadata) out.push(`  📊 ${JSON.stringify(m.metadata)}`);
  return out.join("\n");
}

/** A fresh user with this profile (POST /api/eval/token). Throws rather than returning an undefined token. */
export async function evalToken(base: string, profile: unknown): Promise<string> {
  const res = await fetch(`${base}/api/eval/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
  if (!res.ok) throw new Error(`eval/token ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { token: string }).token;
}
