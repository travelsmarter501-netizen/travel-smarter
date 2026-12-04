"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLanguage } from "../../lib/language";
import { embeddedBrowserPlatform } from "../../lib/inAppBrowser";

const copy = {
  ar: {
    label: "تنزيل الخطة PDF",
    busy: "عم نجهّز الملف…",
    hint: "احفظها على جهازك واستعملها بدون إنترنت.",
    iosHint: "بعد ثواني بيسألك المتصفح إذا بدك تنزّل الملف: اختار «تنزيل». بتلاقيه بتطبيق «الملفات» ← «التنزيلات»، وبيفتح بدون إنترنت.",
    appHint: "هون بيفتح الملف للقراءة بس. لتحفظه على جهازك، افتح هالصفحة بسفاري أو Chrome واضغط الزر من هناك.",
    failed: "ما قدرنا نجهّز الملف. جرّب كمان مرة.",
    login: "انتهت جلستك. سجّل دخولك وجرّب من جديد.",
  },
  en: {
    label: "Download plan (PDF)",
    busy: "Preparing the file…",
    hint: "Keep it on your phone and use it offline.",
    iosHint: "In a few seconds your browser asks whether to download the file: choose “Download”. It is then in the Files app › Downloads and opens offline.",
    appHint: "Here the file opens for reading only. To keep it on your phone, open this page in Safari or Chrome and tap the button there.",
    failed: "We couldn't prepare the file. Please try again.",
    login: "Your session ended. Sign in and try again.",
  },
  he: {
    label: "הורדת התוכנית (PDF)",
    busy: "מכינים את הקובץ…",
    hint: "שמרו אותה בטלפון והשתמשו בה בלי אינטרנט.",
    iosHint: "בעוד כמה שניות הדפדפן ישאל אם להוריד את הקובץ: בחרו „הורדה”. הוא יופיע באפליקציית „קבצים” › „הורדות” וייפתח בלי אינטרנט.",
    appHint: "כאן הקובץ נפתח לקריאה בלבד. כדי לשמור אותו בטלפון, פתחו את הדף ב-Safari או ב-Chrome והקישו על הכפתור שם.",
    failed: "לא הצלחנו להכין את הקובץ. נסו שוב.",
    login: "החיבור הסתיים. התחברו ונסו שוב.",
  },
} as const;

type Device = "ios" | "android" | "app" | "desktop";

function detectDevice(): Device {
  const ua = navigator.userAgent;
  // In-app browsers (TikTok, Instagram, Facebook... and the Google app, "GSA/") cannot download files: they only show them.
  if (embeddedBrowserPlatform(ua) || ua.includes(" GSA/")) return "app";
  // iPadOS reports a Mac user agent; a touch screen tells it apart.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

const noSubscription = () => () => {};

/**
 * Downloads the saved plan as a PDF (server: /smart-planner/barcelona-v2/saved/<id>/pdf).
 *
 * Computer: the file is fetched first and then saved under its own name, so the button shows that it is working (making the file takes
 * a few seconds) and says clearly when it failed. Phone: iPhone browsers (and in-app browsers) drop a save that does not come straight
 * from the tap, and making the file takes longer than the tap stays valid -- so on a phone the button goes to the file itself
 * (`&view=1`): Safari and in-app browsers open it in their PDF viewer, where it can be saved, and Android Chrome downloads it.
 */
export default function PlanPdfButton({ planId }: { planId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The device never changes while the page is open; the server render (and the first client render) assume a computer.
  const device = useSyncExternalStore<Device>(noSubscription, detectDevice, () => "desktop");
  const running = useRef(false);

  useEffect(() => {
    // Coming back from the PDF (Back button, page restored from the back/forward cache): the button must not stay "preparing".
    const reset = () => {
      running.current = false;
      setBusy(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const url = `/smart-planner/barcelona-v2/saved/${encodeURIComponent(planId)}/pdf?lang=${language}`;

  async function download() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);

    if (device !== "desktop") {
      // Straight from the tap; the server answers with the PDF (or a login / "My plans" page).
      // A full URL: this is a file from a route handler, not a page the client router could open.
      window.location.assign(new URL(`${url}&view=1${device === "app" ? "" : "&save=1"}`, window.location.href).href);
      // If the browser keeps this page (download on Android), let the button work again after a while.
      setTimeout(() => {
        running.current = false;
        setBusy(false);
      }, 8_000);
      return;
    }

    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        console.warn("[plan-pdf] download failed:", response.status);
        setError(response.status === 401 ? c.login : c.failed);
        return;
      }
      const blob = await response.blob();
      const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "travel-smarter-plan.pdf";
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      console.warn("[plan-pdf] download request failed");
      setError(c.failed);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
      <button
        type="button"
        onClick={download}
        disabled={busy}
        aria-busy={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:opacity-60 sm:w-auto"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`h-5 w-5${busy ? " animate-pulse" : ""}`}>
          <path d="M12 4v11" />
          <path d="M7 10l5 5 5-5" />
          <path d="M5 20h14" />
        </svg>
        {busy ? c.busy : c.label}
      </button>
      <p className="mt-1.5 text-xs text-slate-500">{device === "ios" ? c.iosHint : device === "app" ? c.appHint : c.hint}</p>
      <div aria-live="polite">{error && <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>}</div>
    </div>
  );
}
