/** Tiny, safe markdown for Genie replies: **bold**, `code`, bullet and numbered lines. No HTML injection: React escapes text. */
import { Fragment, type ReactNode } from "react";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((chunk, i) => {
    if (chunk.startsWith("**") && chunk.endsWith("**")) return <strong key={i}>{chunk.slice(2, -2)}</strong>;
    if (chunk.startsWith("`") && chunk.endsWith("`")) return <code key={i} className="rounded bg-zinc-100 px-1 text-[0.9em]">{chunk.slice(1, -1)}</code>;
    return <Fragment key={i}>{chunk}</Fragment>;
  });
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-1">
      {text.split("\n").map((line, i) => {
        const bullet = line.match(/^\s*[-*]\s+(.*)$/);
        if (bullet) return <div key={i} className="pl-3">• {inline(bullet[1])}</div>;
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <div key={i}>{inline(line)}</div>;
      })}
    </div>
  );
}
