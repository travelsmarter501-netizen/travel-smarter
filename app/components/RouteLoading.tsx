/**
 * Instant placeholder shown the moment a visitor taps a link to a page that is rendered per request (the questionnaire, the account).
 * Next.js prefetches it with the link, so the tap changes the screen at once instead of waiting for the server (2026-12-19).
 * It carries no visible text on purpose: the language lives in the browser, and shapes read the same in Arabic, English and Hebrew.
 */
const BLOCK = "rounded-xl bg-slate-200/70 animate-pulse motion-reduce:animate-none";

export function PlannerLoading() {
  return (
    <main className="theme-brand pb-10" aria-busy="true">
      <div role="status" className="mx-auto w-full max-w-3xl px-5 pt-4 sm:px-8 lg:px-10">
        <span className="sr-only">…</span>
        <div className={`${BLOCK} h-4 w-20`} />
        <div className={`${BLOCK} mt-5 h-8 w-56 max-w-full`} />
        <div className={`${BLOCK} mt-3 h-4 w-72 max-w-full`} />
        <div className="mt-6 grid grid-cols-4 gap-2" aria-hidden="true">
          <div className="h-1.5 rounded-full bg-brand/60" />
          <div className="h-1.5 rounded-full bg-slate-200" />
          <div className="h-1.5 rounded-full bg-slate-200" />
          <div className="h-1.5 rounded-full bg-slate-200" />
        </div>
        <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className={`${BLOCK} h-6 w-40`} />
          <div className="mt-5 space-y-3">
            <div className={`${BLOCK} h-14 w-full`} />
            <div className={`${BLOCK} h-14 w-full`} />
            <div className={`${BLOCK} h-14 w-full`} />
          </div>
          <div className="mt-6 h-12 w-full rounded-full bg-brand/25" />
        </div>
      </div>
    </main>
  );
}

export function AccountLoading() {
  return (
    <main className="theme-brand py-10" aria-busy="true">
      <div role="status" className="mx-auto w-full max-w-2xl px-5 sm:px-8">
        <span className="sr-only">…</span>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className={`${BLOCK} h-7 w-28`} />
          <div className="mt-5 flex items-center gap-4">
            <div className="h-14 w-14 shrink-0 rounded-full bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
            <div className="flex-1 space-y-2">
              <div className={`${BLOCK} h-4 w-40`} />
              <div className={`${BLOCK} h-4 w-56 max-w-full`} />
            </div>
          </div>
          <div className={`${BLOCK} mt-8 h-24 w-full`} />
          <div className={`${BLOCK} mt-4 h-24 w-full`} />
        </div>
      </div>
    </main>
  );
}
