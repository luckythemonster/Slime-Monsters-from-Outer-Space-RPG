/**
 * ch09_ribbon: "Ribbon Cutting" (Chapter 9, the lobby). The hold music is still on in the ceiling, and the band is playing
 * the same four chords twice as fast over the top of it. By the second time around the ceiling has stopped.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');
const down = (n) => bar(...Array(8).fill(0).map((_, i) => [i % 4 === 0 ? `${n}!` : n, '.']));
const eights = (a, b) => bar(...Array(6).fill(0).map((_, i) => (i === 0 ? hold(`${a}!`, 2) : hold(a, 2))), hold(b, 2), hold(b, 2));
const chime = (n) => bar(hold(n, 10), rest(6));

export default {
  id: 'ch09_ribbon',
  title: 'Ribbon Cutting',
  bpm: 184,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  loopStart: 4,
  channels: {
    guitar: { wave: 'sawtooth', volume: 0.14, env: { attack: 0.002, decay: 0.08, sustain: 0.6, release: 0.03 }, patterns: { D: down('D3'), G: down('G3'), C: down('C3'), A: down('A2') } },
    fifth: { wave: 'pulse', duty: 0.5, volume: 0.09, env: { attack: 0.002, decay: 0.08, sustain: 0.6, release: 0.03 }, patterns: { D: down('A3'), G: down('D4'), C: down('G3'), A: down('E3') } },
    bass: { wave: 'triangle', volume: 0.42, env: { attack: 0.003, decay: 0.1, sustain: 0.7, release: 0.04 }, patterns: { D: eights('D2', 'F2'), G: eights('G1', 'B1'), C: eights('C2', 'E2'), A: eights('A1', 'C2') } },
    lead: { wave: 'pulse', duty: 0.25, volume: 0.1, env: { attack: 0.003, decay: 0.1, sustain: 0.6, release: 0.05 }, vibrato: { rate: 6, depth: 14, delay: 0.12 }, patterns: { P: 'D5! = A4 = D5 = F5 = E5 = D5 = C5 = A4 =', Q: 'G5! = = = F5 = D5 = B4 = = = D5 = = .', R: 'E5! = G5 = E5 = C5 = E5 = = = G4 = . .' } },
    drums: { wave: 'noise', volume: 0.26, env: { attack: 0.001, decay: 0.06, sustain: 0.05, release: 0.04 }, patterns: { A: 'k! . h . s! . h . k . k . s! . h .', F: 'k! . s . s! . k . s! s s . s! s s s', C: 'c! . h . s! . h . k . k . s! . h .' } },
    ceiling: { wave: 'sine', volume: 0.13, env: { attack: 0.02, decay: 0.5, sustain: 0.4, release: 0.4 }, patterns: { D: chime('F#5'), G: chime('D5'), C: chime('E5'), B: chime('B5') } },
  },
  order: [
    { guitar: 'D', fifth: 'D', bass: 'D', drums: 'C', ceiling: 'D' }, { guitar: 'G', fifth: 'G', bass: 'G', drums: 'A', ceiling: 'G' },
    { guitar: 'C', fifth: 'C', bass: 'C', drums: 'A', ceiling: 'C' }, { guitar: 'G', fifth: 'G', bass: 'G', drums: 'F', ceiling: 'B' },
    { guitar: 'D', fifth: 'D', bass: 'D', lead: 'P', drums: 'C' }, { guitar: 'G', fifth: 'G', bass: 'G', lead: 'Q', drums: 'A' },
    { guitar: 'C', fifth: 'C', bass: 'C', lead: 'R', drums: 'A' }, { guitar: 'G', fifth: 'G', bass: 'G', lead: 'Q', drums: 'F' },
    { guitar: 'A', fifth: 'A', bass: 'A', drums: 'C' }, { guitar: 'C', fifth: 'C', bass: 'C', drums: 'A' },
    { guitar: 'D', fifth: 'D', bass: 'D', lead: 'P', drums: 'A' }, { guitar: 'G', fifth: 'G', bass: 'G', lead: 'Q', drums: 'F' },
  ],
};
