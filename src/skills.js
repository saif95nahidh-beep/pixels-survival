// What people get good at. Everyone learns by doing, children learn beside their parents, and
// some of it is handed down. No DOM, no canvas.
//
// A person has skills: {job: 0..100} and gift: the job their family was best at, which they learn faster.
import { traitsOf } from './garments.js';

/** [from this much, name], and what a full skill is worth. */
export const LEVELS = [[0, 'New'], [15, 'Able'], [40, 'Skilled'], [65, 'Expert'], [90, 'Master']];
export const WORTH = { pace: 0.6, more: 0.7, hands: 0.25 }; // faster rounds, chance of one more, shorter work of the player
export const PASSED_ON = { child: 0.4, heir: 0.6 }; // share of the best parent's skill, and of the last leader's
const TRAIT_FOR = { hunter: 'hunter', farmer: 'forager', forager: 'forager' };

export const skillOf = (p, job) => p?.skills?.[job] ?? 0;
export const levelOf = (skill) => LEVELS.findLastIndex(([from]) => skill >= from);
export const levelName = (skill) => LEVELS[levelOf(skill)][1];

/** The skills someone has, best first: [[job, 0..100], ...] */
export const bestOf = (p) => Object.entries(p?.skills ?? {}).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]);

/** One round of work teaches something, less and less near the top. Returns the name of a new level, or null. */
export function practise(p, job, n = 4) {
  if (!p || !job) return null;
  const now = skillOf(p, job);
  const quick = (p.gift === job ? 1.5 : 1) * (traitsOf(p.character).includes(TRAIT_FOR[job]) ? 1.25 : 1);
  const next = Math.min(100, now + n * quick * (1 - now / 112));
  (p.skills ??= {})[job] = Math.round(next * 100) / 100;
  return levelOf(next) > levelOf(now) ? levelName(next) : null;
}

/** How much faster than a beginner someone gets a round done. */
export const paceOf = (p, job) => 1 + (skillOf(p, job) / 100) * WORTH.pace;

/** Does this round bring one more? */
export const luckOf = (p, job, rng) => rng() < (skillOf(p, job) / 100) * WORTH.more;

/** Share of the time the player's own work takes. */
export const handsOf = (p, job) => 1 - (skillOf(p, job) / 100) * WORTH.hands;

/** What a child is born with: {skills, gift, gen}. */
export function inherit(...parents) {
  const skills = {};
  for (const p of parents) for (const [job, n] of bestOf(p)) skills[job] = Math.max(skills[job] ?? 0, Math.round(n * PASSED_ON.child));
  return { skills, gift: bestOf({ skills })[0]?.[0] ?? null, gen: 1 + Math.max(...parents.map((p) => p.gen ?? 1)) };
}

/** The new leader takes over what the old one knew, as far as it is more than their own. */
export function handDown(old, heir) {
  for (const [job, n] of bestOf(old)) {
    const part = Math.round(n * PASSED_ON.heir);
    if (part > skillOf(heir, job)) (heir.skills ??= {})[job] = part;
  }
}
