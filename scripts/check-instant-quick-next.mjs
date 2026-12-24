// Local UI regression with synthetic server responses. No move reaches the database.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const installed = process.env.PLAYWRIGHT_MODULE;
if (!installed) throw new Error("Set PLAYWRIGHT_MODULE to an existing playwright-core/index.mjs.");
const { chromium } = await import(pathToFileURL(installed).href);
const base = process.env.COUNTRIVO_QA_BASE ?? "http://localhost:3292";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("This check is local only.");
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
// The three boards stand in the play frame: the selectors are those of src/games/<slug>/board.tsx.
const cases = [
  { slug: "higher-or-lower", answer: ".hl-call", next: "Next", stage: '.hl-card[data-side="asked"] .hl-name', marker: "Spain", protected: ".hl-verdict", controls: ".hl-call" },
  { slug: "flag-quiz", answer: ".fs-opt", next: "Next", stage: ".fs-box img", marker: "/clay-flags/quiz/c588dbd85c7d9ff0694b689cf43bbfc4a22d8a92.webp", attribute: "src", protected: ".fs-told", controls: ".fs-opt" },
  { slug: "stat-guesser", answer: ".sg-cta", next: "Next", stage: ".sg-question", marker: "How many people live in\u00a0Spain?", protected: ".sg-truth", controls: ".sg-cta" },
];
const seen = (name, iso2) => ({ name, iso2, iso3: iso2.toUpperCase() });

function fixture(slug, phase, round = 0) {
  const common = { kind: slug, mode: "practice", phase, round, total: slug === "stat-guesser" ? 5 : 10 };
  const reveal = phase === "reveal";
  if (slug === "higher-or-lower") return { ...common, stat: "population", year: 2023, source: "World Bank", left: { ...(round ? seen("France", "fr") : seen("Germany", "de")), value: 68000000 }, right: { ...(round ? seen("Spain", "es") : seen("France", "fr")), value: reveal ? 48000000 : null }, chosen: reveal ? "lower" : null, correct: reveal ? true : null, doubled: false, points: reveal ? 1 : 0, streak: reveal ? 1 : 0, calls: [] };
  if (slug === "flag-quiz") return { ...common, flagSrc: round ? "/quiz-flags/c588dbd85c7d9ff0694b689cf43bbfc4a22d8a92.svg" : "/flags/fr.svg", options: ["France", "Germany", "Spain", "Portugal"], picked: reveal ? 0 : null, correctIndex: reveal ? 0 : null, fact: null, source: null, doubled: false, points: reveal ? 1 : 0, max: 13, rows: [] };
  return { ...common, country: round ? seen("Spain", "es") : seen("France", "fr"), stat: "population", year: 2023, ruler: { min: 100000, max: 1000000000, steps: [100000, 1000000, 10000000, 100000000, 1000000000], coarse: [0, 1, 2, 3, 4], kind: "magnitude" }, refs: [{ ...seen("Portugal", "pt"), value: 10000000 }, { ...seen("India", "in"), value: 1000000000 }], actualValue: reveal ? 68000000 : null, guessValue: reveal ? 10000000 : null, points: reveal ? 50 : null, context: [], doubled: false, sum: reveal ? 50 : 0, max: 600, rows: [] };
}

function respond(route, view, revision, success = true) {
  const result = { success, view, revision, sessionToken: `fixture-${revision}`, ...(success ? {} : { error: "Move was not saved." }) };
  return route.fulfill({ status: 200, contentType: "text/x-component", body: `0:{"a":"$@1","f":""}\n1:${JSON.stringify(result)}\n` });
}

/** Stat Guesser offers "Lock in" only after the pin has been moved once. */
async function touch(page, slug) {
  if (slug !== "stat-guesser") return;
  await page.waitForFunction(() => { const node = document.querySelector(".sg-knob"); return node && Object.keys(node).some(key => key.startsWith("__reactProps")); });
  await page.getByRole("slider").focus();
  await page.keyboard.press("ArrowRight");
}

/**
 * The frame tells a reveal first and takes a press as "go on" only 350 ms after the telling has ended
 * (src/features/play/use-telling.ts); a player who presses Next has seen the verdict, and so does this check.
 */
async function told(page) {
  await page.waitForTimeout(150); // the telling starts with the frame after the reveal
  await page.waitForFunction(() => document.querySelector(".play")?.getAttribute("data-telling") !== "run");
  await page.waitForTimeout(400);
}

let checks = 0;
const latencies = [];
// Flag Quiz practice is the twenty-second sprint (check-flag-sprint-ui); the ten-flag quiz with
// its Next step lives on as the Europe flags practice, so that is where these cases run.
try {
  for (const scenario of cases) {
    for (const outcome of ["success", "failure", "stale", "network"]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const reveal = fixture(scenario.slug, "reveal");
      const next = fixture(scenario.slug, "playing", 1);
      reveal.nextView = next;
      let requests = 0;
      await page.route("**/*", async route => {
        const request = route.request();
        if (request.method() !== "POST") return route.continue();
        if (!request.headers()["next-action"]) return route.fulfill({ status: 204 });
        requests++;
        if (requests === 1) return respond(route, reveal, 1);
        await new Promise(resolve => setTimeout(resolve, 1200));
        if (outcome === "network") return route.abort("failed");
        return outcome === "success" ? respond(route, next, 2) : respond(route, reveal, 1, outcome === "stale");
      });
      await page.goto(`${base}/games/${scenario.slug}/play?mode=practice${scenario.slug === "flag-quiz" ? "&region=europe" : ""}`, { waitUntil: "networkidle" });
      await touch(page, scenario.slug);
      await page.locator(scenario.answer).first().click();
      const button = page.getByRole("button", { name: scenario.next, exact: true });
      try { await button.waitFor({ timeout: 5000 }); }
      catch (error) { console.error({ requests, errors, body: await page.locator("body").innerText() }); throw error; }
      if (scenario.slug === "flag-quiz") {
        await page.waitForFunction(src => performance.getEntriesByType("resource").some(entry => entry.name.endsWith(src)), scenario.marker);
      }
      await told(page);
      const score = await page.locator(".play-bar").textContent();
      await button.evaluate(element => element.addEventListener("click", () => { document.documentElement.dataset.nextClickedAt = String(performance.now()); }, { once: true }));
      await button.click();
      await page.waitForFunction(({ selector, text, attribute }) => {
        const stage = document.querySelector(selector);
        if ((attribute ? stage?.getAttribute(attribute) : stage?.textContent) === text) {
          document.documentElement.dataset.nextLatency = String(performance.now() - Number(document.documentElement.dataset.nextClickedAt));
          return true;
        }
        return false;
      }, { selector: scenario.stage, text: scenario.marker, attribute: scenario.attribute });
      const latency = Number(await page.locator("html").getAttribute("data-next-latency"));
      assert.ok(latency < 150, `${scenario.slug}/${outcome}: next stage took ${latency.toFixed(1)} ms`); checks++;
      latencies.push(latency);
      assert.equal(await page.locator(scenario.protected).count(), 0, "No unanswered result may appear in a preview"); checks++;
      if (scenario.slug === "flag-quiz") {
        assert.ok(await page.locator(".fs-box img").evaluate(image => image.complete && image.naturalWidth > 0), "The next opaque flag is already loaded when its preview opens"); checks++;
      }
      assert.equal(await page.locator(".play-bar").textContent(), score, "No score or mark advances before acknowledgement"); checks++;
      if (scenario.slug === "stat-guesser") {
        // The ruler of the next country rests until it is moved; moving it is local and offers "Lock in", which waits.
        assert.equal(await page.locator(scenario.controls).count(), 0, "A resting ruler offers nothing to lock"); checks++;
        const slider = page.getByRole("slider");
        assert.equal(await slider.getAttribute("aria-disabled"), "false", "The neutral ruler remains editable"); checks++;
        const pin = await slider.getAttribute("aria-valuenow");
        await slider.focus();
        await page.keyboard.press("End");
        assert.notEqual(await slider.getAttribute("aria-valuenow"), pin, "Local ruler edit responds during persistence"); checks++;
      }
      assert.equal(await page.locator(scenario.controls).first().isDisabled(), true, "The next answer cannot race the pending Next commit"); checks++;
      await page.keyboard.press(scenario.slug === "flag-quiz" ? "2" : scenario.slug === "higher-or-lower" ? "ArrowUp" : "Enter");
      await page.waitForTimeout(60);
      assert.equal(requests, 2, "Rapid keys cannot submit a second action while Next saves"); checks++;
      if (outcome === "success") {
        await page.waitForFunction(selector => document.querySelector(selector)?.disabled === false, scenario.controls);
        assert.equal(scenario.attribute ? await page.locator(scenario.stage).getAttribute(scenario.attribute) : await page.locator(scenario.stage).textContent(), scenario.marker, "Acknowledged stage stays in place"); checks++;
        if (scenario.slug === "stat-guesser") {
          assert.equal(await page.getByRole("slider").getAttribute("aria-valuenow"), "4", "Successful acknowledgement preserves the edited pin"); checks++;
        }
      } else {
        await button.waitFor();
        assert.equal(await button.isEnabled(), true, "Failed or stale Next restores canonical reveal for retry"); checks++;
        if (outcome !== "stale") { assert.equal(await page.locator('.play [role="alert"]').count(), 1, "Failed persistence gives a retry error"); checks++; }
      }
      assert.deepEqual(errors, [], "UI must not throw during preview recovery"); checks++;
      console.log(`${scenario.slug}/${outcome}: next challenge ${latency.toFixed(1)} ms with a 1,200 ms response delay`);
      await context.close();
    }
  }
  // Old servers and final rounds must keep their canonical reveal until the response arrives.
  for (const final of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const reveal = fixture("flag-quiz", "reveal", final ? 9 : 0);
    const finished = { ...reveal, phase: "finished" };
    let requests = 0;
    await page.route("**/*", async route => {
      if (route.request().method() !== "POST") return route.continue();
      if (!route.request().headers()["next-action"]) return route.fulfill({ status: 204 });
      requests++;
      if (requests === 1) return respond(route, reveal, 1);
      await new Promise(resolve => setTimeout(resolve, 1200));
      return respond(route, final ? finished : fixture("flag-quiz", "playing", 1), 2);
    });
    await page.goto(`${base}/games/flag-quiz/play?mode=practice&region=europe`, { waitUntil: "networkidle" });
    await page.locator(".fs-opt").first().click();
    const button = page.getByRole("button", { name: final ? "See result" : "Next", exact: true });
    await button.waitFor();
    await told(page);
    await button.click();
    assert.equal(await page.locator(".fs-told[data-ok]").count(), 1, "Legacy/final reveal remains while saving"); checks++;
    assert.equal(await page.locator(".result-hero").count(), 0, "No result before server confirmation"); checks++;
    if (final) await page.locator('.result-hero').waitFor();
    else await page.waitForFunction(() => document.querySelector('.fs[data-phase="playing"]') && document.querySelector('.play-dock .fs-opt:not(:disabled)'));
    assert.equal(requests, 2, "Legacy/final Next commits once"); checks++;
    await context.close();
  }
  console.log(`check-instant-quick-next: ${checks} checks passed; ${Math.min(...latencies).toFixed(1)}–${Math.max(...latencies).toFixed(1)} ms next-stage feedback; no runs written`);
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
}
process.exit(0);
