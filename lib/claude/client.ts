import Anthropic from "@anthropic-ai/sdk";
import type { ListingFacts, Vertical } from "@/types";
import { VERTICAL_COPY_GUIDANCE } from "@/lib/score/rubric";

export const MODEL = "claude-opus-5";

let cached: Anthropic | null = null;

export function getClient(): Anthropic {
  if (!cached) cached = new Anthropic(); // reads ANTHROPIC_API_KEY, or an `ant auth login` profile
  return cached;
}

export function hasCredentials(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/**
 * Shared, byte-stable preamble. It is identical for every listing, so it sits in its own
 * cache block ahead of the per-listing content — nothing volatile (no timestamps, no URL)
 * may leak into it or the cache stops hitting.
 */
const SHARED_PREAMBLE = `You are a listing quality analyst for a Canadian real estate brokerage.

You evaluate property listings the way a sharp listing coach would: specific, unsentimental,
and focused on what the agent can actually change today. You never invent facts about a
property that are not in the material you are given.

A recurring failure in listing copy is generic praise — "beautiful home", "great location",
"must see" — which occupies space without informing a buyer. Concrete, verifiable detail is
what you reward: materials, dimensions, period, layout, named amenities, real proximity facts.`;

/** System blocks with the stable prefix marked cacheable. */
export function systemBlocks(extra: string): Anthropic.TextBlockParam[] {
  return [
    {
      type: "text",
      text: SHARED_PREAMBLE,
      cache_control: { type: "ephemeral" },
    },
    { type: "text", text: extra },
  ];
}

/** Compact, deterministic rendering of a listing for the model. */
export function renderListing(facts: ListingFacts, vertical: Vertical): string {
  const lines = [
    `Vertical: ${vertical}`,
    `What good copy looks like here: ${VERTICAL_COPY_GUIDANCE[vertical]}`,
    "",
    `Address: ${facts.address ?? "unknown"}`,
    `Price: ${facts.price !== null ? `$${facts.price.toLocaleString("en-CA")} ${facts.currency ?? ""}`.trim() : "unknown"}`,
    `Property type: ${facts.propertyType ?? "unknown"}`,
    `Beds: ${facts.bedrooms ?? "—"} | Baths: ${facts.bathrooms ?? "—"} | Living area: ${facts.livingAreaText ?? "—"}`,
    `Lot: ${facts.lotSize ?? "—"} | Parking: ${facts.parking ?? "—"} | Year built: ${facts.yearBuilt ?? "—"}`,
    `Photos: ${facts.images.length} | Video: ${facts.hasVideo ? "yes" : "no"} | Virtual tour: ${facts.hasVirtualTour ? "yes" : "no"}`,
    "",
    "Description:",
    facts.description ?? "(no description provided)",
  ];
  return lines.join("\n");
}
