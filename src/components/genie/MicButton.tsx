import type { VoiceState } from "@/lib/useVoice";

export function MicButton({ state, disabled, onStart, onStop }: { state: VoiceState; disabled: boolean; onStart: () => void; onStop: () => void }) {
  const recording = state === "recording";
  const label = recording ? "Stop recording" : "Speak your order";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!recording && (state !== "idle" || disabled)}
      onClick={recording ? onStop : onStart}
      className={`rounded-lg border px-3 disabled:opacity-50 ${recording ? "animate-pulse border-red-500 bg-red-50 text-red-700" : "border-zinc-300 hover:border-orange-400"}`}
    >
      {recording ? "⏹" : "🎤"}
    </button>
  );
}
