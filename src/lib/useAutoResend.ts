"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { resendWait, type ResendPart } from "./resend";

/**
 * When the model is busy, waits and sends the same message again, a few times.
 * Returns the seconds left while waiting (null otherwise), and the functions to give up or start fresh.
 */
export function useAutoResend(error: Error | undefined, lastReply: ResendPart[], resend: () => Promise<void>) {
  const [attempt, setAttempt] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const [tick, setTick] = useState<{ attempt: number; left: number }>();
  const wait = error && !gaveUp ? resendWait(error.message, lastReply, attempt) : null;

  const again = useEffectEvent(() => {
    void resend();
    setAttempt(attempt + 1);
  });

  useEffect(() => {
    if (wait === null) return;
    const due = Date.now() + wait * 1000;
    const timer = setInterval(() => {
      const left = Math.ceil((due - Date.now()) / 1000);
      if (left > 0) return setTick({ attempt, left });
      clearInterval(timer);
      again();
    }, 1000);
    return () => clearInterval(timer);
  }, [wait, attempt]);

  return {
    secondsLeft: wait === null ? null : tick?.attempt === attempt ? tick.left : wait,
    giveUp: () => setGaveUp(true),
    /** Call when the user sends a new message: it gets its own attempts. */
    reset: () => {
      setAttempt(0);
      setGaveUp(false);
      setTick(undefined);
    },
  };
}
