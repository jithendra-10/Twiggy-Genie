"use client";
import { useEffect, useState } from "react";
import { MAX_SECONDS, type VoiceState } from "@/lib/useVoice";

const BARS = 16;

/** Takes the place of the text box while the user speaks and while the speech is turned into text. */
export function VoiceBar({ state, mic }: { state: VoiceState; mic: MediaStream | null }) {
  return (
    <div className="input flex min-w-0 flex-1 items-center gap-3">
      {mic && <SoundLevel mic={mic} />}
      {state === "working" && <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-orange-600 border-t-transparent" />}
      <span role="status" className={`truncate text-zinc-600 ${state === "recording" ? "max-sm:sr-only" : ""}`}>
        {state === "recording" ? "Listening… press ⏹ when done" : state === "working" ? "Transcribing…" : "Allow the microphone to start…"}
      </span>
    </div>
  );
}

/** Bars that move with the voice, so the user can see the microphone hears them, and the time used. */
function SoundLevel({ mic }: { mic: MediaStream }) {
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(mic).connect(analyser); // not connected to the speakers: no echo
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const loudness = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
      setLevels((l) => [...l.slice(1), Math.min(1, loudness * 6)]);
      setSeconds(Math.floor((Date.now() - started) / 1000));
    }, 100);
    return () => {
      clearInterval(timer);
      void audio.close();
    };
  }, [mic]);

  return (
    <span aria-hidden className="flex shrink-0 items-center gap-2 text-red-700">
      <span className="flex h-6 items-center gap-0.5">
        {levels.map((l, i) => (
          <span key={i} className="w-1 rounded-full bg-red-500" style={{ height: `${15 + l * 85}%` }} />
        ))}
      </span>
      <span className="text-sm tabular-nums">{seconds}/{MAX_SECONDS} s</span>
    </span>
  );
}
