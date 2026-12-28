// The zine (docs/STORY_BIBLE.md "The whole game"): Δ TRANSMISSION, a scene zine out of Duluth, is the bestiary.
// src/data/zine.json holds an issue a chapter: a review for every enemy that chapter has, a show review in three
// grades for every gig, and the letters page (Brian's, from Issue 2, signed A CONCERNED REGULAR GUY). This module reads it against a save:
//   vars.zine.since    the chapter the record began in. A chapter finished before then has no record, so its
//                      issue prints every review and calls every show fine.
//   vars.zine.fought   { enemy id: true }: who the band has shared a bill with.
//   vars.zine.shows    { encounter id: 'great' | 'fine' | 'rough' }: how the last time through each gig went.
// Issue N comes when Chapter N is finished, and it sits on the pause menu from then on.

export const GRADES = ['great', 'fine', 'rough'];

/** A save from before the zine starts its record here. */
export function ensureZine(state) {
  const vars = state.vars || (state.vars = {});
  if (!vars.zine || typeof vars.zine !== 'object') vars.zine = { since: state.chapter || 1 };
  const z = vars.zine;
  if (!z.fought || typeof z.fought !== 'object') z.fought = {};
  if (!z.shows || typeof z.shows !== 'object') z.shows = {};
  return z;
}

/**
 * How a show went, for its review. Rough: the band lost, or two or more of them were down at the end. Great:
 * nobody was down, and the band hit at least as many cues as it missed. Anything else is fine.
 * @param {{ result: string, down: number, cuesHit: number, cuesMissed: number }} show
 */
export function gradeShow({ result = 'win', down = 0, cuesHit = 0, cuesMissed = 0 } = {}) {
  if (result !== 'win' || down >= 2) return 'rough';
  if (down === 0 && cuesHit >= cuesMissed) return 'great';
  return 'fine';
}

/** A fight is over: the band has met these enemies, and if it was a gig the zine has a grade for it. */
export function noteShow(state, zine, { encounterId = null, enemies = [], ...show } = {}) {
  const z = ensureZine(state);
  for (const id of enemies) if (id) z.fought[id] = true;
  let gig = null;
  for (const i of (zine && zine.issues) || []) gig = gig || (i.shows || []).find((s) => s.encounter === encounterId) || null;
  if (!encounterId || !gig) return null;
  // A show nobody can win (`"unwinnable": true`, the roof) is graded on how the band held up, not on the result.
  z.shows[encounterId] = gradeShow(gig.unwinnable ? { ...show, result: 'win' } : show);
  return z.shows[encounterId];
}

/**
 * What the ZINE page shows for this save: the issues it holds, oldest first.
 * @returns {{ masthead: string, from: string, any: boolean,
 *   issues: { n: number, chapter: number, shows: {name: string, grade: string, text: string}[],
 *     reviews: {id: string, name: string, text: string}[], letters: {text: string, from: string}[] }[] }}
 */
export function zinePage(state, zine, enemies = {}) {
  const z = ensureZine(state);
  const flags = state.flags || {};
  const issues = [];
  for (const issue of (zine && zine.issues) || []) {
    if (!flags[`ch${issue.chapter}Complete`]) continue;
    const before = issue.chapter < (z.since || 1);
    issues.push({
      n: issue.n,
      chapter: issue.chapter,
      torn: !!issue.torn,
      shows: (issue.shows || []).filter((s) => before || z.shows[s.encounter]).map((s) => {
        const grade = GRADES.includes(z.shows[s.encounter]) ? z.shows[s.encounter] : 'fine';
        return { name: s.name, grade, text: s[grade] };
      }),
      reviews: Object.entries(issue.reviews || {}).filter(([id]) => before || z.fought[id])
        .map(([id, text]) => ({ id, name: String((enemies[id] && enemies[id].name) || id).toUpperCase(), text })),
      letters: (issue.letters || []).map((l) => ({ text: l.text, from: l.from })),
    });
  }
  return { masthead: (zine && zine.masthead) || 'Δ TRANSMISSION', from: (zine && zine.from) || '', issues, any: issues.length > 0 };
}
