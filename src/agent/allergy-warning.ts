/**
 * Adds the "Allergy warning" (an allergen the menu data knows nothing about) to Genie's reply in code.
 * Asked by prompt only, the fallback model left it out for a sesame allergy, which reads as "this is safe".
 */
import type { TextStreamPart, ToolSet } from "ai";
import { ALLERGY_WARNING } from "@/domain/allergens";

/** The warning inside a tool result, if there is one: search has it in notes, the cart in warnings. */
export function warningIn(output: unknown): string | undefined {
  const data = (output as { structuredContent?: { notes?: string[]; warnings?: string[] } } | undefined)?.structuredContent;
  return [...(data?.notes ?? []), ...(data?.warnings ?? [])].find((n) => n.startsWith(ALLERGY_WARNING));
}

/** For streamText: after a tool result with a warning, the next text ends with it, once per reply. */
export function allergyWarningTransform() {
  return () => {
    let warning: string | undefined;
    let text = "";
    let done = false;
    return new TransformStream<TextStreamPart<ToolSet>, TextStreamPart<ToolSet>>({
      transform(chunk, controller) {
        if (chunk.type === "tool-result") warning = warningIn(chunk.output) ?? warning;
        if (chunk.type === "text-delta") text += chunk.text;
        if (chunk.type === "text-end" && warning && !done && text.trim()) {
          if (!text.includes(ALLERGY_WARNING)) controller.enqueue({ type: "text-delta", id: chunk.id, text: `\n\n${warning}` });
          done = true;
        }
        controller.enqueue(chunk);
      },
    });
  };
}
