import rules from '../../config/rules.json';
import type { Entry } from './types';
import { entryXp, levelFor, type Level } from './xp';

export type Skill = keyof typeof rules.skills;
export const SKILLS = Object.keys(rules.skills) as Skill[];

/** Each show's XP is shared equally between the skills its genres map to. */
export function skillXp(list: Entry[]): Record<Skill, number> {
  const out = Object.fromEntries(SKILLS.map(s => [s, 0])) as Record<Skill, number>;
  for (const e of list) {
    const hit = SKILLS.filter(s => (rules.skills[s] as string[]).some(g => e.genres.includes(g)));
    for (const s of hit) out[s] += entryXp(e) / hit.length;
  }
  return out;
}

export function skillLevels(list: Entry[]): ({ skill: Skill } & Level)[] {
  const xp = skillXp(list);
  return SKILLS.map(skill => ({ skill, ...levelFor(xp[skill], rules.skillLevel) }))
    .sort((a, b) => xp[b.skill] - xp[a.skill]);
}
