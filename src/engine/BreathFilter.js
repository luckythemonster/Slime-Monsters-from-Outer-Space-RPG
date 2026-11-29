// Breathing matter (docs/DESIGN.md "Interact hints"): the tell on an object that has a sprite of its own.
// Everything that matters is slime underneath. Where CONFIRM would do something, the matter goes soft:
//   breath  rows of the sprite slide left and right by whole pixels, a slow SNES-style wave
//   seams   a 1 px halo outside the outline, palette-cycling through the neon colors of tools/palettes.md
// It is a Phaser 4 internal filter, so it works in the sprite's own pixels and stays on the pixel grid at
// any zoom. No blending: every output pixel is either the sprite's own or one palette color.
import Phaser from 'phaser';

const NODE = 'FilterBreath';

/** pink, pink_light, cyan, green, yellow, orange (tools/palettes.md). */
const SEAM_COLORS = ['#ff5fd2', '#ff9ae6', '#40e0f0', '#39ff8a', '#f8d820', '#e88830'];
/** One palette step every 350 ms: any one pixel changes under 3 times a second. Never a strobe. */
export const SEAM_STEP_MS = 350;

const frag = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 resolution;
uniform float uTime;        // seconds
uniform float uIntensity;   // 0..1
uniform float uStep;        // palette step index, whole number
uniform vec3 uSeam0;
uniform vec3 uSeam1;
uniform vec3 uSeam2;
uniform vec3 uSeam3;
uniform vec3 uSeam4;
uniform vec3 uSeam5;
varying vec2 outTexCoord;

float alphaAt(vec2 px) {
  if (px.x < 0.0 || px.y < 0.0 || px.x >= resolution.x || px.y >= resolution.y) return 0.0;
  return texture2D(uMainSampler, (px + 0.5) / resolution).a;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 px = floor(outTexCoord * resolution);

  // Breath: each row shifts by a whole pixel, at most 1, more often the nearer the player is.
  float wave = sin(px.y * 0.9 + uTime * 2.6) * sin(px.y * 0.37 - uTime * 1.1);
  float shift = floor(wave * uIntensity * 1.6 + 0.5);
  shift = clamp(shift, -1.0, 1.0);
  vec2 src = px - vec2(shift, 0.0);

  vec4 base = texture2D(uMainSampler, (src + 0.5) / resolution);
  if (src.x < 0.0 || src.x >= resolution.x) base = vec4(0.0);

  if (base.a > 0.0) { gl_FragColor = base; return; }

  // Seams: an empty pixel next to the sprite is halo. How much of the halo lights scales with intensity.
  float n = alphaAt(src + vec2(1.0, 0.0)) + alphaAt(src - vec2(1.0, 0.0))
          + alphaAt(src + vec2(0.0, 1.0)) + alphaAt(src - vec2(0.0, 1.0));
  if (n <= 0.0 || hash(px + floor(uTime * 0.5)) > uIntensity) { gl_FragColor = vec4(0.0); return; }

  float idx = mod(uStep + floor((px.x + px.y) / 3.0), 6.0);
  vec3 c = uSeam0;
  if (idx >= 0.5) c = uSeam1;
  if (idx >= 1.5) c = uSeam2;
  if (idx >= 2.5) c = uSeam3;
  if (idx >= 3.5) c = uSeam4;
  if (idx >= 4.5) c = uSeam5;
  gl_FragColor = vec4(c, 1.0);
}
`;

function rgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
}
const SEAM_RGB = SEAM_COLORS.map(rgb);

class FilterBreath extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager) { super(NODE, manager, null, frag); }

  setupUniforms(controller, drawingContext) {
    const pm = this.programManager;
    pm.setUniform('resolution', [drawingContext.width, drawingContext.height]);
    pm.setUniform('uTime', controller.time / 1000);
    pm.setUniform('uIntensity', controller.intensity);
    pm.setUniform('uStep', Math.floor(controller.time / SEAM_STEP_MS));
    SEAM_RGB.forEach((c, i) => pm.setUniform(`uSeam${i}`, c));
  }
}

/** The controller a sprite carries in `filters.internal`. The hints set `intensity` and `time` every frame. */
export class Breath extends Phaser.Filters.Controller {
  constructor(camera) {
    super(camera, NODE);
    this.intensity = 0;
    this.time = 0;
    this.setPaddingOverride(-1, -1, 1, 1); // room for the 1 px halo and the 1 px row shift
  }
}

/** True when this scene can draw the breath. Registers the render node on first use. */
export function canBreathe(scene) {
  const renderer = scene.sys.game.renderer;
  if (!renderer || renderer.type !== Phaser.WEBGL || !renderer.renderNodes) return false;
  if (!renderer.renderNodes.hasNode(NODE)) renderer.renderNodes.addNodeConstructor(NODE, FilterBreath);
  return true;
}
