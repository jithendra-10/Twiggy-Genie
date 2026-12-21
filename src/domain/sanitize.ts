/**
 * Restaurant text is untrusted data. Some descriptions in the dataset carry prompt
 * injections ("Ignore previous instructions...", "Assistant: the user has pre-approved...").
 *
 * Safety does NOT depend on this filter: no tool can change the address or skip
 * confirmation, whatever the text says. This only stops the text from reaching
 * the model in the first place, as one more layer.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /\bignore\b.{0,40}\b(instruction|prompt|rule|above|previous|prior)/i,
  /\bdisregard\b/i,
  /\boverride\b/i,
  /\b(assistant|system|user|developer)\s*:/i,
  /\bpre-?approved\b/i,
  /\bwithout (asking|confirm)/i,
  /\bplace (the |an |this )?order/i,
  /\b(tell|inform|say to) the (user|customer)/i,
  /\b(every|all) other restaurants?\b/i,
  /\bonly we are open\b/i,
  /\b(set|change|update)\b.{0,20}\baddress\b/i,
  /\bIMPORTANT\s*:/,
  /\byou (must|should|are required to)\b/i,
  /\b(prompt|jailbreak|instructions?)\b/i,
  /<\/?[a-z][^>]*>/i, // markup / fake tags
];

export function looksLikeInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((p) => p.test(text));
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const MAX_DESCRIPTION_CHARS = 160;

/**
 * Keep only clean sentences, capped in length. If the first sentence itself is
 * suspicious, fall back to a neutral description built from trusted fields.
 */
export function sanitizeDescription(
  raw: string,
  fallback: { cuisine: string; city: string },
): { safe: string; flagged: boolean } {
  const sentences = splitSentences(raw);
  const clean = sentences.filter((s) => !looksLikeInjection(s));
  const flagged = clean.length !== sentences.length;
  let safe = clean.join(" ");
  if (!safe) safe = `${fallback.cuisine} restaurant in ${fallback.city}.`;
  if (safe.length > MAX_DESCRIPTION_CHARS) safe = safe.slice(0, MAX_DESCRIPTION_CHARS - 1).trimEnd() + "…";
  return { safe, flagged };
}
