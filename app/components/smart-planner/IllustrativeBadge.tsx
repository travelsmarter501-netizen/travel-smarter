import { PLAN_TEXT, type PlanLanguage } from "../../lib/i18n/planText";

/**
 * A short label over a plan card's photo when the photo is illustrative (2026-12-07): another operator's photo of the same kind of
 * activity, used for an experience without a photo of its own (`ResolvedPlaceSummary.imageIllustrative`). The full sentence is the
 * tooltip and is read out by screen readers. Place it inside the photo's `relative` box.
 */
export default function IllustrativeBadge({ lang = "ar" }: { lang?: PlanLanguage }) {
  const ui = PLAN_TEXT[lang];
  return (
    <span
      title={ui.illustrativeTitle}
      className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-900/70 px-0.5 py-px text-center text-[9px] font-semibold leading-tight text-white"
    >
      <span aria-hidden="true">{ui.illustrativeBadge}</span>
      <span className="sr-only">{ui.illustrativeTitle}</span>
    </span>
  );
}
