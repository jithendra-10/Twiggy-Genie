import { describe, expect, it } from "vitest";
import type { TextStreamPart, ToolSet } from "ai";
import { allergyWarningTransform, warningIn } from "@/agent/allergy-warning";
import { uncheckedAllergensNote } from "@/domain/allergens";

const note = uncheckedAllergensNote(["sesame"])!;
const search = (notes: string[]) => ({ type: "tool-result", toolName: "search_restaurants", output: { structuredContent: { notes } } });
const says = (text: string) => [{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", text }, { type: "text-end", id: "t" }];

async function reply(...chunks: object[]): Promise<string> {
  const source = new ReadableStream<TextStreamPart<ToolSet>>({ start: (c) => (chunks.forEach((x) => c.enqueue(x as TextStreamPart<ToolSet>)), c.close()) });
  const reader = source.pipeThrough(allergyWarningTransform()()).getReader();
  let out = "";
  for (let r = await reader.read(); !r.done; r = await reader.read()) if (r.value.type === "text-delta") out += r.value.text;
  return out;
}

describe("allergy warning in Genie's reply", () => {
  it("is added when the model leaves it out", async () => {
    expect(await reply(search([note]), ...says("1. Idli, ₹272\nWhich one?"))).toBe(`1. Idli, ₹272\nWhich one?\n\n${note}`);
  });
  it("is not repeated when the reply already has it, or twice in one reply", async () => {
    expect(await reply(search([note]), ...says(`Idli. ${note}`))).toBe(`Idli. ${note}`);
    expect((await reply(search([note]), ...says("One"), search([note]), ...says("Two"))).split(note)).toHaveLength(2);
  });
  it("is absent when every allergen can be checked", async () => {
    expect(await reply(search(["3 matching dishes hidden"]), ...says("Idli"))).toBe("Idli");
    expect(warningIn({ isError: true })).toBeUndefined();
  });
});
