import assert from 'node:assert/strict';
import { countries, sovereignIso3 } from '../src/lib/data/public';
import { createEuropeFlagQuiz, createFlagQuiz, createRegionFlagQuiz, answerQuestion, MAX_POINTS, pointsAt } from '../src/lib/game-logic/flag-quiz/engine';
import { FLAG_PRACTICE_REGIONS, FLAG_REGION_CONTINENT } from '../src/lib/game-logic/flag-quiz/regions';
import { mulberry32 } from '../src/lib/seeded-random';

const european = new Set(countries.filter(country => country.continent === 'Europe' && sovereignIso3.includes(country.iso3)).map(country => country.iso3));
let boards = 0;
for (let sample = 0; sample < 365; sample += 1) {
  const dateKey = new Date(Date.UTC(2026, 0, 1 + sample)).toISOString().slice(0, 10);
  const daily = createFlagQuiz(mulberry32(sample + 42), { mode: 'daily', dateKey });
  const excluded = daily.questions.map(question => question.country.iso3);
  const seed = sample * 7151;
  let regional = createEuropeFlagQuiz(mulberry32(seed), excluded);
  assert.deepEqual(regional, createEuropeFlagQuiz(mulberry32(seed), excluded), 'A resumed seed must deal the identical regional board');
  assert.equal(regional.questions.length, 10);
  assert.equal(new Set(regional.questions.map(question => question.country.iso3)).size, 10, 'Answers never repeat within a round');
  for (const [index, question] of regional.questions.entries()) {
    assert(european.has(question.country.iso3));
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options.map(country => country.iso3)).size, 4);
    assert(question.options.every(country => european.has(country.iso3) && !excluded.includes(country.iso3)), 'Daily answer flags and non-European options stay out of regional practice');
    assert.equal(question.options[question.correctIndex].iso3, question.country.iso3);
    assert.equal(question.points, pointsAt(index));
    regional = answerQuestion(regional, question.correctIndex);
  }
  assert.equal(regional.phase, 'results');
  assert.equal(regional.score, MAX_POINTS);
  boards += 1;
}
assert.throws(() => createEuropeFlagQuiz(mulberry32(42), [...european]), /Not enough/);
console.log(`Europe flags: ${boards} deterministic boards checked; 3,650 questions stay in the sovereign European pool and exclude daily answers. Perfect scores remain ${MAX_POINTS}.`);

// The other regional boards (/quiz/flags-of-africa, -asia, -the-americas) run the same rules on their own continent.
for (const region of FLAG_PRACTICE_REGIONS) {
  const pool = new Set(countries.filter(country => country.continent === FLAG_REGION_CONTINENT[region] && sovereignIso3.includes(country.iso3)).map(country => country.iso3));
  assert.deepEqual(createRegionFlagQuiz('europe', mulberry32(99), ['FRA']), createEuropeFlagQuiz(mulberry32(99), ['FRA']), 'Europe boards are unchanged by the regional parameter');
  for (let sample = 0; sample < 365; sample += 1) {
    const dateKey = new Date(Date.UTC(2026, 0, 1 + sample)).toISOString().slice(0, 10);
    const excluded = createFlagQuiz(mulberry32(sample + 42), { mode: 'daily', dateKey }).questions.map(question => question.country.iso3);
    let board = createRegionFlagQuiz(region, mulberry32(sample * 7151), excluded);
    assert.equal(new Set(board.questions.map(question => question.country.iso3)).size, 10, `${region}: answers never repeat`);
    for (const question of board.questions) {
      assert(pool.has(question.country.iso3), `${region}: answer stays on the continent`);
      assert.equal(new Set(question.options.map(country => country.iso3)).size, 4, `${region}: four distinct options`);
      assert(question.options.every(country => pool.has(country.iso3) && !excluded.includes(country.iso3)), `${region}: options stay on the continent and skip daily answers`);
      board = answerQuestion(board, question.correctIndex);
    }
    assert.equal(board.score, MAX_POINTS);
  }
}
console.log(`Regional flags: ${FLAG_PRACTICE_REGIONS.join(', ')} each dealt 365 valid boards.`);
