// The grievance's words and rules (docs/chapters/CH05_DESIGN.md "The grievance"), pure so the node tests can read them.
// The scene is src/scenes/PaperworkScene.js. Every line but code 804-A's title is ours.

/** Subsection A: what Phoenix did, and the by-law that fits. */
export const VIOLATIONS = [
  { id: 'standup', text: 'The 6:00 AM mandatory stand-up.', page: '804-A' },
  { id: 'scrubbing', text: '"Your scrubbing metrics are hostile."', page: '611-C' },
  { id: 'plate', text: 'Written up for a plate.', page: '212-F' },
];

/** The binder's nine tabbed pages, in order. `wrong` is what Shannon says when that page is stamped onto the form. */
export const PAGES = [
  { code: '118-D', title: 'LINES AND CLEATS', text: 'No rope left uncoiled on deck.', wrong: "That's for boats." },
  { code: '611-C', title: 'SYNERGY ABUSE', text: 'A metric may not have feelings.' },
  { code: '340-B', title: 'DIVISION OF LAMPS', text: 'Each party leaves with one.', wrong: "That's for divorces." },
  { code: 'INDEX', title: 'SEE ALSO: INDEX', text: 'Index, page of. See: this page.', wrong: "That's the index." },
  { code: '804-A', title: 'MANAGERIAL OVERREACH', text: 'No deliverable before sunrise.' },
  { code: '509-E', title: 'CAPES, MANDATORY', text: 'To be worn at all meetings.', wrong: 'That one got repealed. I was there.' },
  { code: null, title: null, text: null, ring: true, wrong: "That's a coaster." },
  { code: '212-F', title: 'UNAUTHORIZED WORKFLOW DELEGATION', text: 'Crockery is a team.' },
  { code: '777-G', title: 'TENANTS, LOUD', text: 'See: the unit above the laundry.', wrong: "That one's about us." },
];
/** After this many wrong stamps on one line, Shannon turns the page herself. */
export const MERCY = 2;

/** Subsection B: the drawer. Two are about parking. */
export const CASES = [
  { title: 'VANGUARD v. A HATCHBACK.', lines: ['CHARGE: PARKING.', 'SENTENCE: A NOTE.'], wrong: "That's parking." },
  { title: 'VANGUARD v. THE FOURTH STATE.', lines: ['CHARGE: INDECENT VOLUME.', 'SENTENCE: RENEWABLE.'], precedent: true },
  { title: 'VANGUARD v. LOT C.', lines: ['CHARGE: PARKING, EMOTIONAL.', 'SENTENCE: TOWING.'], wrong: 'Also parking.' },
];
export const PRECEDENT_LINE = 'The only act that ever got a longer embargo than you.';

/** The forty pages: five stamps, eight pages each, and how Shannon counts them. */
export const STAMPS = 5;
export const PAGES_PER_STAMP = 8;
export const COUNTS = ['Eight.', 'Fifteen.', 'Twenty... six.', 'Thirty-one.', 'Forty. Forty-one.'];

/** Subsection C: the tray. None of them is it. */
export const TRAY = ['RECEIVED', 'FRAGILE', 'PAST DUE', 'A STAR'];
export const TRAY_WRONG = ['We did receive it.', 'So am I.', "It's never not.", "That's for the good ones."];
export const NOTARY = {
  open: "Notary stamp. It's in the other menu.",
  nudge: 'Check Options, kid.',
  exchange: [['lucky', "That's a lie."], ['shannon', 'Bureaucracy is a setting.'], ['lucky', 'Then turn it off.'], ['shannon', "It's greyed out."]],
};
/** The row that is only in Options while the grievance is on the clipboard. */
export const NOTARIZE_ROW = { label: 'NOTARIZE', hint: 'Available in a future update.' };

/** Stamping a page onto a line of the form: right, or wrong with an answer and maybe the page turned for them. */
export function stampPage(line, page, tries = 0) {
  const v = VIOLATIONS[line];
  const p = PAGES[page];
  if (p.code === v.page) return { ok: true };
  // A by-law that is on the form's list somewhere, on the wrong line.
  const wrong = p.wrong || "Right book. Wrong line.";
  const turn = tries + 1 >= MERCY ? PAGES.findIndex((x) => x.code === v.page) : null;
  return { ok: false, says: wrong, turn };
}

/** True while Options shows the row: from the moment the form is on the clipboard until the embargo lifts. */
export function notarizeOpen(state) {
  return !!(state && state.flags && state.flags.ch05_grievance && state.flags.embargo);
}
