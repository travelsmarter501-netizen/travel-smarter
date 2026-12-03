"use client";

import BottomSheet from "./BottomSheet";
import AttractionCard from "./AttractionCard";
import FoodPlaceCard from "./FoodPlaceCard";
import ExperienceCard from "./ExperienceCard";
import NightlifeVenueCard from "./NightlifeVenueCard";
import BeachDetailCard from "./BeachDetailCard";
import ShoppingAreaCard from "./ShoppingAreaCard";
import { useFavorites } from "../../lib/useFavorites";
import type { ResolvedPlace } from "../../lib/readyPlan";
import type { Weekday } from "../../lib/hours";
import { PLACE_CARD_TEXT, type PlanLanguage } from "../../lib/i18n/planText";
import { TimesText } from "../smart-planner/planDisplay";

/**
 * Opens the SAME place-card component already used throughout the Barcelona Guide
 * (image, description, address, copy button, hours, rating, price, official site,
 * maps links, favorite button) — the Ready Plan never renders its own copy of this
 * information, it only decides *when* to show the existing card.
 *
 * Planned-Date Hours Context Fix -- `plannedWeekday` (optional) is the real calendar weekday of
 * the itinerary day this place is scheduled on (SmartPlannerV2Day.tsx passes its own `day.weekday`,
 * already resolved server-side from the trip's real arrival date -- see barcelonaV2Resolve.ts).
 * Forwarded to whichever card renders below so its own OpeningHours block shows that day's hours
 * instead of "right now", never a misleading live status for a date that may not be today.
 * Omitted by every other caller (Guide browsing, V1's planner with no date concept, a flexible/
 * dateless V2 plan, or an old saved plan predating the `weekday` field): every card below falls
 * back to its existing real-time behavior, unchanged.
 */
export default function PlaceDetailsSheet({
  guideSlug,
  resolved,
  open,
  onClose,
  plannedWeekday,
  plannedDate,
  lang = "ar",
  notes,
}: {
  guideSlug: string;
  resolved: ResolvedPlace | undefined;
  open: boolean;
  onClose: () => void;
  plannedWeekday?: Weekday;
  /** The trip day's date (plan view only): on a date whose hours are not confirmed, the hours say so, never "closed". */
  plannedDate?: string;
  /** Display language (plan view). Omitted by the guide = Arabic. */
  lang?: PlanLanguage;
  /** The plan's notes for this place on that day (hours, closures, timing), shown first. The day view no longer prints them on the card (2026-11-22). */
  notes?: readonly string[];
}) {
  const { isFavorite, toggleFavorite } = useFavorites(guideSlug);

  return (
    <BottomSheet open={open && !!resolved} onClose={onClose} title={resolved?.place.name} closeLabel={PLACE_CARD_TEXT[lang].close}>
      {notes && notes.length > 0 && (
        <div className="mb-3 flex flex-col gap-1.5">
          {notes.map((note, index) => (
            <p key={index} dir="auto" className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-800">
              <TimesText text={note} />
            </p>
          ))}
        </div>
      )}
      {resolved?.type === "attraction" && (
        <AttractionCard
          attraction={resolved.place}
          areaName={resolved.areaName}
          isFavorite={isFavorite("attraction", resolved.place.id)}
          onToggleFavorite={() => toggleFavorite("attraction", resolved.place.id)}
          plannedWeekday={plannedWeekday}
          plannedDate={plannedDate}
          lang={lang}
        />
      )}
      {resolved?.type === "food" && (
        <FoodPlaceCard
          place={resolved.place}
          isFavorite={isFavorite("food", resolved.place.id)}
          onToggleFavorite={() => toggleFavorite("food", resolved.place.id)}
          plannedWeekday={plannedWeekday}
          plannedDate={plannedDate}
          lang={lang}
        />
      )}
      {resolved?.type === "experience" && (
        <ExperienceCard
          experience={resolved.place}
          isFavorite={isFavorite("experience", resolved.place.id)}
          onToggleFavorite={() => toggleFavorite("experience", resolved.place.id)}
          plannedWeekday={plannedWeekday}
          plannedDate={plannedDate}
          lang={lang}
        />
      )}
      {resolved?.type === "nightlife" && (
        <NightlifeVenueCard
          venue={resolved.place}
          isFavorite={isFavorite("nightlife", resolved.place.id)}
          onToggleFavorite={() => toggleFavorite("nightlife", resolved.place.id)}
          plannedWeekday={plannedWeekday}
          plannedDate={plannedDate}
          lang={lang}
        />
      )}
      {resolved?.type === "beach" && (
        <BeachDetailCard
          beach={resolved.place}
          isFavorite={isFavorite("beach", resolved.place.id)}
          onToggleFavorite={() => toggleFavorite("beach", resolved.place.id)}
          lang={lang}
        />
      )}
      {resolved?.type === "shopping" && (
        <ShoppingAreaCard
          area={resolved.place}
          isFavorite={isFavorite("shopping", resolved.place.id)}
          onToggleFavorite={() => toggleFavorite("shopping", resolved.place.id)}
          plannedWeekday={plannedWeekday}
          plannedDate={plannedDate}
          lang={lang}
        />
      )}
    </BottomSheet>
  );
}
