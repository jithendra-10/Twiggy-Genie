"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Mark } from "@/components/Logo";
import { Nav } from "@/components/Nav";
import { OrderCard, PreviewCard, ToolChip, toolNameOf, type ToolPartData } from "@/components/genie/ToolPart";
import { SidePanel } from "@/components/genie/SidePanel";
import { MealShortcut } from "@/components/genie/MealShortcut";
import { MicButton } from "@/components/genie/MicButton";
import { Markdown } from "@/components/genie/Markdown";
import { VoiceBar } from "@/components/genie/VoiceBar";
import { OrderNotice } from "@/components/genie/OrderNotice";
import { loadChat, saveChat } from "@/lib/chat-store";
import { api, type Profile } from "@/lib/client";
import { changedAnOrder } from "@/lib/resend";
import { useAutoResend } from "@/lib/useAutoResend";
import { useOrderUpdates } from "@/lib/useOrderUpdates";
import { useProfile } from "@/lib/useProfile";
import { useVoice } from "@/lib/useVoice";
import type { OrderMemory } from "@/services/memory";
import type { GenieMetadata } from "@/app/api/chat/route";

const SUGGESTIONS = [
  "Something spicy and veg under ₹300, delivered fast",
  "Paneer biryani for 4 people",
  "A dessert under ₹150",
  "Where is my order?",
];

const CART_TOOLS = ["add_to_cart", "preview_order", "place_order", "cancel_order"];
const ORDER_TOOLS = ["place_order", "cancel_order"];

/** How many calls to these tools have finished: changes exactly when there is something new to load. */
const finishedCalls = (parts: ToolPartData[], tools: string[]) => parts.filter((p) => tools.includes(toolNameOf(p) ?? "") && p.state === "output-available").length;

export default function GeniePage() {
  const { profile } = useProfile();
  if (!profile) return <main className="p-8 text-zinc-500">Loading…</main>;
  return <Chat key={profile.email} profile={profile} />;
}

function Chat({ profile }: { profile: Profile }) {
  const [restored] = useState(() => loadChat<UIMessage<GenieMetadata>>(window.localStorage, profile.email));
  const [input, setInput] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voice = useVoice({ onError: setVoiceError, onText: (text) => setInput((typed) => (typed.trim() ? `${typed.trim()} ${text}` : text)) });
  const [usual, setUsual] = useState<OrderMemory["usuals"][number]>();
  const { messages, setMessages, sendMessage, regenerate, status, error, clearError, stop } = useChat<UIMessage<GenieMetadata>>({
    messages: restored,
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const busy = status === "submitted" || status === "streaming";
  const last = messages[messages.length - 1];
  const brokenReply = last?.role === "assistant" ? (last.parts as ToolPartData[]) : [];
  const autoResend = useAutoResend(error, brokenReply, regenerate);
  const bottom = useRef<HTMLDivElement>(null);

  const parts = useMemo(() => messages.flatMap((m) => m.parts as ToolPartData[]), [messages]);
  const { orders, notices } = useOrderUpdates(finishedCalls(parts, ORDER_TOOLS), messages.length);
  const noticesAfter = (count: number) => notices.filter((n) => n.afterMessage === count).map((n) => <OrderNotice key={`${n.order_id}-${n.status}`} order={n} />);

  useEffect(() => {
    // "nearest": the default also scrolls the whole page, which pushed the chat off the screen on phones.
    // Braces matter: newer browsers return a Promise from scrollIntoView, and React treats a returned value as cleanup.
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, notices, error]);

  useEffect(() => {
    // Not while a reply is streaming: a half-written tool call could not be sent back to the model.
    if (status !== "streaming") saveChat(window.localStorage, profile.email, messages);
  }, [messages, status, profile.email]);

  useEffect(() => {
    // Only a shortcut on the empty chat: if it fails, the chat works without it.
    api<OrderMemory>("/api/me/usual").then((m) => setUsual(m.usuals.find((u) => u.items.length)), () => {});
  }, []);

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    autoResend.reset();
    void sendMessage({ text });
    setInput("");
  };

  const newChat = () => {
    autoResend.reset();
    clearError();
    setMessages([]);
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <>
      <Nav email={profile.email} />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1fr_320px]">
        <section className="flex h-[calc(100vh-6.5rem)] min-h-[480px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50/50">
          {messages.length > 0 && (
            <div className="flex justify-end border-b border-zinc-200 bg-white px-3 py-2">
              <button onClick={newChat} disabled={busy} title="Your cart and orders stay as they are" className="rounded-md border border-zinc-300 px-2 py-1 text-sm hover:bg-zinc-50 disabled:opacity-50">New chat</button>
            </div>
          )}
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center gap-4 py-16 text-center">
                <Mark className="h-20 w-16" />
                <p className="max-w-md text-zinc-600">
                  Hi! Tell me what you feel like eating. I only show food that fits your diet and allergies, and I never
                  order without your yes.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {usual && (
                    <button onClick={() => send("Order my usual")} className="rounded-full border border-orange-400 bg-orange-50 px-3 py-1.5 text-sm font-medium hover:bg-orange-100">
                      My usual from {usual.restaurant}
                    </button>
                  )}
                  <MealShortcut onPick={send} />
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:border-orange-400">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {noticesAfter(0)}
            {messages.map((m, index) => (
              <Fragment key={m.id}>
              <div className={m.role === "user" ? "flex justify-end" : "flex flex-col gap-2"}>
                {m.role === "user" ? (
                  <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-orange-600 px-4 py-2 text-white">
                    {m.parts.map((p, i) => (p.type === "text" ? <span key={i}>{p.text}</span> : null))}
                  </div>
                ) : (
                  <>
                    {(m.parts as ToolPartData[]).map((p, i) => {
                      if (p.type === "text") {
                        const text = (p as { text?: string }).text?.trim();
                        return text ? (
                          <div key={i} className="max-w-[85%] rounded-2xl rounded-bl-sm bg-white px-4 py-2 shadow-sm">
                            <Markdown text={text} />
                          </div>
                        ) : null;
                      }
                      const name = toolNameOf(p);
                      if (!name) return null;
                      const data = p.state === "output-available" && !p.output?.isError ? p.output?.structuredContent : undefined;
                      return (
                        <div key={p.toolCallId ?? i} className="flex flex-col gap-2">
                          <ToolChip part={p} />
                          {name === "preview_order" && data && (
                            <PreviewCard
                              data={data}
                              canConfirm={m.id === lastAssistant?.id && !busy}
                              onConfirm={send}
                              onChange={() => setInput("Change: ")}
                            />
                          )}
                          {name === "place_order" && data && <OrderCard data={data} />}
                        </div>
                      );
                    })}
                    {m.metadata?.latencyMs !== undefined && (
                      <div className="text-[11px] text-zinc-400">
                        {m.metadata.toolCalls} tool call{m.metadata.toolCalls === 1 ? "" : "s"} · {(m.metadata.latencyMs / 1000).toFixed(1)} s ·{" "}
                        {((m.metadata.inputTokens ?? 0) + (m.metadata.outputTokens ?? 0)).toLocaleString()} tokens
                        {m.metadata.gateBlocks?.length ? ` · blocked by code: ${m.metadata.gateBlocks.join(", ")}` : ""}
                      </div>
                    )}
                  </>
                )}
              </div>
              {noticesAfter(index + 1)}
              </Fragment>
            ))}
            {status === "submitted" && <div className="text-sm text-zinc-500">Genie is thinking…</div>}
            {status === "ready" && last?.role === "user" && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                <span>Genie&apos;s reply was interrupted.</span>
                <button onClick={() => void regenerate()} className="shrink-0 underline">Get the reply</button>
              </div>
            )}
            {error && autoResend.secondsLeft !== null && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                <span role="status">Genie is busy. Sending your message again in <span aria-hidden>{autoResend.secondsLeft} s</span><span className="sr-only">a moment</span>…</span>
                <button onClick={autoResend.giveUp} className="shrink-0 underline">Don&apos;t resend</button>
              </div>
            )}
            {error && autoResend.secondsLeft === null && (
              <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {changedAnOrder(brokenReply) ? "Genie could not finish its reply, but your order was updated as shown above." : `Something went wrong: ${error.message}`}
              </div>
            )}
            <div ref={bottom} />
          </div>

          {voiceError && <div role="alert" className="border-t border-zinc-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">{voiceError}</div>}
          <form
            className="flex gap-2 border-t border-zinc-200 bg-white p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            {voice.state === "idle" ? (
              <input
                className="input min-w-0 flex-1"
                placeholder="e.g. veg biryani under ₹300, or 'haan, order kar do'"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                autoFocus
              />
            ) : (
              <VoiceBar state={voice.state} mic={voice.mic} />
            )}
            <MicButton state={voice.state} disabled={busy} onStart={() => void voice.start()} onStop={voice.stop} />
            {busy ? (
              <button type="button" onClick={() => stop()} className="rounded-lg border border-zinc-300 px-4">Stop</button>
            ) : (
              <button disabled={voice.state !== "idle"} className="rounded-lg bg-orange-600 px-4 font-medium text-white hover:bg-orange-700 disabled:opacity-50">Send</button>
            )}
          </form>
        </section>
        <SidePanel profile={profile} refreshKey={finishedCalls(parts, CART_TOOLS)} orders={orders} />
      </main>
    </>
  );
}
