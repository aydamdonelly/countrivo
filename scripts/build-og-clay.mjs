import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
// Share card objects: one 180 px PNG per game, inlined into src/data/clay-og.json for the image routes.
// Run on macOS (it uses sips): node scripts/build-og-clay.mjs. It reads local files and opens no connection.
const slugs=['country-draft','geo-wordle','pinpoint','flag-quiz','higher-or-lower','stat-guesser','blind-pick','speed-flags','size-up','flag-mixer','globe'];
// Games without a PNG still take a frame of their clay object: Size Up its folded map, Flag Mixer its own
// coloured flag (the grey rest pose of that object is Flag Quiz's card).
const frames={'size-up':'stat-area-km2/rest.webp','flag-mixer':'cl-05/wave2-color.webp'};
const scratch=mkdtempSync(join(tmpdir(),'countrivo-og-clay-'));
const images=Object.fromEntries(slugs.map(slug=>{
  const source=fileURLToPath(new URL(`../public/clay/${frames[slug]??`${slug}.png`}`,import.meta.url)),output=join(scratch,`${slug}.png`);
  // The format is named so that a WebP frame leaves as a PNG; for a PNG still it changes nothing.
  if(spawnSync('sips',['-s','format','png','-Z','180',source,'--out',output],{stdio:'ignore'}).status!==0)throw new Error(`OG resize failed: ${slug}`);
  return [slug,`data:image/png;base64,${readFileSync(output).toString('base64')}`];
}));
writeFileSync(new URL('../src/data/clay-og.json',import.meta.url),JSON.stringify(images)+'\n');
console.log(`Prepared ${slugs.length} compact OG objects`);
