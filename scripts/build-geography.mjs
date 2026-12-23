// Natural Earth 1:50m coastlines and country geometry, shared by the geography games.
// Regenerate: node scripts/build-geography.mjs. No new runtime dependencies.
//
// Options. Without any of them the script downloads the 1:50m atlas and rewrites the shared files.
//   --atlas <file>      read a local world-atlas 2 TopoJSON (countries-50m.json or countries-10m.json)
//                       instead of downloading. `source` and `sourceUrl` name the scale of that file.
//   --out <file>        write the geography there and nothing else: src/data/geography.json, the
//                       coastline file and the display files of build-client-geography.mjs are left alone.
//   --tolerance <deg>   Douglas-Peucker tolerance in degrees. Default 0.05, the shared file; 0 keeps
//                       the atlas as it is, less the points that lie exactly on a straight line.
// The shared file stays 1:50m at 0.05: another scale or tolerance is refused without --out.
// With --atlas and --out the script reads and writes local files only. The finer input of Size Up
// (scripts/build-size-up.mjs --geography) is built that way and is not kept in the repo:
//   node scripts/build-geography.mjs --atlas <dir>/countries-10m.json --out <dir>/geography-10m.json --tolerance 0
import { geoEquirectangular, geoPath, geoArea } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import { readFileSync, writeFileSync } from 'node:fs';

const OPTIONS = ['--atlas', '--out', '--tolerance'];
const options = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const name = process.argv[i], value = process.argv[i + 1];
  if (!OPTIONS.includes(name) || name in options) throw new Error(`Unknown or repeated option ${name}. Options: ${OPTIONS.join(', ')}`);
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`);
  options[name] = value;
}
const atlasFile = options['--atlas'];
const outFile = options['--out'];
const DEFAULT_TOLERANCE = 0.05;
const tolerance = '--tolerance' in options ? Number(options['--tolerance']) : DEFAULT_TOLERANCE;
if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error(`--tolerance needs a number of degrees, 0 or more (got ${options['--tolerance']})`);
const SOURCE_URLS = {
  '50m': 'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/',
  '10m': 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/',
};
const scale = atlasFile ? /(\d+m)\.json$/.exec(atlasFile)?.[1] : '50m';
if (!scale || !SOURCE_URLS[scale]) throw new Error(`--atlas: the file name must end in 50m.json or 10m.json, as in world-atlas (got ${atlasFile})`);
if (!outFile && (scale !== '50m' || tolerance !== DEFAULT_TOLERANCE)) throw new Error('src/data/geography.json stays 1:50m at the default tolerance. Pass --out for another scale or tolerance.');

let topo;
if (atlasFile) {
  topo = JSON.parse(readFileSync(atlasFile, 'utf8'));
  if (topo?.type !== 'Topology' || !topo.objects?.countries) throw new Error(`--atlas: ${atlasFile} is not a world-atlas TopoJSON with a countries object`);
} else {
  const source = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json';
  const response = await fetch(source);
  if (!response.ok) throw new Error(`Atlas download failed: ${response.status}`);
  topo = await response.json();
}
const countries = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8'));
const sovereign = JSON.parse(readFileSync(new URL('../src/data/sovereign.json', import.meta.url), 'utf8'));
const wanted = new Set(sovereign);
const aliases = {'Vatican':'VAT','Marshall Is.':'MHL','United States of America':'USA','S. Sudan':'SSD','Solomon Is.':'SLB','São Tomé and Principe':'STP','St. Vin. and Gren.':'VCT','St. Kitts and Nevis':'KNA','Macedonia':'MKD','Eq. Guinea':'GNQ','Dominican Rep.':'DOM',"Côte d'Ivoire":'CIV','Dem. Rep. Congo':'COD','Congo':'COG','Central African Rep.':'CAF','Cabo Verde':'CPV','Bosnia and Herz.':'BIH','Antigua and Barb.':'ATG'};
const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]/g,'');
const names = new Map();
for (const country of countries) for (const name of [country.name,country.displayName]) names.set(normalize(name),country.iso3);
for (const [name,iso3] of Object.entries(aliases)) names.set(normalize(name),iso3);
// Land a country has leased out. The 1:10m atlas draws it as a feature of its own, which leaves a hole
// in Kazakhstan and a notch in Cuba; it is merged back into the country it belongs to. 1:50m has neither.
const leased = {'Baikonur':'KAZ','USNB Guantanamo Bay':'CUB'};
const leasedTo = {};
for (const g of topo.objects.countries.geometries) { const iso3 = leased[g.properties.name]; if (iso3) (leasedTo[iso3] ??= []).push(g); }
const projection = geoEquirectangular().scale(360 / Math.PI).translate([360,170]);
const path = geoPath(projection).digits(2);
const all = feature(topo,topo.objects.countries);
function simplify(ring) {
 if (ring.length < 6) return ring;
 const keep = new Set([0,ring.length-1]);
 const stack = [[0,ring.length-1]];
 while (stack.length) {
  const [a,b] = stack.pop(); const [ax,ay] = ring[a]; const [bx,by] = ring[b]; const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
  let largest=tolerance,index=-1;
  for(let i=a+1;i<b;i++) {
   const [px,py]=ring[i]; const t=l ? Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)) : 0;
   const distance=Math.hypot(px-ax-t*dx,py-ay-t*dy);
   if(distance>largest){largest=distance;index=i;}
  }
  if(index>=0){keep.add(index);stack.push([a,index],[index,b]);}
 }
 const result=ring.filter((_,i)=>keep.has(i));
 if(result.length<4)return ring;
 const originalWinding=geoArea({type:"Polygon",coordinates:[ring]})>2*Math.PI;
 const simplifiedWinding=geoArea({type:"Polygon",coordinates:[result]})>2*Math.PI;
 return originalWinding===simplifiedWinding ? result : ring;
}
const shapes = {};
for (const [i, f] of all.features.entries()) {
 const iso3 = names.get(normalize(f.properties.name));
 if (!iso3 || !wanted.has(iso3)) continue;
 const whole = leasedTo[iso3] ? merge(topo,[topo.objects.countries.geometries[i],...leasedTo[iso3]]) : f.geometry;
 const polygons = whole.type === 'Polygon' ? [whole.coordinates] : whole.coordinates;
 const simplified=polygons.map(p=>p.map(r=>simplify(r).map(([lng,lat])=>[Math.round(lng*10000)/10000,Math.round(lat*10000)/10000])));
 const geometry={type:'MultiPolygon',coordinates:simplified};
 shapes[iso3] = {path:path(geometry),polygons:simplified};
}
const geometries = topo.objects.countries.geometries.filter(g=>g.properties.name !== 'Antarctica');
const data = {source:`Natural Earth 1:${scale}, world-atlas 2`,sourceUrl:SOURCE_URLS[scale],viewBox:'0 0 720 300',land:path(merge(topo,geometries)),countries:shapes};
if (outFile) {
 writeFileSync(outFile,JSON.stringify(data)+'\n');
 console.log(`${Object.keys(shapes).length} sovereign country shapes; ${(JSON.stringify(data).length/1024).toFixed(0)} KB; written to ${outFile} only`);
} else {
 writeFileSync(new URL('../src/data/geography.json',import.meta.url),JSON.stringify(data)+'\n');
 writeFileSync(new URL('../src/data/geography-coastline.json',import.meta.url),JSON.stringify({viewBox:data.viewBox,land:data.land})+'\n');
 console.log(`${Object.keys(shapes).length} sovereign country shapes; ${(JSON.stringify(data).length/1024).toFixed(0)} KB`);
 await import('./build-client-geography.mjs');
}
