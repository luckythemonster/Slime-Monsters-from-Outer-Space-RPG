/**
 * Song registry: id → song module (static imports so Vite bundles them).
 * Add a song: create songs/<id>.js (format in ../README.md), import it here, add it to SONGS.
 *
 * ALIASES maps the other design docs' cue names onto these ids (one song object,
 * several names). AudioEngine resolves them in playMusic / hasSong, so a map's
 * "music": "hub" plays west_bank; currentMusic always reports the canonical id.
 */
import title from './title.js';
import snow from './snow.js';
import battle from './battle.js';
import dental_plan from './dental_plan.js';
import flying_squirrel from './flying_squirrel.js';
import pothole from './pothole.js';
import unpaid_bills from './unpaid_bills.js';
import ask_the_universe from './ask_the_universe.js';
import northern_garage from './northern_garage.js';
import west_bank from './west_bank.js';
import normal_music from './normal_music.js';
import sticker_hallway from './sticker_hallway.js';
import four_dollars from './four_dollars.js';
import six_inch_stage from './six_inch_stage.js';
import six_inch_stage_ext from './six_inch_stage_ext.js';
import pocket from './pocket.js';
import rhythm_achieved from './rhythm_achieved.js';
import plaster_dust from './plaster_dust.js';
import win_sting from './win_sting.js';
import { win_sting_open, win_sting_last } from './win_sting_slap.js';
import level_up from './level_up.js';
import game_over from './game_over.js';
// Band covers: chiptune arrangements of the Dead Planet Demos (music/README.md; transcriptions in music/midi/)
import band_spud_nothin from './band_spud_nothin.js';
import band_they_came_from_the_sky from './band_they_came_from_the_sky.js';
import band_hunger from './band_hunger.js';
import band_red_star_vanguard from './band_red_star_vanguard.js';
import band_eclipse_of_liberation from './band_eclipse_of_liberation.js';
import band_monsters from './band_monsters.js';
// Chapter 1, the Blue Line: the train and the record store stereo
import blue_line from './blue_line.js';
import dollar_bin from './dollar_bin.js';
// Chapter 2, the Potato Belt: the trench, CROP ROTATION in the barn, the parking minigame, orbit
import ch02_belt from './ch02_belt.js';
import ch02_barn from './ch02_barn.js';
import ch02_parking from './ch02_parking.js';
import ch02_broke_orbit from './ch02_broke_orbit.js';
// Chapter 3, the Library: the dock, the hall, the stacks, Rat Fight, Alibi's set, the Great Tuber
import ch03_dock from './ch03_dock.js';
import ch03_library from './ch03_library.js';
import ch03_stacks from './ch03_stacks.js';
import ch03_rat_fight from './ch03_rat_fight.js';
import ch03_alibi_set from './ch03_alibi_set.js';
import ch03_great_tuber from './ch03_great_tuber.js';
// Chapter 3, the mansion: the yachts, the service corridor, the keynote, Sticky's case, the Dome in 13/8
import ch03_yachts from './ch03_yachts.js';
import ch03_service from './ch03_service.js';
import ch03_keynote from './ch03_keynote.js';
import ch03_sticky_case from './ch03_sticky_case.js';
import battle_138 from './battle_138.js';
import win_sting_138 from './win_sting_138.js';
import band_eclipse_of_liberation_138 from './band_eclipse_of_liberation_138.js';
import ch04_strip from './ch04_strip.js';
import ch04_bajonka from './ch04_bajonka.js';
import ch04_backstage from './ch04_backstage.js';
import ch04_bring_it_back from './ch04_bring_it_back.js';
import ch04_main_stage from './ch04_main_stage.js';
import ch04_quantized from './ch04_quantized.js';
import band_monsters_138 from './band_monsters_138.js';
import ch04_lot from './ch04_lot.js';
// Chapter 6: Kurt tuning, Kurt playing, and what the synth plays after
import ch06_tuning from './ch06_tuning.js';
import ch06_one_chord from './ch06_one_chord.js';
import ch06_resolve from './ch06_resolve.js';
// Chapter 7
import ch07_newsreel from './ch07_newsreel.js';
import ch07_field from './ch07_field.js';
import ch07_armory from './ch07_armory.js';
import ch07_four_notes from './ch07_four_notes.js';
import ch07_repo from './ch07_repo.js';
import ch07_dirge from './ch07_dirge.js';
import ch08_dirge from './ch08_dirge.js';
import ch08_travel from './ch08_travel.js';
import ch08_vfw from './ch08_vfw.js';
import ch08_vfw_set from './ch08_vfw_set.js';
import ch09_boulevard from './ch09_boulevard.js';
import ch09_under from './ch09_under.js';
import ch09_mall_battle from './ch09_mall_battle.js';
import ch09_basements from './ch09_basements.js';
import ch09_house from './ch09_house.js';
import ch09_four_headliners from './ch09_four_headliners.js';
import ch09_travel from './ch09_travel.js';
import ch09_hold from './ch09_hold.js';
import ch09_ribbon from './ch09_ribbon.js';
import ch09_dad from './ch09_dad.js';
import ch09_beam from './ch09_beam.js';
import ch09_rescue from './ch09_rescue.js';
import ch08_core_battle from './ch08_core_battle.js';
import ch08_duel from './ch08_duel.js';
// The manual's secrets: what the blank Options row plays at 8:51
import eight_fifty_one from './eight_fifty_one.js';

export const SONGS = Object.freeze({
  title, snow, battle,
  dental_plan, flying_squirrel, pothole, unpaid_bills, ask_the_universe, northern_garage,
  west_bank, normal_music, sticker_hallway, four_dollars, six_inch_stage, six_inch_stage_ext, pocket,
  rhythm_achieved, plaster_dust, win_sting, level_up, game_over,
  band_spud_nothin, band_they_came_from_the_sky, band_hunger, band_red_star_vanguard, band_eclipse_of_liberation, band_monsters,
  blue_line, dollar_bin,
  ch02_belt, ch02_barn, ch02_parking, ch02_broke_orbit,
  ch03_dock, ch03_library, ch03_stacks, ch03_rat_fight, ch03_alibi_set, ch03_great_tuber,
  ch03_yachts, ch03_service, ch03_keynote, ch03_sticky_case, battle_138, win_sting_138, win_sting_open, win_sting_last, band_eclipse_of_liberation_138,
  ch04_strip, ch04_bajonka, ch04_backstage, ch04_bring_it_back, ch04_main_stage, ch04_quantized, band_monsters_138, ch04_lot,
  ch06_tuning, ch06_one_chord, ch06_resolve,
  ch07_newsreel, ch07_field, ch07_armory, ch07_four_notes, ch07_repo, ch07_dirge,
  ch08_dirge, ch08_core_battle, ch08_duel, ch08_travel, ch08_vfw, ch08_vfw_set,
  ch09_boulevard, ch09_under, ch09_mall_battle, ch09_basements, ch09_house, ch09_four_headliners,
  ch09_travel, ch09_hold, ch09_ribbon, ch09_dad, ch09_beam, ch09_rescue,
  eight_fifty_one,
});

export const ALIASES = Object.freeze({
  pod_bay: 'dental_plan',
  podbay: 'dental_plan',
  freefall: 'flying_squirrel',
  apartment: 'unpaid_bills',
  signal: 'ask_the_universe',
  garage: 'northern_garage',
  hub: 'west_bank',
  coffee: 'normal_music',
  rehearsal_brian: 'normal_music',
  citysound: 'sticker_hallway',
  audition: 'four_dollars',
  palmers: 'six_inch_stage',
  palmers_set: 'pocket',
  the_set: 'pocket',
  eternity: 'rhythm_achieved',
  rubble: 'plaster_dust',
  victory: 'win_sting',
  gameover: 'game_over',
  snow_night: 'snow', // DESIGN.md's night hub; the same cue until a neon-pad variant exists
  battle_noise: 'battle',
});

export default SONGS;
