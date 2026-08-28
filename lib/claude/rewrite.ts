import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ListingFacts, Rewrite, Vertical } from "@/types";
import { MODEL, getClient, renderListing, systemBlocks } from "./client";

const RewriteSchema = z.object({
  improved: z.string().describe("The rewritten listing description"),
  rationale: z.string().describe("Two or three sentences on what changed and why"),
});

const INSTRUCTIONS = `Rewrite this listing description in the voice appropriate to its vertical.

Hard constraints:
  - Use only facts present in the material given. Do not invent features, finishes, or history.
    If the copy is thin, it stays proportionally short — a fabricated detail is worse than a gap.
  - Remove generic praise and replace it with the concrete detail already available.
  - Remove any phrasing that describes the ideal occupant rather than the property.
  - Keep it to roughly the length of the original unless the original was padded with filler.

Write copy an experienced listing agent would be glad to publish under their own name.`;

export async function rewriteDescription(
  facts: ListingFacts,
  vertical: Vertical,
): Promise<Rewrite> {
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    system: systemBlocks(INSTRUCTIONS),
    messages: [{ role: "user", content: renderListing(facts, vertical) }],
    output_config: { format: zodOutputFormat(RewriteSchema) },
  });
  if (!res.parsed_output) throw new Error("rewrite: model returned no parsable output");
  return {
    original: facts.description ?? "",
    improved: res.parsed_output.improved,
    voice: vertical,
    rationale: res.parsed_output.rationale,
  };
}
