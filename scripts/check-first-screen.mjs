// What a first visit costs stays small.
//
// A visitor who had never been here asked the database about a device that did not exist yet, fetched a dozen
// pages ahead that they had not asked for, waited for up to 25 stylesheets and for pictures far below the
// window, and saw no heading until the font was there. This check holds what replaced that, where a later
// change could quietly bring it back:
//
//  1. The proxy says on every request it sees whether the browser came with a valid device cookie, whatever a
//     header of that name said on the way in. A page asks for no device when the answer is "new"; a server
//     action always gets its device.
//  2. Only the next game is fetched ahead of a wish. Every other link waits for a pointer, a finger or the focus.
//  3. The stylesheets of the play frame and of the games reach a page in two files, in the order they were
//     written for. No component imports one of them on its own, which would make a file of its own again.
//  4. Pictures that start below the window say so, and the heading font swaps in over a fallback of its width.
//
// Reads files and runs two functions with made-up requests. No server, no database, no browser.
//   node --import tsx scripts/check-first-screen.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { require as tsxRequire } from 'tsx/cjs/api';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => readFileSync(path.join(root, file), 'utf8');
const walk = dir => readdirSync(dir).flatMap(name => { const file = path.join(dir, name); return statSync(file).isDirectory() ? walk(file) : [file]; });
const sources = walk(path.join(root, 'src')).filter(file => /\.tsx?$/.test(file)).map(file => [path.relative(root, file), readFileSync(file, 'utf8')]);
let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks += 1; };

// 1. Who is new.
process.env.COUNTRIVO_GAME_SECRET ??= 'a-secret-of-this-check-only-0123456789abcdef';
let sent = new Map(), jar = new Map();
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'server-only') return {};
  if (request === 'next/headers') return {
    headers: async () => ({ get: name => sent.get(name) ?? null, has: name => sent.has(name) }),
    cookies: async () => ({ get: name => jar.has(name) ? { name, value: jar.get(name) } : undefined, set: (name, value) => { jar.set(name, value); } }),
  };
  if (request === '@supabase/supabase-js') return { createClient: () => { throw new Error('this check asks no database'); } };
  return load.call(this, request, ...rest);
};
const { VISITOR_HEADER, NEW_VISITOR } = tsxRequire('../src/server/visitor.ts', import.meta.url);
const { readDeviceId, requestDeviceId, signValue } = tsxRequire('../src/server/anonymous-identity.ts', import.meta.url);
const { proxy } = tsxRequire('../src/proxy.ts', import.meta.url);
const { NextRequest } = tsxRequire('next/server', import.meta.url);
const id = '3f2b8c1e-7a4d-4e59-9b06-1c2d3e4f5a6b', cookie = signValue(id);

const through = (headers) => { const request = new NextRequest('http://localhost/', { headers }); const response = proxy(request); return { said: request.headers.get(VISITOR_HEADER), made: response.cookies.get('cv_device')?.value ?? null }; };
let seen = through({});
check(seen.said === NEW_VISITOR && seen.made, 'a browser without a cookie is new and gets a device');
seen = through({ [VISITOR_HEADER]: 'known' });
check(seen.said === NEW_VISITOR, 'a header from outside cannot make a new browser known');
seen = through({ cookie: `cv_device=${cookie}`, [VISITOR_HEADER]: NEW_VISITOR });
check(seen.said === 'known' && seen.made === null, 'a header from outside cannot make a known browser new, and its cookie stays');
seen = through({ cookie: 'cv_device=abc.def' });
check(seen.said === NEW_VISITOR && seen.made && seen.made !== 'abc.def', 'a cookie nobody signed counts as none');
seen = through({ cookie: `cv_device=${cookie.slice(0, -2)}xx` });
check(seen.said === NEW_VISITOR, 'a cookie with a wrong signature counts as none');

const asks = async (headers, cookies) => { sent = new Map(Object.entries(headers)); jar = new Map(Object.entries(cookies)); return readDeviceId(); };
check(await asks({ [VISITOR_HEADER]: NEW_VISITOR }, { cv_device: cookie }) === null, 'a page of a new browser has no device to look for, so it asks the database nothing about one');
check(await asks({ [VISITOR_HEADER]: 'known' }, { cv_device: cookie }) === id, 'a known browser is read from its cookie');
check(await asks({}, { cv_device: cookie }) === id, 'a page the proxy does not pass (the same for everyone until it reads the cookie) reads the cookie as before');
check(await asks({}, {}) === null && await asks({ [VISITOR_HEADER]: 'known' }, { cv_device: 'abc.def' }) === null, 'no cookie or a forged one is no device');
check(await asks({ [VISITOR_HEADER]: NEW_VISITOR, 'next-action': 'x' }, { cv_device: cookie }) === id, 'a server action keeps its device: it may have written a row a moment ago');
sent = new Map([[VISITOR_HEADER, NEW_VISITOR]]); jar = new Map([['cv_device', cookie]]);
check(await requestDeviceId() === id, 'the door of a party room still sees the device the proxy made');
Module._load = load;
const direct = sources.filter(([, text]) => /\brequestDeviceId\(/.test(text)).map(([file]) => file).sort();
check(direct.join() === 'src/server/anonymous-identity.ts,src/server/party.ts', `only the identity itself and the party door read the cookie past the proxy's word: ${direct.join(', ')}`);
check(/request\.headers\.set\(VISITOR_HEADER, /.test(read('src/proxy.ts')) && !/if \([^)]*\) request\.headers\.set\(VISITOR_HEADER/.test(read('src/proxy.ts')), 'the proxy sets the header without a condition');

// 2. What is fetched ahead.
const WARM = { 'src/features/play/result/next-game.tsx': 'the docked next game', 'src/features/social/next-step.tsx': 'the next game under a leaderboard' };
const AUTO = { 'src/features/play/shell/day-chain.tsx': 'the next game of the chain' };
for (const [file, text] of sources) {
  if (/^src\/ui\/(link|navigation-link|game-play-link|button|game-row)\.tsx$/.test(file)) continue;
  const tags = text.match(/<[A-Z][A-Za-z]*\b[^<>]*?\sprefetch(?:=\{[^}]*\}|="[^"]*")?(?=[\s/>])/g) ?? [];
  for (const tag of tags) {
    const value = /\sprefetch(=\{[^}]*\}|="[^"]*")?$/.exec(tag)[1] ?? '';
    if (value === '={false}') continue;
    if (value === '' || value === '={true}') check(WARM[file], `${file} fetches a page ahead without being asked; only these may: ${Object.keys(WARM).join(', ')}`);
    else check(AUTO[file] && /state === "next" \? "auto" : undefined/.test(value), `${file} passes prefetch${value}; only the chain may warm its next game`);
  }
}
check(/prefetch \?\? \(reached \? null : false\)/.test(read('src/ui/link.tsx')), 'a plain link fetches nothing until it is reached for');
check(/prefetch=\{intentHref === props\.href \? true : props\.prefetch \?\? false\}/.test(read('src/ui/navigation-link.tsx')), 'a navigation link fetches its page on intent and not before');
check(sources.filter(([, text]) => /from ["']next\/link["']/.test(text)).map(([file]) => file).sort().join() === 'src/ui/link.tsx,src/ui/navigation-link.tsx', 'next/link is used through the two link components only, so no link fetches ahead by default');

// 3. Stylesheets.
const imports = file => [...read(file).matchAll(/@import\s+["']([^"']+)["']/g)].map(match => path.relative(root, path.resolve(root, path.dirname(file), match[1])));
const BARRELS = ['src/app/globals.css', 'src/games/games.css', 'src/features/play/board.css'];
const inBarrel = new Map(BARRELS.flatMap(barrel => imports(barrel).filter(file => file.startsWith('src/')).map(file => [file, barrel])));
for (const file of inBarrel.keys()) check(existsSync(path.join(root, file)), `${file} exists`);
const cssImports = sources.flatMap(([file, text]) => [...text.matchAll(/^import\s+["']([^"']+\.css)["'];?/gm)].map(match => [file, match[1].startsWith('@/') ? `src/${match[1].slice(2)}` : path.relative(root, path.resolve(root, path.dirname(file), match[1]))]));
check(cssImports.length > 40, `stylesheet imports were found (${cssImports.length})`);
for (const [file, sheet] of cssImports) check(!inBarrel.has(sheet), `${file} imports ${sheet} on its own; it reaches the page through ${inBarrel.get(sheet)}`);
for (const [file, sheet] of cssImports) if (file.startsWith('src/games/')) check(BARRELS.includes(sheet), `${file} imports ${sheet}: a game's stylesheet goes into src/games/games.css or src/features/play/board.css`);
const gameSheets = walk(path.join(root, 'src/games')).filter(file => file.endsWith('.css')).map(file => path.relative(root, file)).filter(file => file !== 'src/games/games.css');
for (const sheet of gameSheets) check(inBarrel.has(sheet), `${sheet} is in neither of the two files that carry the games' rules`);
const frame = imports('src/features/play/board.css'), at = name => frame.findIndex(file => file.endsWith(name));
check(at('play-shell.css') > Math.max(at('result-screen.css'), at('all-games.css'), at('score-dots.css'), at('game-help.css'), at('challenge.css')), 'the frame comes after the result and its parts');
check(frame.filter(file => file.startsWith('src/games/')).every(file => frame.indexOf(file) > at('play-shell.css')), 'a game played inside the frame comes after it');
check(cssImports.some(([file, sheet]) => sheet === 'src/app/globals.css' && file === 'src/features/shell/site-document.tsx'), 'the document imports globals.css, which carries the header, the foot and the links of every page');

// 4. Pictures and the font.
check(/loading=\{lazy \? "lazy" : "eager"\}/.test(read('src/ui/portrait.tsx')) && /<Portrait\b[^>]*\slazy\b/.test(read('src/features/seo/country-page.tsx')), 'the portraits of a country page load when they come near');
for (const file of ['src/features/home/game-tiles.tsx', 'src/features/home/home-practice.tsx']) check(!/loading="eager"/.test(read(file)), `${file}: tiles below the board do not load at once`);
check(/loading=\{index < 3 \? "eager" : "lazy"\}/.test(read('src/features/seo/games-hub.tsx')), 'the games page loads the pictures of its first row at once and the others when they come near');
check(/far=\{index >= 6\}/.test(read('src/features/home/practice-page.tsx')), 'the practice page does the same from its third row on');
const fonts = read('src/app/fonts.ts'), type = read('src/styles/type.css');
check(/display: "swap"/.test(fonts) && /fallback: \["Erode Fallback", /.test(fonts) && /adjustFontFallback: false/.test(fonts), 'Erode swaps in over its own fallback');
const face = /@font-face\s*\{[^}]*font-family: "Erode Fallback"[^}]*\}/.exec(type)?.[0] ?? '';
check(/src: local\(/.test(face) && /size-adjust: \d+(\.\d+)?%/.test(face) && /ascent-override:/.test(face) && /descent-override:/.test(face) && !/url\(/.test(face), 'the fallback is a face of the device, brought to Erode\'s width and height, and downloads nothing');

console.log(`check-first-screen: ${checks} checks passed`);
