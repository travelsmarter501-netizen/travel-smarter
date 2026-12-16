"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import Price from "../../Price";
import HomeVideo from "../HomeVideo";
import { IconClose } from "../../icons";
import { useHomeAudience } from "../HomeAudience";
import { PLAN_PRICE_ILS } from "../homeOffer";
import { useLanguage } from "../../../lib/language";
import { LANDING_COPY, startPlanHref, type LandingCity } from "../../../lib/home/landingCopy";

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/** The homepage copy in the visitor's language. */
export function useLanding() {
  const { language } = useLanguage();
  return { copy: LANDING_COPY[language], language };
}

/**
 * The main start button ("Start your plan | 39 ₪"). Visitors see the price; an owner sees "Create a new plan" without a price. Until we know
 * who is looking it keeps its place (invisible), so nothing jumps and an owner never sees purchase wording.
 * `data-home-cta-anchor`: while this button is on screen the floating bar hides (HomeBottomCta).
 */
export function StartButton({ city, tone = "brand", className = "" }: { city?: LandingCity; tone?: "brand" | "light"; className?: string }) {
  const { copy } = useLanding();
  const { audience, resolved } = useHomeAudience();
  const owner = audience === "owner";
  const ready = resolved && audience !== "pending";
  const colors =
    tone === "light" ? "bg-white text-brand-deep hover:bg-sky-surface" : "bg-brand text-white shadow-[0_8px_20px_-8px_rgba(40,85,217,0.7)] hover:bg-brand-strong";
  return (
    <Link
      href={startPlanHref(city)}
      data-home-cta-anchor=""
      aria-hidden={ready ? undefined : true}
      tabIndex={ready ? undefined : -1}
      className={`inline-flex min-h-13 items-center justify-center gap-3.5 rounded-full px-7 py-3.5 text-base font-bold transition-[background-color,transform] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${colors} ${FOCUS} ${ready ? "" : "invisible"} ${className}`}
    >
      <span>{owner ? copy.cta.owner : copy.cta.start}</span>
      {!owner && (
        <>
          <span aria-hidden="true" className={`h-5 w-px ${tone === "light" ? "bg-brand-deep/25" : "bg-white/40"}`} />
          <Price ils={PLAN_PRICE_ILS} className="font-bold" />
        </>
      )}
    </Link>
  );
}

/**
 * "Watch the video · 18 sec": opens the existing product video in a modal (native <dialog>). Nothing loads until it is opened (the player
 * keeps preload="none"); it never plays by itself with sound: the visitor's own tap starts it.
 */
export function VideoButton({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const { copy } = useLanding();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Everything happens INSIDE the visitor's tap (iPhone Safari starts a video with sound only from the tap itself, not from a later
  // effect): the dialog is rendered synchronously, shown, and the video started in the same click handler. Where showModal() is missing
  // or fails, the dialog is opened as a plain overlay instead, so the button never does nothing.
  const openVideo = () => {
    flushSync(() => setOpen(true));
    const dialog = dialogRef.current;
    if (!dialog) return;
    try {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } catch {
      dialog.setAttribute("open", "");
    }
    dialog.querySelector("video")?.play().catch(() => {});
  };

  // Every way out (the close button, Escape, a tap outside) goes through here: unmounting the dialog also stops the video. The native
  // "close" event is not relied on (some browsers deliver it late or not at all).
  const close = () => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.close === "function") dialog.close();
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={openVideo}
        className={`inline-flex min-h-11 items-center gap-2.5 rounded-full px-2 py-1.5 text-sm font-semibold transition-colors ${tone === "light" ? "text-white hover:text-sky-surface" : "text-brand hover:text-brand-strong"} ${FOCUS}`}
      >
        <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-full ${tone === "light" ? "bg-white/15" : "bg-brand-tint"}`}>
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
          </svg>
        </span>
        {copy.cta.video}
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={copy.cta.videoTitle}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current) close();
          }}
          className="fixed inset-0 z-[60] m-auto h-fit w-[min(22rem,calc(100vw-2rem))] overflow-visible bg-transparent p-0 backdrop:bg-brand-deep/80 backdrop:backdrop-blur-sm"
        >
          <div className="relative">
            <button
              type="button"
              onClick={close}
              aria-label={copy.cta.videoClose}
              className={`absolute -top-12 end-0 flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow ${FOCUS}`}
            >
              <IconClose className="h-5 w-5" />
            </button>
            <HomeVideo />
          </div>
        </dialog>
      )}
    </>
  );
}
