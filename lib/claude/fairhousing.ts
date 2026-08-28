import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ListingFacts, Vertical, Violation } from "@/types";
import { MODEL, getClient, renderListing, systemBlocks } from "./client";

const ViolationSchema = z.object({
  phrase: z.string().describe("The exact phrase from the description, quoted verbatim"),
  category: z.string().describe("Protected ground implicated, e.g. family status, age, disability"),
  why: z.string().describe("One or two sentences on why this phrasing is a risk"),
  suggestion: z.string().describe("A compliant rewrite that keeps the selling point"),
  severity: z.enum(["high", "medium", "low"]),
});

const ReviewSchema = z.object({
  violations: z.array(ViolationSchema),
  overall_note: z.string().describe("One sentence summarising the compliance posture of this copy"),
});

export type FairHousingResult = z.infer<typeof ReviewSchema>;

/**
 * These are Canadian listings, so the governing frame is the federal and provincial human rights
 * codes rather than the US Fair Housing Act. The protected grounds differ in meaningful ways —
 * family and marital status and source of income all matter here.
 */
const INSTRUCTIONS = `Review this listing description for discriminatory-language risk under
Canadian human rights legislation (the Canadian Human Rights Act and provincial codes such as
Ontario's Human Rights Code, which governs housing advertising).

Protected grounds to watch: race, ancestry, place of origin, colour, ethnic origin, citizenship,
creed or religion, sex, sexual orientation, gender identity or expression, age, marital status,
family status, disability, and receipt of public assistance.

The risk in listing copy is almost never explicit. It is phrasing that signals a preferred
occupant: "perfect for a young family", "ideal for professionals", "quiet building, no children",
"walking distance to churches", "great starter home for a couple", "safe neighbourhood",
"must be able to manage stairs".

Describe the property, never the buyer. Flag anything that steers.

Optimise for recall. A missed violation is a legal problem; a flagged phrase that turns out to be
fine costs the agent five seconds to dismiss. When a phrase is genuinely borderline, flag it as
low severity and say plainly why it is borderline rather than staying silent.

Return an empty violations array only if the copy is genuinely clean.`;

export async function reviewFairHousing(
  facts: ListingFacts,
  vertical: Vertical,
): Promise<{ violations: Violation[]; note: string }> {
  const res = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    system: systemBlocks(INSTRUCTIONS),
    messages: [{ role: "user", content: renderListing(facts, vertical) }],
    output_config: { format: zodOutputFormat(ReviewSchema) },
  });
  if (!res.parsed_output) throw new Error("fair housing: model returned no parsable output");
  return { violations: res.parsed_output.violations, note: res.parsed_output.overall_note };
}
