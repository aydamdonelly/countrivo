// A slow connection must acknowledge the choice without guessing its server-owned result.
// All move POSTs are held, then aborted: this check never writes a run.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const installed = process.env.PLAYWRIGHT_MODULE;
if (!installed) throw new Error("Set PLAYWRIGHT_MODULE to an existing playwright-core/index.mjs.");
const { chromium } = await import(pathToFileURL(installed).href);
const base = process.env.COUNTRIVO_QA_BASE ?? "http://localhost:3292";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("This check is local only.");
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const cases = [
  // The three quick boards stand in the play frame (src/games/<slug>/board.tsx). Stat Guesser offers
  // "Lock in" only once the pin has been moved, so its case moves the pin first.
  { slug: "higher-or-lower", control: ".hl-call", feedback: '.hl-call[aria-pressed="true"]', protected: ".hl-verdict", unchanged: ".hl-value", retryKey: "ArrowUp" },
  { slug: "flag-quiz", control: ".fs-opt", feedback: '.fs-opt[aria-pressed="true"]', protected: ".fs-told", unchanged: ".fs-answer", retryKey: "2" },
  { slug: "stat-guesser", control: ".sg-cta", feedback: '.sg-cta[aria-busy="true"]', protected: ".sg-truth", unchanged: ".sg-live", retryKey: "Enter", first: async page => { await page.getByRole("slider").focus(); await page.keyboard.press("ArrowRight"); } },
  // Blind Pick: a tap on a ranking only chooses; the move is the one button in the dock.
  { slug: "blind-pick", prepare: '.bp-tiles > li[data-state="open"] button', control: ".play-dock .btn", feedback: '.bp-tiles > li[aria-busy="true"]', protected: '.bp-tiles > li[data-state="placed"]', unchanged: ".bp-sum", retryKey: "Enter" },
].filter(scenario => !process.env.INTERACTION_ONLY || scenario.slug === process.env.INTERACTION_ONLY);
// Flag Quiz practice is the twenty-second sprint (check-flag-sprint-ui); the ten-flag quiz with
// its Next step lives on as the Europe flags practice, so that is where these cases run.
try {
  for (const scenario of cases) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    let moveRequests = 0;
    await page.route("**/*", async route => {
      const request = route.request();
      if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
      moveRequests++;
      await new Promise(resolve => setTimeout(resolve, 1200));
      await route.abort("failed");
    });
    await page.goto(`${base}/games/${scenario.slug}/play?mode=practice${scenario.slug === "flag-quiz" ? "&region=europe" : ""}`, { waitUntil: "networkidle" });
    if (scenario.first) await scenario.first(page);
    if (scenario.prepare) await page.locator(scenario.prepare).first().click();
    const control = page.locator(scenario.control).first();
    const idlePresentation = await control.evaluate(element => ({ background: getComputedStyle(element).backgroundColor, label: element.textContent }));
    const before = await page.locator(scenario.unchanged).allTextContents();
    await page.evaluate(({ controlSelector, feedbackSelector }) => {
      const target = document.querySelector(controlSelector);
      target.addEventListener("click", () => {
        const start = performance.now();
        const measure = () => {
          if (document.querySelector(feedbackSelector)) document.documentElement.dataset.feedbackMs = String(performance.now() - start);
          else if (performance.now() - start < 500) requestAnimationFrame(measure);
        };
        requestAnimationFrame(measure);
      }, { once: true });
    }, { controlSelector: scenario.control, feedbackSelector: scenario.feedback });
    await control.click();
    await page.locator(scenario.feedback).waitFor();
    await page.waitForFunction(() => document.documentElement.dataset.feedbackMs);
    const feedbackMs = Number(await page.locator("html").getAttribute("data-feedback-ms"));
    assert.ok(feedbackMs < 150, `${scenario.slug}: feedback took ${feedbackMs.toFixed(1)} ms`);
    assert.equal(await control.isDisabled(), true, `${scenario.slug}: duplicate click was enabled`);
    // A pressed control fades to its waiting colour (60 to 200 ms). Reading it at one fixed instant measured the speed of
    // this Mac, not the page: wait for the fade to end, at most 700 ms and well inside the 1,200 ms the move is held.
    const read = () => control.evaluate(element => ({ background: getComputedStyle(element).backgroundColor, foreground: getComputedStyle(element).color, label: element.textContent }));
    let pendingPresentation = await read();
    for (const until = Date.now() + 700; Date.now() < until && pendingPresentation.background === idlePresentation.background && pendingPresentation.label === idlePresentation.label;) { await page.waitForTimeout(40); pendingPresentation = await read(); }
    assert.equal(moveRequests, 1, `${scenario.slug}: the move is still held while its acknowledgement is read`);
    assert.equal(await page.locator(scenario.protected).count(), 0, `${scenario.slug}: the answer is hidden while the acknowledgement is read`);
    assert.ok(pendingPresentation.background !== idlePresentation.background || pendingPresentation.label !== idlePresentation.label, `${scenario.slug}: acknowledgement changed no visible presentation (${JSON.stringify(idlePresentation)} then ${JSON.stringify(pendingPresentation)})`);
    assert.notEqual(pendingPresentation.foreground, pendingPresentation.background, `${scenario.slug}: selected text disappeared into its background`);
    assert.equal(await page.locator(scenario.protected).count(), 0, `${scenario.slug}: answer appeared before server confirmation`);
    assert.deepEqual(await page.locator(scenario.unchanged).allTextContents(), before, `${scenario.slug}: result changed while request was pending`);
    await page.keyboard.press(scenario.retryKey);
    await page.waitForTimeout(80);
    assert.equal(moveRequests, 1, `${scenario.slug}: second choice sent during an in-flight move`);
    await page.getByRole("alert").waitFor();
    await page.waitForFunction(selector => !document.querySelector(selector).disabled, scenario.control);
    assert.equal(await page.locator(scenario.feedback).count(), 0, `${scenario.slug}: failed move retained a selected state`);
    console.log(`${scenario.slug}: visible feedback ${feedbackMs.toFixed(1)} ms; no answer leak, duplicate move or stuck retry`);
    await context.close();
  }
  console.log(`check-interaction-feedback: ${cases.length * 10} checks passed (ten for each of ${cases.length} games); all move POSTs aborted, no runs written`);
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
}
process.exit(0);
