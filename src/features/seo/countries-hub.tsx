import { getAllCountries } from '@/lib/data/countries';
import { listedIso3 } from '@/lib/data/loader';
import { getStatValue } from '@/lib/data/ranks';
import { formatStat } from '@/lib/utils';
import { Clay } from '@/ui/clay';
import type { Country } from '@/types/country';
import { Link } from "@/ui/link";
import { SectionHead } from "@/ui/section-head";
import { PageMain } from '@/ui/page-main';
import { SiteFoot } from "@/ui/site-foot";
import { CountriesSearch } from './countries-search';
import { WorldMap } from './world-map';
import './seo.css';
/*
 * The index writes its 250 rows lean: one small flag file, a name and a line, the arrow drawn by the
 * stylesheet. The shared row with its picture set, icon and pending mark cost 1.1 KB a row in the
 * HTML and again in the payload; this page has more rows than any other.
 */
const CONTINENTS=['Africa','Americas','Asia','Europe','Oceania'];
export function CountriesHub(){
  const countries=[...getAllCountries()].sort((a,b)=>a.displayName.localeCompare(b.displayName));
  const other=countries.filter((country)=>!listedIso3.includes(country.iso3));
  const groups=[...CONTINENTS.map((continent)=>({title:continent,id:continent.toLowerCase(),countries:countries.filter((country)=>country.continent===continent&&listedIso3.includes(country.iso3))})),{title:'Territories and other places',id:'other-places',countries:other}];
  return <><PageMain>
    <div className="world-index-hero"><div><h1 className="t-h1">Countries</h1><p className="t-meta text-mute">{listedIso3.length} countries · {other.length} territories and other places</p></div><Clay object="cl-24" state="americas" alternate="afreu" /></div>
    <CountriesSearch total={countries.length} />
    <WorldMap />
    <nav className="table-subnav mb-6" aria-label="Jump to a region">{groups.map((group)=><a key={group.id} href={`#${group.id}`}>{group.title}</a>)}</nav>
    <div id="country-index" className="cx">{groups.map((group)=><section className="ls" id={group.id} key={group.id}><SectionHead title={group.title} fact={`${group.countries.length} places`} /><div className="cols2">{group.countries.map((country)=><IndexRow key={country.slug} country={country} />)}</div></section>)}</div>
    </PageMain><SiteFoot />
  </>;
}

function IndexRow({country}: {country: Country}) {
  const population=getStatValue(country.iso3,'population');
  const meta=population!==null ? `${formatStat(population,'people')}${country.capital ? ` · ${country.capital}` : ''}` : country.capital || country.subregion;
  return <Link className="row t-list" href={`/countries/${country.slug}`} prefetch={false}>
    <span className="lead"><span className="flag" data-compact="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized local file; 24 px needs the smallest one only */}
      <img src={`/clay-flags/${country.iso2.toLowerCase()}.96.webp`} width={24} height={18} alt="" loading="lazy" decoding="async" />
    </span></span>
    <span className="body"><span className="title">{country.displayName}</span><small className="t-meta">{meta}</small></span>
  </Link>;
}
