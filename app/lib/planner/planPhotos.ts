import "server-only";
import { PRAGUE_PHOTOS, type PlacePhoto } from "./prague/praguePhotos";
import { BUDAPEST_PHOTOS } from "./budapest/budapestPhotos";
import type { V2Plan } from "./barcelonaV2Resolve";
import { barcelonaGuide } from "../barcelona-guide";
import type { Experience } from "../guideTypes";

/**
 * Display only: a saved plan keeps the place data of the day it was made, so a Prague plan saved before the photos existed has
 * an empty or missing `image`. When such a plan is shown, every place object (stop / meal / suggestion card summaries and the
 * details-sheet data) without an image and with a documented photo gets that photo and its credit. Nothing else changes
 * and nothing is written back: the stored plan stays as it was saved.
 */
const PHOTOS_BY_CITY: Record<string, Record<string, PlacePhoto>> = { prague: PRAGUE_PHOTOS, budapest: BUDAPEST_PHOTOS };

function fill(value: unknown, photos: Record<string, PlacePhoto>): unknown {
  if (Array.isArray(value)) return value.map((item) => fill(item, photos));
  if (!value || typeof value !== "object") return value;
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(obj)) out[key] = fill(child, photos);
  const photo = typeof obj.id === "string" ? photos[obj.id] : undefined;
  if (photo && !obj.image) Object.assign(out, photo);
  return out;
}

/**
 * 2026-12-07 (owner): Barcelona experiences without a photo of their own show their illustrative photo in plans too, labelled
 * (`imageIllustrative`, see IllustrativeBadge). New plans get it from summarizeResolvedPlace; a plan saved before keeps its
 * summaries, so here (display only, nothing written back) a card summary (has `categoryLabel`) of such an experience without an
 * image gets the photo and the flag, and its details record (has `categoryId`) gets `illustrativeImage` if it lacks it. The details
 * record never gets `image`: the details card shows the illustrative photo with its full caption.
 */
const ILLUSTRATIVE_BY_ID: Record<string, NonNullable<Experience["illustrativeImage"]>> = Object.fromEntries(
  barcelonaGuide.experiences.flatMap((e) => (!e.image && e.illustrativeImage ? [[e.id, e.illustrativeImage]] : []))
);

function fillIllustrative(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(fillIllustrative);
  if (!value || typeof value !== "object") return value;
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(obj)) out[key] = fillIllustrative(child);
  const illustrative = typeof obj.id === "string" ? ILLUSTRATIVE_BY_ID[obj.id] : undefined;
  if (illustrative && !obj.image) {
    if ("categoryLabel" in obj) Object.assign(out, { image: illustrative.src, imageIllustrative: true });
    else if ("categoryId" in obj && !obj.illustrativeImage) out.illustrativeImage = illustrative;
  }
  return out;
}

export function withCurrentPlacePhotos(plan: V2Plan): V2Plan {
  if (plan.destination === "barcelona") return fillIllustrative(plan) as V2Plan;
  const photos = PHOTOS_BY_CITY[plan.destination];
  return photos ? (fill(plan, photos) as V2Plan) : plan;
}
