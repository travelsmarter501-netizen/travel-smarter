import "server-only";
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

/**
 * HTML -> PDF with a headless Chromium. On Vercel (Linux) the Chromium build comes from @sparticuz/chromium (decompressed into /tmp on a
 * cold start); on a developer's Windows / macOS machine the locally installed Chrome or Edge is used, or the one named by
 * PDF_CHROME_PATH. The document is set directly (setContent): no page of the site is fetched, no cookie or session is handed to the
 * browser, and every network request the document might make is refused, so the PDF is built only from what the caller passed in.
 */

const LOCAL_BROWSERS = [
  process.env.PDF_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((p): p is string => !!p);

async function launch() {
  if (process.platform === "linux") {
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({
      args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
      executablePath: await chromium.executablePath(),
      headless: "shell",
    });
  }
  const local = LOCAL_BROWSERS.find((p) => existsSync(p));
  if (!local) throw new Error("pdf: no local Chrome/Edge found (set PDF_CHROME_PATH)");
  return puppeteer.launch({ executablePath: local, headless: true });
}

export async function htmlToPdf(html: string): Promise<Uint8Array> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      // The document is self-contained (fonts are inlined); anything else it might ask for is refused.
      if (request.url().startsWith("data:")) void request.continue();
      else void request.abort();
    });
    await page.setContent(html, { waitUntil: "load", timeout: 20_000 });
    await page.evaluateHandle("document.fonts.ready").catch(() => undefined);
    return await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}
