import type { Localized } from '@/i18n/locale';

/** What a country with more than one capital says in a language other than the stored English. */
interface CapitalWords {question:string;explanation:string}
interface CapitalOverride {accepted:readonly string[];question:string;explanation:string;sourceUrl:string;sourceLabel:string;
  /** The same two lines per language, made when a view is made. `question` and `explanation` above are the English ones the engine stores. */
  words:Localized<CapitalWords>}
export const CAPITAL_OVERRIDES:Readonly<Record<string,CapitalOverride>>={
  ZAF:{accepted:['Pretoria','Cape Town','Bloemfontein'],question:'Pick one of its capitals.',explanation:'South Africa has three capitals: Pretoria is administrative, Cape Town legislative, and Bloemfontein judicial.',sourceUrl:'https://www.gov.za/about-sa/south-africas-provinces',sourceLabel:'South African Government',
    words:{en:{question:'Pick one of its capitals.',explanation:'South Africa has three capitals: Pretoria is administrative, Cape Town legislative, and Bloemfontein judicial.'},
      de:{question:'Wähl eine seiner Hauptstädte.',explanation:'Südafrika hat drei Hauptstädte: Pretoria für die Regierung, Kapstadt für das Parlament und Bloemfontein für das oberste Gericht.'}}},
  BOL:{accepted:['Sucre','La Paz'],question:'Pick its constitutional capital or seat of government.',explanation:'Sucre is Bolivia’s constitutional capital. La Paz is the seat of government. Either answer counts here.',sourceUrl:'https://cancilleria.gob.bo/mre/acerca-del-ministerio/',sourceLabel:'Bolivian Ministry of Foreign Affairs',
    words:{en:{question:'Pick its constitutional capital or seat of government.',explanation:'Sucre is Bolivia’s constitutional capital. La Paz is the seat of government. Either answer counts here.'},
      de:{question:'Wähl die Hauptstadt laut Verfassung oder den Regierungssitz.',explanation:'Sucre ist laut Verfassung die Hauptstadt Boliviens, in La Paz sitzt die Regierung. Hier zählen beide.'}}},
};
export const DISPUTED_CAPITAL_COUNTRIES:readonly string[]=['ISR','PSE'];
