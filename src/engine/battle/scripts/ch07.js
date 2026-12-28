// Chapter 7's scripted battles (docs/chapters/CH07_DESIGN.md "Battles"). Keyed by encounter `script`. Pure module.
//
//   ch07_first_drone   three Salvage Drones, and what is where RIFF was

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

function ch07_first_drone() {
  return {
    onStart(m) {
      m.toast('No guitar. TERMS is where RIFF was. More words hit harder and cost more Breath.', TIP);
    },
  };
}

export const CH07_SCRIPTS = { ch07_first_drone };
export default CH07_SCRIPTS;
