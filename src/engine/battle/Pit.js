// The pit (STORY_BIBLE.md "The whole game"): the crowd in a gig fight is a third party the player can see. At Toon 2 a
// pit opens at the lip of the stage. Somebody in it shouts for a riff, and playing that riff pays CROWD. A heckler at
// the back costs it, unless the band is too loud to hear him over. Only a fight with a CROWD meter has one: the
// fight's script owns the meter and tells the pit how to move it.
//
//   const pit = makePit({ add: (m, n) => { ...move the fight's CROWD meter by n... } });
//   onRound(m, n)          { pit.round(m, n); }
//   onAction(m, actor, a)  { pit.action(m, actor, a); }
//   onRoundEnd(m, n)       { pit.roundEnd(m, n); }
//   pit.bank(m)            when the fight ends: counts it in `vars.pit` and returns the net for the script's crowd bank
//
// Nothing here rolls a die: what is asked for turns with the round, so a seeded fight plays the same with a pit in it.

export const PIT = {
  toon: 2,      // the Toon level that opens it
  pay: 6,       // CROWD for playing what was asked for
  heckle: 4,    // CROWD a heckler costs when nobody drowns him out
  patience: 2,  // rounds a request stands, the round it is shouted included
};

export const PIT_LINES = {
  open: 'A pit opens at the lip of the stage.',
  paid: 'The pit gets its song.',
  gone: 'Nobody played it. The pit lets it go.',
  heckle: 'Somebody at the back: "TURN IT DOWN!"',
  drowned: 'Nobody can hear him now.',
  laugh: 'He gets a laugh.',
  tipRequest: 'Play what the pit asks for. It pays CROWD.',
  tipHeckle: 'A heckler costs CROWD. NOISE drowns him out.',
};

const TIP = { tip: true };

/** What the pit can ask for: every riff a standing member the player controls knows, in party order. */
export function pitRiffs(m) {
  const riffs = (m.data && m.data.riffs) || {};
  const out = [];
  for (const c of m.living('party')) {
    if (c.controllable === false || c.auto) continue;
    for (const id of m.knownRiffs(c)) if (riffs[id] && !out.some((r) => r.id === id)) out.push({ id, who: c.id, name: riffs[id].name || id });
  }
  return out;
}

/**
 * @param {object} o
 * @param {(m: object, n: number) => void} o.add moves the fight's CROWD meter by n (the script clamps and draws it)
 * @param {number} [o.pay] @param {number} [o.heckle] @param {number} [o.toon] @param {number} [o.patience]
 */
export function makePit({ add, pay = PIT.pay, heckle = PIT.heckle, toon = PIT.toon, patience = PIT.patience } = {}) {
  const pit = {
    open: false,
    openedRound: 0,
    /** `{ id, who, name, until }`: the riff somebody is shouting for, and the last round it stands. */
    request: null,
    /** A heckler is shouting this round. */
    heckler: false,
    drowned: false,
    asked: 0,
    played: 0,
    heckled: 0,
    net: 0,
    tips: { request: false, heckle: false },

    move(m, n) {
      pit.net += n;
      if (add) add(m, n);
    },

    /** The start of a round: the pit opens at Toon 2, then asks and heckles on alternate rounds. */
    round(m, n) {
      if (m.ended) return;
      if (!pit.open) {
        if (m.toonLevel < toon) return;
        pit.open = true;
        pit.openedRound = n;
        m.emit({ type: 'stage', fx: 'pit', act: 'open' });
        m.text(PIT_LINES.open);
      }
      pit.heckler = false;
      pit.drowned = false;
      const k = n - pit.openedRound;
      if (k % 2 === 0) {
        if (pit.request) return;
        const list = pitRiffs(m);
        if (!list.length) return;
        const r = list[(pit.asked * 3 + n) % list.length];
        pit.asked += 1;
        pit.request = { ...r, until: n + patience - 1 };
        m.emit({ type: 'stage', fx: 'pit', act: 'request', riff: r.id, name: r.name });
        m.emit({ type: 'pit', request: r.id, who: r.who, name: r.name });
        m.toast(`Somebody in the pit: "${String(r.name).toUpperCase()}!"`);
        if (!pit.tips.request) { pit.tips.request = true; m.toast(PIT_LINES.tipRequest, TIP); }
      } else {
        pit.heckler = true;
        pit.heckled += 1;
        m.emit({ type: 'stage', fx: 'pit', act: 'heckle' });
        m.text(PIT_LINES.heckle);
        if (!pit.tips.heckle) { pit.tips.heckle = true; m.toast(PIT_LINES.tipHeckle, TIP); }
      }
    },

    /** After anything the band does: the riff that was asked for pays, and NOISE drowns a heckler out. */
    action(m, actor, a) {
      if (m.ended || !pit.open || !actor || actor.side !== 'party' || !a || a.scripted) return;
      if (pit.request && a.cmd === 'riff' && a.riff === pit.request.id) {
        pit.request = null;
        pit.played += 1;
        m.emit({ type: 'stage', fx: 'pit', act: 'cheer' });
        m.text(PIT_LINES.paid);
        pit.move(m, pay);
      }
      if (pit.heckler && !pit.drowned && a.cmd === 'noise') {
        pit.drowned = true;
        m.emit({ type: 'stage', fx: 'pit', act: 'hush' });
        m.text(PIT_LINES.drowned);
      }
    },

    /** The fight is over: the game keeps count in `vars.pit`, and the script gets what to add to its crowd bank. */
    bank(m) {
      const was = m.vars.pit || {};
      m.vars.pit = { played: (was.played || 0) + pit.played, heckled: (was.heckled || 0) + pit.heckled, net: (was.net || 0) + pit.net };
      return pit.net;
    },

    /** The end of a round: a heckler nobody drowned out is paid in CROWD, and a request nobody played lapses. */
    roundEnd(m, n) {
      if (m.ended || !pit.open) return;
      if (pit.heckler && !pit.drowned) {
        m.emit({ type: 'stage', fx: 'pit', act: 'laugh' });
        m.text(PIT_LINES.laugh);
        pit.move(m, -heckle);
      }
      pit.heckler = false;
      if (pit.request && n >= pit.request.until) {
        pit.request = null;
        m.emit({ type: 'stage', fx: 'pit', act: 'settle' });
        m.text(PIT_LINES.gone);
      }
    },
  };
  return pit;
}
