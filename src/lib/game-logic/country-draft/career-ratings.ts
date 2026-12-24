import type { DraftCareerClaim, DraftCareerRecord } from "@/lib/data/draft";

interface CareerRule { matches: RegExp; ratings: readonly number[]; excludes?: RegExp; secondary?: "writing" | "performance"; }
interface CareerContext { archetype: number; primaryNote: string; }

// These are game-design judgments about documented work, not measurements of a person's ability.
const OCCUPATIONS: readonly CareerRule[] = [
  { matches: /^(monarch|ruler|head of state|head of government|prime minister)$/, ratings: [25, 6, 12, 18, 6] },
  { matches: /^(politician|statesperson|minister|member of parliament|jurist|lawyer|barrister)$/, ratings: [18, 6, 12, 18, 6] },
  { matches: /^(diplomat|ambassador)$/, ratings: [18, 0, 6, 25, 6] },
  { matches: /^(military leader|military commander|general|admiral)$/, ratings: [18, 25, 6, 12, 12] },
  { matches: /^(military officer|army officer|naval officer|military personnel|soldier|military theorist)$/, ratings: [12, 18, 6, 6, 12] },
  { matches: /^(banker|financier|investment banker|economist|central banker)$/, ratings: [12, 0, 25, 12, 12] },
  { matches: /^(entrepreneur|businessperson|industrialist|manufacturer|chief executive officer|merchant)$/, ratings: [12, 0, 25, 12, 18] },
  { matches: /^(inventor|engineer|civil engineer|electrical engineer|mechanical engineer|architect|physicist|chemist|mathematician|scientist|computer scientist|biologist|botanist|astronomer|naturalist|researcher|astronaut|neurologist|psychoanalyst|psychologist|geologist|ethologist)$/, ratings: [6, 0, 12, 6, 25] },
  { matches: /^(explorer|discoverer|cartographer|navigator|world traveler|geographer)$/, ratings: [6, 0, 6, 6, 18] },
  { matches: /^(physician|surgeon|ecologist|geographer|agronomist|pharmacist|designer|fashion designer|industrial designer)$/, ratings: [6, 0, 12, 12, 18] },
  { matches: /writer|author|poet|novelist|journalist|essayist|playwright|philosopher|orator|editor|lyricist|songwriter/, ratings: [6, 0, 6, 25, 12], secondary: "writing" },
  { matches: /actor|singer|musician|composer|comedian|pianist|conductor|guitarist|recording artist|filmmaker|film director|theatre director/, ratings: [6, 0, 6, 25, 12], secondary: "performance" },
  { matches: /^(political activist|revolutionary|trade unionist|social activist|human rights activist)$/, ratings: [18, 6, 6, 18, 6] },
  { matches: /player|athlete|competitor|sprinter|racing automobile driver|coach|cricketer|boxer|mountaineer/, ratings: [6, 0, 6, 12, 6] },
];
const OFFICES: readonly CareerRule[] = [
  { matches: /chancellor of the exchequer|minister.*(finance|treasury|econom|budget)|treasurer|central bank|bank.*governor/, ratings: [18, 0, 25, 18, 12] },
  { matches: /goodwill ambassador/, ratings: [6, 0, 6, 12, 6] },
  { matches: /minister.*(foreign|external)|ambassador|secretary of state for foreign/, excludes: /goodwill ambassador/, ratings: [18, 0, 6, 25, 6] },
  { matches: /minister.*(defen|war)|secretary of state for defence|lord of the admiralty/, ratings: [18, 18, 12, 12, 12] },
  { matches: /prime minister|head of government|emperor|king of|queen of|president of|chancellor of germany|imperial chancellor/, excludes: /vice president|jury|royal society|société|university|academy|association|club|senate|supreme court|united nations|constituent assembly|national convention|dáil|state council|privy council/, ratings: [25, 6, 12, 18, 12] },
  { matches: /member of.*(parliament|assembly|congress|senate|house)|governor|minister|speaker/, ratings: [18, 6, 12, 18, 6] },
];
const RANKS: readonly CareerRule[] = [
  { matches: /general|marshal|admiral/, ratings: [18, 25, 6, 12, 12] },
  { matches: /colonel|major|captain|lieutenant|commander/, ratings: [12, 18, 6, 6, 12] },
];
const JOBS: readonly string[] = ["leadership", "military command", "finance", "public communication", "science, invention and exploration"];

/**
 * The second sentence of a career line, worded by the fit it explains. A cited career only
 * connects to a job when the fit is strong. A plausible fit is related experience, and a thin
 * fit or no fit says plainly that the record is far from the job.
 */
export function fitConnection(seat: number, fit: number): string {
  const job = JOBS[seat] ?? "this role";
  if (fit <= 0) return `That record is far from ${job}, so this game rates it as no fit.`;
  if (fit < 12) return `That record is far from ${job}, so this game rates the connection as thin.`;
  if (fit < 18) return `That is not a career in ${job}, but this game counts it as some related experience.`;
  if (fit < 25) return `That experience connects to ${job}.`;
  return `That experience is a direct match for ${job}.`;
}

/**
 * Every generic connection sentence this game has generated, current and from earlier releases.
 * Boards and saved results keep the line they were dealt with, so a stored line is reworded at
 * render time instead of being trusted.
 */
const GENERIC_CONNECTION = /^(.+?\.) (?:That experience connects to [^.]+|Their experience also connects to [^.]+|There is only a thin connection to [^.]+|That career does not match [^.]+|Their recorded career is a natural match for [^.]+|That record is far from [^.]+, so this game rates (?:it as no fit|the connection as thin)|That is not a career in [^.]+, but this game counts it as some related experience|That experience is a direct match for [^.]+)\.$/;

/**
 * Keeps a career line consistent with the fit it explains. Scores stay frozen, only the wording
 * changes. A broad producer/maker record cannot establish an industrial career, and a generic
 * connection sentence never claims more, or less, than the fit supports.
 */
export function safeCareerLine(line: string, seat: number, fit: number): string {
  if (/\bworked as (?:a|an) manufacturer\b/i.test(line)) return `Fit is an editorial rating. The source's broad producer label does not establish experience in ${JOBS[seat] ?? "this role"}.`;
  const generic = GENERIC_CONNECTION.exec(line);
  return generic?.[1] ? `${generic[1]} ${fitConnection(seat, fit)}` : line;
}

/** The five jobs as a sentence names them after "from", "to" and "with": what the person in that seat does. */
const JOBS_SPOKEN: readonly string[] = ["leading a country", "commanding an army", "money and business", "winning people over", "science and discovery"];

/** A hand-written or generated closing sentence in the words of the scoring model, and what a person would say. */
const SPOKEN: readonly (readonly [RegExp, string])[] = [
  [/ This game rates the connection as thin\.$/, " So it barely fits here."],
  [/ This game rates it as some experience in finance\.$/, " Here that counts for a little with money."],
  [/ The source record does not establish a career in finance\.$/, " Nothing on record points to a career in money and business."],
  [/ Sporting fame counts as supporting experience in public communication, as for other athletes\.$/, " As with other athletes, being famous for sport counts a little towards winning people over."],
  [/ Like other performers, she counts as supporting experience in science, invention and exploration\.$/, " As with other performers, that counts a little for science and discovery."],
  [/ Her role went beyond the source record's general military label\.$/, " That was more than the general military label on her record says."],
  [/\brecorded career\b/, "career"],
];

/**
 * A reason line as a person would say it. `whyLine` and `safeCareerLine` keep the wording the scoring model was
 * written and checked in (boards and saved results hold it); this is the last step before a reader sees it.
 * It says the same and no more: a career the record names stays named, a fit the record does not support is
 * still said to be thin or none, and nothing is claimed about a life beyond what is on record.
 */
export function spokenCareerLine(line: string, seat: number, fit: number): string {
  const job = JOBS_SPOKEN[seat] ?? "this job";
  if (/^Fit is an editorial rating\./.test(line)) return `This fit is our own call. The record only lists a broad producer label, which does not show experience in ${job}.`;
  if (/^The source record does not establish a career in /.test(line)) return `Nothing on record points to ${job}, so it ${fit <= 0 ? "does not fit" : "barely fits"} here.`;
  const generic = GENERIC_CONNECTION.exec(line);
  if (generic?.[1]) {
    const career = generic[1];
    if (fit <= 0) return `${career} That is a long way from ${job}, so it does not fit here.`;
    if (fit < 12) return `${career} That is a long way from ${job}, so it barely fits here.`;
    if (fit < 18) return `${career} That is not the same as ${job}, but it counts for something here.`;
    if (fit < 25) return `${career} That has a lot to do with ${job}.`;
    return `${career} That is exactly what this job asks for.`;
  }
  const secondary = /^(.+?\.) This is a secondary credit alongside their main career, so it counts as supporting experience in [^.]+\.$/.exec(line);
  if (secondary?.[1]) return `${secondary[1]} That was a sideline next to the main career, ${fit >= 18 ? "and it still counts well here" : fit >= 12 ? "so it counts only in part here" : "so it barely counts here"}.`;
  const advocacy = /^(.+?\.) This is a public advocacy role, rather than a diplomatic or government appointment\.$/.exec(line);
  if (advocacy?.[1]) return `${advocacy[1]} That is a role for a good cause, not a government or diplomatic post.`;
  return SPOKEN.reduce((text, [pattern, said]) => text.replace(pattern, said), line);
}

export function careerRatings(record: DraftCareerRecord, context?: CareerContext) {
  const fits = [6, 0, 6, 6, 6];
  const fitEvidence = fits.map((points, seat) => ({ line: `The source record does not establish a career in ${JOBS[seat]}. This game rates the connection ${points === 0 ? "as no fit" : "as thin"}.`, source: record.source }));
  const secondaryEvidence = fits.map(() => false);
  const primaryWriter = context?.archetype === 3 || context?.archetype === 5 || /writer|author|poet|novelist|journalist|playwright|philosopher|orator/i.test(context?.primaryNote ?? "");
  const primaryPerformer = context?.archetype === 3 || /actor|singer|musician|composer|comedian|pianist|conductor|filmmaker|director/i.test(context?.primaryNote ?? "");
  function apply(claims: readonly DraftCareerClaim[], rules: readonly CareerRule[], kind: "occupation" | "office" | "rank") {
    for (const claim of claims) for (const rule of rules) {
      if (!rule.matches.test(claim.label.toLowerCase()) || rule.excludes?.test(claim.label.toLowerCase())) continue;
      rule.ratings.forEach((fullRating, seat) => {
        // A cameo or occasional performance is not equivalent to a main communication career.
        const secondary = context && (rule.secondary === "writing" && !primaryWriter || rule.secondary === "performance" && !primaryPerformer);
        const rating = secondary && seat === 3 ? Math.min(fullRating, rule.secondary === "writing" ? 18 : 12)
          : secondary && seat === 4 ? 6 : fullRating;
        if (rating < fits[seat] || rating === fits[seat] && (!secondaryEvidence[seat] || secondary)) return;
        fits[seat] = rating;
        secondaryEvidence[seat] = Boolean(secondary);
        const article = /^(?:[aeio]|u(?!ni))/i.test(claim.label) ? "an" : "a";
        const career = kind === "office" ? `Served as ${claim.label}` : kind === "rank" ? `Held the military rank of ${claim.label}` : claim.label === "military personnel" ? "Worked in the military" : `Worked as ${article} ${claim.label}`;
        const connection = secondary ? `This is a secondary credit alongside their main career, so it counts as supporting experience in ${JOBS[seat]}.`
          : kind === "office" && /goodwill ambassador/i.test(claim.label) ? "This is a public advocacy role, rather than a diplomatic or government appointment."
          : fitConnection(seat, rating);
        fitEvidence[seat] = { line: safeCareerLine(`${career}. ${connection}`, seat, rating), source: claim.source };
      });
    }
  }
  apply(record.occupations, OCCUPATIONS, "occupation");
  apply(record.offices, OFFICES, "office");
  apply(record.militaryRanks, RANKS, "rank");
  return { fits, fitEvidence };
}

export function fameRating(record: DraftCareerRecord, all: readonly DraftCareerRecord[], homeland: readonly DraftCareerRecord[]): number {
  const band = (group: readonly DraftCareerRecord[]) => group.length <= 1 ? 10 : 10 * group.filter((person) => person.sitelinks <= record.sitelinks).length / group.length;
  return Math.max(4, Math.round((band(all) + band(homeland)) / 2));
}
