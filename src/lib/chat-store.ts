/**
 * Keeps the Genie chat in this browser, so a refresh in the middle of an order does not lose it.
 * One chat per account. Nothing goes to our server: the browser already sends the conversation with each message.
 * An old preview in a restored chat is harmless: the server refuses an expired, used or outdated confirmation id.
 */
import type { UIMessage } from "ai";

const PREFIX = "twiggy-chat:";
/** After a day, start fresh: an old "under 150" should not limit today's order. */
export const KEEP_MS = 24 * 60 * 60_000;
/** Genie reads the last 40 messages. The API accepts 200. */
export const KEEP_MESSAGES = 60;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function saveChat(store: Store, account: string, messages: UIMessage[], now = Date.now()) {
  try {
    if (!messages.length) return store.removeItem(PREFIX + account);
    const recent = messages.slice(-KEEP_MESSAGES);
    const start = recent.findIndex((m) => m.role === "user"); // never start in the middle of a turn
    store.setItem(PREFIX + account, JSON.stringify({ savedAt: now, messages: recent.slice(Math.max(start, 0)) }));
  } catch {
    // Storage full or blocked: the chat still works, it just won't survive a refresh.
  }
}

export function loadChat<M extends UIMessage>(store: Store, account: string, now = Date.now()): M[] {
  try {
    const saved = JSON.parse(store.getItem(PREFIX + account) ?? "null") as { savedAt: number; messages: M[] } | null;
    if (!saved || now - saved.savedAt > KEEP_MS || !Array.isArray(saved.messages)) return [];
    return saved.messages.every((m) => typeof m?.id === "string" && Array.isArray(m.parts)) ? saved.messages : [];
  } catch {
    return [];
  }
}

/** On log out: the next person at this computer must not find the chat. */
export function forgetChats(store: Storage) {
  try {
    for (const key of Object.keys(store)) if (key.startsWith(PREFIX)) store.removeItem(key);
  } catch {
    // Storage blocked: nothing was saved either.
  }
}
