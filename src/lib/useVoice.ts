"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

export const MAX_SECONDS = 15;
const TAIL_MS = 500; // people press stop while saying the last word, and "₹300 के अंदर" without "अंदर" is not a limit
export type VoiceState = "idle" | "starting" | "recording" | "working";

/** Records up to 15 s and hands back the text. The user reads it and presses Send: speech is never sent on its own. */
export function useVoice({ onText, onError }: { onText: (text: string) => void; onError: (message: string | null) => void }) {
  const [state, setState] = useState<VoiceState>("idle");
  const [mic, setMic] = useState<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);

  const stop = () => {
    const rec = recorder.current;
    setTimeout(() => rec?.state === "recording" && rec.stop(), TAIL_MS);
  };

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
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError("I can't use the microphone. Allow it in your browser, or type instead.");
      return setState("idle");
    }
    const release = () => stream.getTracks().forEach((t) => t.stop());
    if (gone.current) return release();

    const chunks: Blob[] = [];
    const rec = (recorder.current = new MediaRecorder(stream));
    const timer = setTimeout(stop, MAX_SECONDS * 1000);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      release();
      if (gone.current) return;
      setMic(null);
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
    setMic(stream);
    setState("recording");
  }

  return { state, mic, start, stop };
}
