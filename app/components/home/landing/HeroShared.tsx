"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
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
 * "Watch the video · 18 sec": opens the product video in an overlay. Nothing loads until it is opened (the player keeps preload="none"); it
 * never plays by itself with sound: the visitor's own tap starts it.
 *
 * A plain fixed overlay (portal to <body>), not a native <dialog>: iPhone Safari did not paint the video inside a top-layer <dialog> with a
 * blurred backdrop (owner's iPhone, 2026-12-16: grey box at 00:00, then white). Everything happens inside the tap (iPhone Safari starts a
 * video with sound only from the tap itself): the overlay is rendered synchronously and the video started in the same click handler.
 */
export function VideoButton({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const { copy } = useLanding();
  const [open, setOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const openVideo = () => {
    flushSync(() => setOpen(true));
    overlayRef.current?.querySelector("video")?.play().catch(() => {});
    closeRef.current?.focus({ preventScroll: true });
  };

  // Unmounting the overlay also stops the video. Focus goes back to the button that opened it.
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  // While open: Escape closes, and the page behind does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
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

      {open &&
        createPortal(
          <div
            ref={overlayRef}
            role="dialog"
            aria-modal="true"
            aria-label={copy.cta.videoTitle}
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-brand-deep/85 p-4"
          >
            <div className="relative w-[min(22rem,calc(100vw-2rem))] pt-12">
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label={copy.cta.videoClose}
                className={`absolute top-0 end-0 flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow ${FOCUS}`}
              >
                <IconClose className="h-5 w-5" />
              </button>
              <HomeVideo />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
