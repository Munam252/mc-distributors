// Server-side PDF rendering via Puppeteer.
// Strategy: spin up headless Chrome, attach the caller's session cookie so the
// page renders as a logged-in user, navigate to the printable route, then print
// to PDF using the same @media print CSS the user sees in the browser.
//
// We launch a fresh browser per call — simpler, and these PDFs are emailed
// occasionally (not in a hot path). If we ever need throughput, pool browsers.

import puppeteer, { type PaperFormat } from "puppeteer";
import { SESSION_COOKIE } from "@/lib/auth-shared";

export type RenderPdfOptions = {
  /** Session JWT from the caller's cookies — lets Puppeteer hit auth-gated routes. */
  sessionCookie: string;
  /** Path on the app (e.g. "/sales/reports/ssr?manufacturerId=..."). */
  path: string;
  landscape?: boolean;
  format?: PaperFormat;
  /** Margins in CSS units. Defaults match our @page rules. */
  margin?: { top: string; right: string; bottom: string; left: string };
};

function baseUrl(): string {
  return process.env.APP_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
}

export async function renderPagePdf(opts: RenderPdfOptions): Promise<Buffer> {
  const url = new URL(opts.path, baseUrl() + "/").toString();
  const u = new URL(url);

  const browser = await puppeteer.launch({
    headless: true,
    // Container/VPS-friendly flags. Harmless on dev too.
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    // Attach the session cookie so the printable route renders as the logged-in user.
    await page.setCookie({
      name: SESSION_COOKIE,
      value: opts.sessionCookie,
      domain: u.hostname,
      path: "/",
      httpOnly: true,
      secure: u.protocol === "https:",
    });

    await page.goto(url, { waitUntil: "networkidle0", timeout: 30_000 });

    // Force the print stylesheet so @media print rules apply.
    await page.emulateMediaType("print");

    const pdf = await page.pdf({
      format: opts.format ?? "A4",
      landscape: opts.landscape ?? false,
      printBackground: true,
      margin: opts.margin ?? { top: "8mm", right: "8mm", bottom: "8mm", left: "8mm" },
    });

    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
