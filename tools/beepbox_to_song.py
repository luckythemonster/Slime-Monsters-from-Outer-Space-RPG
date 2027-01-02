#!/usr/bin/env python3
"""
tools/beepbox_to_song.py: a BeepBox song (File > Export Song > JSON) as patterns for src/audio/songs/<id>.js.

  python3 tools/beepbox_to_song.py music/beepbox/monsters.json --map 3=pulse1,0=gtr,1=pulse2+gtr2+gtr3,2=tri,4=noise,5=hats
      [--beats 4] [--bars 0-21] [--drums 0=k,4=s,6=c,7=o]

Prints `bpm`, `loopStart`, each channel's `patterns` and the `order`, ready to paste. Nothing is guessed: notes, lengths,
the tempo and the loop are the file's. The voices (wave, duty, volume, env) are written by hand in the song file.

--map     BeepBox channel (from 0) = the song's channel. A chord goes to several joined with +, lowest note first.
--beats   beats to one of our bars. It must divide the file's bar: 8 beats in BeepBox are two bars of 4 here.
--bars    the BeepBox bars to take. Default: the start to the end of the file's loop.
--drums   the drumset's rows (0 is the lowest) as our drums.
A note that is off the 16th grid moves to the nearest step, and the move is printed to stderr. Pitch bends are not read.
"""
import argparse
import json
import re
import sys

NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
# BeepBox pitch 0 is C0 in the key of C; the song's key moves everything up from there.
KEYS = {'C': 0, 'C♯': 1, 'D♭': 1, 'D': 2, 'D♯': 3, 'E♭': 3, 'E': 4, 'F': 5, 'F♯': 6, 'G♭': 6, 'G': 7, 'G♯': 8, 'A♭': 8, 'A': 9, 'A♯': 10, 'B♭': 10, 'B': 11}


def pairs(text):
    return [p.split('=') for p in text.split(',')]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('file')
    ap.add_argument('--map', required=True)
    ap.add_argument('--beats', type=int, default=4)
    ap.add_argument('--bars')
    ap.add_argument('--drums', default='0=k,4=s,6=c,7=o')
    a = ap.parse_args()
    song = json.load(open(a.file, encoding='utf-8'))
    key = KEYS[song['key'].replace('#', '♯')] + 12
    steps = song['beatsPerBar'] * 4
    size = a.beats * 4
    if steps % size:
        sys.exit(f'{song["beatsPerBar"]} beats do not divide into bars of {a.beats}')
    split = steps // size
    first, last = (int(n) for n in a.bars.split('-')) if a.bars else (0, song['introBars'] + song['loopBars'] - 1)
    drums = {int(k): v for k, v in pairs(a.drums)}
    order = [{} for _ in range((last - first + 1) * split)]
    print(f"  bpm: {song['beatsPerMinute']},\n  beatsPerBar: {a.beats},\n  stepsPerBeat: 4,\n  loop: true,\n  loopStart: {(song['introBars'] - first) * split},\n  channels: {{")
    for index, targets in pairs(a.map):
        channel = song['channels'][int(index)]
        voices = targets.split('+')
        for v, voice in enumerate(voices):
            seen = {}
            for bar in range(first, last + 1):
                number = channel['sequence'][bar]
                row = ['.'] * steps
                for note in channel['patterns'][number - 1]['notes'] if number else []:
                    ticks = [note['points'][0]['tick'], note['points'][-1]['tick']]
                    start, end = (round(t * 4 / song['ticksPerBeat']) for t in ticks)
                    if v == 0 and abs(start - ticks[0] * 4 / song['ticksPerBeat']) > 1e-6:
                        print(f'{voice} bar {bar}: step {ticks[0]:.2f} moves to {start}', file=sys.stderr)
                    if channel['type'] == 'drum':
                        row[start] = drums[note['pitches'][0]]
                        continue
                    pitches = sorted(note['pitches'])
                    if v >= len(pitches):
                        continue
                    midi = pitches[v] + key
                    row[start:end] = [f'{NAMES[midi % 12]}{midi // 12 - 1}'] + ['='] * (end - start - 1)
                for part in range(split):
                    toks = row[part * size:(part + 1) * size]
                    if all(t == '.' for t in toks):
                        continue
                    half = ' '.join(toks)
                    name = seen.setdefault(half, f'{re.sub("[^A-Z]", "", voice.upper())[0]}{len(seen) + 1}')
                    order[(bar - first) * split + part][voice] = name
            print(f'    {voice}: {{\n      patterns: {{')
            for toks, name in seen.items():
                t = toks.split(' ')
                print(f"        {name}: '{' | '.join(' '.join(t[i:i + 8]) for i in range(0, size, 8))}',")
            print('      },\n    },')
    print('  },\n  order: [')
    for i, bar in enumerate(order):
        print('    { ' + ', '.join(f"{k}: '{v}'" for k, v in bar.items()) + f' }}, // {i}')
    print('  ],')


if __name__ == '__main__':
    main()
