/**
 * Structured praise & complaint review tags for Series Reviews and Reader Verdict.
 * Stored cleanly inside the existing `comments.content` text column as an
 * optional `[TAGS:id1,id2]` prefix so no destructive schema migration is needed.
 */

export interface ReviewTagDef {
  id: string;
  label: string;
  kind: "praise" | "complaint";
  keywords: string[];
}

export const PRAISE_TAGS: ReviewTagDef[] = [
  { id: "great-story", label: "Great story", kind: "praise", keywords: ["great story", "good story", "amazing plot", "peak story"] },
  { id: "strong-characters", label: "Strong characters", kind: "praise", keywords: ["strong characters", "great characters", "good cast", "well written mc"] },
  { id: "great-art", label: "Great art", kind: "praise", keywords: ["great art", "amazing art", "peak art", "gorgeous art", "good art"] },
  { id: "good-pacing", label: "Good pacing", kind: "praise", keywords: ["good pacing", "great pacing", "well paced"] },
  { id: "funny", label: "Funny", kind: "praise", keywords: ["funny", "hilarious", "comedy gold", "made me laugh"] },
  { id: "world-building", label: "World-building", kind: "praise", keywords: ["world-building", "worldbuilding", "world building"] },
  { id: "hype-action", label: "Hype action", kind: "praise", keywords: ["hype", "great action", "sick fights", "epic fight"] },
];

export const COMPLAINT_TAGS: ReviewTagDef[] = [
  { id: "rushed-plot", label: "Rushed plot", kind: "complaint", keywords: ["rushed", "too fast"] },
  { id: "flat-characters", label: "Flat characters", kind: "complaint", keywords: ["flat characters", "bland mc", "boring characters"] },
  { id: "slow-start", label: "Slow start", kind: "complaint", keywords: ["slow start", "slow pacing", "dragging", "drags"] },
  { id: "repetitive", label: "Repetitive", kind: "complaint", keywords: ["repetitive", "formulaic", "same thing over"] },
  { id: "weak-ending", label: "Weak ending", kind: "complaint", keywords: ["weak ending", "bad ending", "disappointing ending"] },
];

export const ALL_REVIEW_TAGS: ReviewTagDef[] = [...PRAISE_TAGS, ...COMPLAINT_TAGS];
export const REVIEW_TAG_MAP = new Map<string, ReviewTagDef>(
  ALL_REVIEW_TAGS.map((t) => [t.id, t]),
);

const TAG_PREFIX_RE = /^\[TAGS:([a-z0-9,-]+)\]\s*/i;

export function serializeReviewTags(tagIds: string[], body: string): string {
  const valid = Array.from(new Set(tagIds)).filter((id) => REVIEW_TAG_MAP.has(id));
  const clean = body.trim();
  if (valid.length === 0) return clean;
  return clean ? `[TAGS:${valid.join(",")}]\n${clean}` : `[TAGS:${valid.join(",")}]`;
}

export function parseReviewTags(content: string | null | undefined): {
  tagIds: string[];
  cleanBody: string;
  explicit: boolean;
} {
  const raw = String(content || "");
  const match = raw.match(TAG_PREFIX_RE);
  if (match) {
    const tagIds = Array.from(
      new Set(
        match[1]
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter((id) => REVIEW_TAG_MAP.has(id)),
      ),
    );
    return {
      tagIds,
      cleanBody: raw.slice(match[0].length).trim(),
      explicit: true,
    };
  }

  // Fallback for pre-existing reviews without an explicit prefix: match clear phrases only.
  const lower = raw.toLowerCase();
  const inferred = ALL_REVIEW_TAGS.filter((tag) =>
    tag.keywords.some((kw) => lower.includes(kw)),
  ).map((t) => t.id);

  return {
    tagIds: inferred,
    cleanBody: raw.trim(),
    explicit: false,
  };
}
