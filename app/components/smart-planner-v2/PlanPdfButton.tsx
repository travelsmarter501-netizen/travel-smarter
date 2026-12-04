"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLanguage } from "../../lib/language";
import { embeddedBrowserPlatform } from "../../lib/inAppBrowser";

const copy = {
  ar: {
    label: "تنزيل الخطة PDF",
    busy: "عم نجهّز الملف…",
    save: "احفظ الملف على جهازك",
    hint: "احفظها على جهازك واستعملها بدون إنترنت.",
    iosHint: "بنجهّز الملف، وبعدين بتضغط «احفظ الملف» وبتختار «حفظ في الملفات». بيفتح بعدها من تطبيق «الملفات» بدون إنترنت.",
    readyHint: "الملف جاهز. اضغط «احفظ الملف على جهازك» واختار «حفظ في الملفات».",
    appHint: "هون بيفتح الملف للقراءة بس. لتحفظه على جهازك، افتح هالصفحة بسفاري أو Chrome واضغط الزر من هناك.",
    failed: "ما قدرنا نجهّز الملف. جرّب كمان مرة.",
    login: "انتهت جلستك. سجّل دخولك وجرّب من جديد.",
  },
  en: {
    label: "Download plan (PDF)",
    busy: "Preparing the file…",
    save: "Save the file to your phone",
    hint: "Keep it on your phone and use it offline.",
    iosHint: "We prepare the file, then tap “Save the file” and choose “Save to Files”. It then opens from the Files app without internet.",
    readyHint: "The file is ready. Tap “Save the file to your phone” and choose “Save to Files”.",
    appHint: "Here the file opens for reading only. To keep it on your phone, open this page in Safari or Chrome and tap the button there.",
    failed: "We couldn't prepare the file. Please try again.",
    login: "Your session ended. Sign in and try again.",
  },
  he: {
    label: "הורדת התוכנית (PDF)",
    busy: "מכינים את הקובץ…",
    save: "שמירת הקובץ בטלפון",
    hint: "שמרו אותה בטלפון והשתמשו בה בלי אינטרנט.",
    iosHint: "נכין את הקובץ, ואז הקישו „שמירת הקובץ” ובחרו „שמירה בקבצים”. אחר כך הוא נפתח מאפליקציית „קבצים” בלי אינטרנט.",
    readyHint: "הקובץ מוכן. הקישו „שמירת הקובץ בטלפון” ובחרו „שמירה בקבצים”.",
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

function fileName(response: Response): string {
  return /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "travel-smarter-plan.pdf";
}

/**
 * Downloads the saved plan as a PDF (server: /smart-planner/barcelona-v2/saved/<id>/pdf).
 *
 * - Computer: the file is fetched, then saved under its own name (the button shows it is working and says when it failed).
 * - iPhone / iPad (Safari, Chrome...): two taps. The first prepares the file; the second opens the iPhone share sheet with the file
 *   ("Save to Files"). A save must come straight from a tap and making the file takes 2-6 s, so it cannot be one tap; Safari's own
 *   PDF viewer and download prompt left the owner with no visible way to save (2026-12-04). Without file sharing: the download URL.
 * - Android: the browser downloads the file (`&view=1&save=1`).
 * - In-app browsers (TikTok, Instagram, the Google app): they can only show the file (`&view=1`), with a hint to use Safari / Chrome.
 */
export default function PlanPdfButton({ planId }: { planId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<File | null>(null);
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

  function goToFile(save: boolean) {
    // Straight from the tap; the server answers with the PDF (or a login / "My plans" page).
    // A full URL: this is a file from a route handler, not a page the client router could open.
    window.location.assign(new URL(`${url}&view=1${save ? "&save=1" : ""}`, window.location.href).href);
    // If the browser keeps this page (a download), let the button work again after a while.
    setTimeout(() => {
      running.current = false;
      setBusy(false);
    }, 8_000);
  }

  async function fetchFile(): Promise<{ blob: Blob; name: string } | null> {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      console.warn("[plan-pdf] download failed:", response.status);
      setError(response.status === 401 ? c.login : c.failed);
      return null;
    }
    return { blob: await response.blob(), name: fileName(response) };
  }

  async function shareReady(file: File) {
    try {
      await navigator.share({ files: [file] });
    } catch (shareError) {
      // Closing the share sheet is not an error; anything else falls back to the browser's own download.
      if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      console.warn("[plan-pdf] share failed");
      goToFile(true);
    }
  }

  async function onTap() {
    // iPhone, second tap: the file is ready, open the share sheet straight from this tap.
    if (ready) {
      void shareReady(ready);
      return;
    }
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);

    if (device === "app" || device === "android") {
      goToFile(device === "android");
      return;
    }

    const canShareFiles = device === "ios" && typeof navigator.canShare === "function";
    if (device === "ios" && !canShareFiles) {
      goToFile(true);
      return;
    }

    try {
      const result = await fetchFile();
      if (!result) return;
      if (canShareFiles) {
        const file = new File([result.blob], result.name, { type: "application/pdf" });
        if (navigator.canShare({ files: [file] })) setReady(file);
        else goToFile(true);
        return;
      }
      const objectUrl = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = result.name;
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

  const hint = ready ? c.readyHint : device === "ios" ? c.iosHint : device === "app" ? c.appHint : c.hint;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
      <button
        type="button"
        onClick={onTap}
        disabled={busy}
        aria-busy={busy}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 sm:w-auto ${
          ready ? "border-blue-600 bg-blue-600 text-white hover:bg-blue-700" : "border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50"
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`h-5 w-5${busy ? " animate-pulse" : ""}`}>
          <path d="M12 4v11" />
          <path d="M7 10l5 5 5-5" />
          <path d="M5 20h14" />
        </svg>
        {busy ? c.busy : ready ? c.save : c.label}
      </button>
      <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      <div aria-live="polite">{error && <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>}</div>
    </div>
  );
}
