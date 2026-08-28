import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ListingFacts, Vertical } from "@/types";
import { MODEL, getClient, renderListing, systemBlocks } from "./client";

const SpecificitySchema = z.object({
  // Sub-scores rather than one number, so the UI can show what the copy weight is actually made of.
  // The dimension score is their sum — the model never reports a separate total that could disagree.
  detail_density: z.number().min(0).max(50).describe("0-50: density of concrete, verifiable detail"),
  feature_coverage: z.number().min(0).max(30).describe("0-30: coverage of the features a buyer needs"),
  freedom_from_filler: z.number().min(0).max(20).describe("0-20: 20 means no generic filler at all"),
  concrete_details: z.array(z.string()).describe("Specific, verifiable claims the copy actually makes"),
  filler_phrases: z.array(z.string()).describe("Generic phrases that occupy space without informing"),
  missing_topics: z.array(z.string()).describe("Things a buyer of this property would expect and did not get"),
  verdict: z.string().describe("One sentence a listing coach would say to the agent"),
  vertical_fit: z
    .number()
    .min(0)
    .max(100)
    .describe("0-100: how well the copy serves what a buyer in THIS vertical needs to know"),
  vertical_gaps: z
    .array(z.string())
    .describe("Vertical-specific information a buyer expects and the copy omits"),
});

export type SpecificityResult = z.infer<typeof SpecificitySchema>;

const INSTRUCTIONS = `Rate this listing description on specificity.

Score on the density of concrete, verifiable detail — not on length. A long description of
generic praise scores low. A short one naming materials, dimensions, and real features scores high.

Score three components independently — they sum to the copy score, so do not double-penalise:
  detail_density      (0-50) how much concrete, verifiable detail the copy contains
  feature_coverage    (0-30) whether it covers the features a buyer of this property needs
  freedom_from_filler (0-20) 20 = no generic filler; 0 = the copy is almost entirely filler

For calibration, a description that is almost entirely generic praise should land near
15-25 combined, and one dense with verifiable specifics near 85-100.

Quote filler phrases verbatim from the description so the agent can find them.

Score vertical_fit separately: how well does this copy serve what a buyer in THIS specific
vertical needs? A residential description attached to a commercial property scores low on
vertical fit even if the prose itself is strong.`;

export async function analyzeSpecificity(
  facts: ListingFacts,
  vertical: Vertical,
): Promise<SpecificityResult> {
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    system: systemBlocks(INSTRUCTIONS),
    messages: [{ role: "user", content: renderListing(facts, vertical) }],
    output_config: { format: zodOutputFormat(SpecificitySchema) },
  });
  if (!res.parsed_output) throw new Error("specificity: model returned no parsable output");
  return res.parsed_output;
}
