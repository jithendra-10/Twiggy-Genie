"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, type Profile } from "./client";

/** Loads the signed-in user's profile; sends them to /login if there is no session. */
export function useProfile() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const reload = useCallback(
    () =>
      api<{ user: Profile }>("/api/me").then(
        (r) => setProfile(r.user),
        () => router.replace("/login"),
      ),
    [router],
  );
  useEffect(() => {
    api<{ user: Profile }>("/api/me").then(
      (r) => setProfile(r.user),
      () => router.replace("/login"),
    );
  }, [router]);
  return { profile, setProfile, reload };
}
