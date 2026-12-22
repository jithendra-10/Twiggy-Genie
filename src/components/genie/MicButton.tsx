"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

const MAX_SECONDS = 15;

/** Records up to 15 s and hands back the text. The user reads it and presses Send: speech is never sent on its own. */
export function MicButton({ disabled, onText, onError }: { disabled: boolean; onText: (text: string) => void; onError: (message: string | null) => void }) {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "working">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true; // leaving the page: stop the microphone and drop the clip
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  async function start() {
    onError(null);
    setState("starting");
    let mic: MediaStream;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError("I can't use the microphone. Allow it in your browser, or type instead.");
      return setState("idle");
    }
    const release = () => mic.getTracks().forEach((t) => t.stop());
    if (gone.current) return release();

    const chunks: Blob[] = [];
    const rec = (recorder.current = new MediaRecorder(mic));
    const timer = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_SECONDS * 1000);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      release();
      if (gone.current) return;
      setState("working");
      try {
        const { text } = await api<{ text: string }>("/api/voice", { method: "POST", headers: { "Content-Type": rec.mimeType }, body: new Blob(chunks) });
        onText(text);
      } catch (e) {
        onError((e as { message?: string }).message || "Voice input failed. Please type instead.");
      }
      setState("idle");
    };
    rec.start();
    setState("recording");
  }

  const recording = state === "recording";
  const label = recording ? "Stop recording" : state === "working" ? "Writing down what you said" : "Speak your order";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={state === "starting" || state === "working" || (disabled && !recording)}
      onClick={() => (recording ? recorder.current?.stop() : void start())}
      className={`rounded-lg border px-3 disabled:opacity-50 ${recording ? "animate-pulse border-red-500 bg-red-50 text-red-700" : "border-zinc-300 hover:border-orange-400"}`}
    >
      {recording ? "⏹" : state === "working" ? "…" : "🎤"}
    </button>
  );
}
