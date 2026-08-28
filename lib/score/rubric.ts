import type { DimensionKey, ListingFacts, Vertical } from "@/types";

export const WEIGHTS: Record<DimensionKey, number> = {
  media: 0.35,
  copy: 0.3,
  data: 0.2,
  vertical: 0.15,
};

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  media: "Media completeness",
  copy: "Copy quality",
  data: "Data completeness",
  vertical: "Vertical fit",
};

/** Photo count at which media coverage stops earning points. Below ~10 a listing reads as thin. */
export const PHOTO_TARGET = 25;
export const PHOTO_FLOOR = 10;

/** Above this price a Canadian listing is marketed as luxury and graded on the luxury rubric. */
export const LUXURY_PRICE_CAD = 2_000_000;

const COMMERCIAL_TYPES =
  /commercial|office|retail|industrial|warehouse|multi.?family|business|land|agricultur/i;

export function detectVertical(facts: ListingFacts): Vertical {
  if (facts.propertyType && COMMERCIAL_TYPES.test(facts.propertyType)) return "commercial";
  if (facts.price !== null && facts.price >= LUXURY_PRICE_CAD) return "luxury";
  return "residential";
}

/**
 * Which structured fields a buyer expects, per vertical. Missing entries are what the data
 * dimension penalises and what the fix list tells the agent to go fill in.
 */
export const REQUIRED_FIELDS: Record<Vertical, (keyof ListingFacts)[]> = {
  residential: ["bedrooms", "bathrooms", "livingAreaSqft", "lotSize", "parking", "yearBuilt"],
  luxury: ["bedrooms", "bathrooms", "livingAreaSqft", "lotSize", "parking", "yearBuilt", "stories"],
  commercial: ["livingAreaSqft", "lotSize", "parking", "yearBuilt"],
};

export const FIELD_LABELS: Partial<Record<keyof ListingFacts, string>> = {
  bedrooms: "bedroom count",
  bathrooms: "bathroom count",
  livingAreaSqft: "square footage",
  lotSize: "lot size",
  parking: "parking",
  yearBuilt: "year built",
  stories: "storeys",
};

/**
 * Why a blank field actually costs the seller. The recurring consequence is search exclusion:
 * a buyer filtering on a range never sees a listing whose value is null, so the listing loses
 * that audience silently — no impression, no bounce, nothing that shows up in the analytics.
 */
export const FIELD_WHY: Partial<Record<keyof ListingFacts, string>> = {
  bedrooms:
    "Bedroom count is the first filter almost every buyer sets. A blank value means this listing " +
    "is excluded from those filtered searches entirely — it is not ranked lower, it is absent.",
  bathrooms:
    "Bathroom count is a primary search filter and one of the few fields buyers treat as a hard " +
    "minimum. Leaving it unset hides the listing from buyers it would otherwise match.",
  livingAreaSqft:
    "Square footage is how buyers compare two listings at the same price. Without it this one " +
    "cannot be compared, and in practice it gets skipped rather than investigated.",
  lotSize:
    "Lot size is what separates otherwise-similar homes on the same street, and it is the field " +
    "buyers planning an addition or looking for yard space filter on directly.",
  parking:
    "Parking is a hard requirement for a large share of urban buyers and a common search filter. " +
    "Unstated usually gets read as none.",
  yearBuilt:
    "Year built sets buyer expectations on condition, wiring, and roof age, and it is the field " +
    "lenders and insurers ask about first. A blank invites the assumption that it is old.",
  stories:
    "Storey count is a standard comparison field and a common filter, particularly for buyers " +
    "who need single-level living.",
};

/** What each vertical's copy is graded for — fed to the model, not used deterministically. */
export const VERTICAL_COPY_GUIDANCE: Record<Vertical, string> = {
  residential:
    "Concrete, verifiable detail about the home itself: layout, renovations, materials, " +
    "outdoor space, and genuinely useful proximity facts. Avoid generic praise.",
  luxury:
    "Architectural specificity (period, architect, materials, provenance), craftsmanship, " +
    "and restrained lifestyle framing. Superlatives without evidence read as cheap at this price.",
  commercial:
    "Investment fundamentals: usable square footage, zoning, cap rate, NOI, lease structure, " +
    "parking ratio, loading, and traffic or demographic counts. Lifestyle language is noise here.",
};
