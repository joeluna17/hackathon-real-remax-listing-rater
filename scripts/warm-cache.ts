/**
 * Pre-warm the scrape cache before a demo.
 *
 * remax.ca bot-challenges bursts of requests (202 with a ~2KB interstitial), so this deliberately
 * spaces requests out. Run it well before you need to present, not five minutes prior.
 *
 *   npx tsx scripts/warm-cache.ts <url> [url...]
 *
 * Writes through lib/scrape/cache so the key scheme stays in one place — an independent copy here
 * silently wrote snapshots the app could never read back.
 */
import { scrapeListing } from "@/lib/scrape/listing";
import { cacheKey, writeCache } from "@/lib/scrape/cache";

const DELAY_MS = 8_000;
const RETRIES = 3;

const DEFAULTS = [
  "https://www.remax.ca/on/toronto-south-riverdale-real-estate/76-pape-avenue-wp_idm73000004-30207041-lst",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function warm(url: string): Promise<string> {
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const facts = await scrapeListing(url);
      await writeCache(facts);
      return `ok    ${facts.images.length} photos, ${facts.description?.length ?? 0} desc chars  ->  ${cacheKey(url)}`;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const challenged = /bot challenge|202|403/.test(msg);
      if (attempt === RETRIES || !challenged) return `FAIL  ${msg}`;
      // Back off progressively — the block is rate-based and usually clears within a minute.
      await sleep(DELAY_MS * attempt * 2);
    }
  }
  return "FAIL  exhausted retries";
}

async function main() {
  const urls = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULTS;
  let ok = 0;
  for (const [i, url] of urls.entries()) {
    if (i > 0) await sleep(DELAY_MS);
    const line = await warm(url);
    console.log(`  ${line}`);
    if (line.startsWith("ok")) ok++;
  }
  console.log(`\n${ok}/${urls.length} cached.`);
  if (ok < urls.length) console.log("Retry the failures in a few minutes — the block is rate-based, not permanent.");
}

main();
