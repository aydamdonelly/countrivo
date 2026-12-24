import portraitCreditsData from "@/data/figure-credits.json";
import bordersData from "@/data/borders.json";
import geographyData from "@/data/geography.json";
export { countries, categories, capitalsAccepted, centroids, sovereignIso3, listedIso3, inGameGuesses } from './public';

interface CountryGeometry { path: string; polygons: number[][][][] }
interface GeographyData { source: string; sourceUrl: string; viewBox: string; land: string; countries: Record<string, CountryGeometry> }
export const geography: GeographyData = geographyData;

export { draftPool, draftPoolV3, draftPoolV4, draftPortraits, draftBiography, draftPortraitCredit, draftCareerRecord, draftCareerRecords } from './draft';
export const countryBorders: Readonly<Record<string, readonly string[]>> = bordersData;
export { worldAtlas } from './world-atlas';

export const portraitCredits = portraitCreditsData;
import clayOgJson from '@/data/clay-og.json';
export const clayOg: Readonly<Record<string, string>> = clayOgJson;
