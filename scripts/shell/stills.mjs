/**
 * How the hero stands in each picture of an ending, and what is laid over it. Turns in radians; lengths in units of the
 * figure (2.5 cm); `over` in shares of the picture. The right two fifths stay dark: the figures of the match stand there.
 */
export const STILLS = {
  'numerics-won': {
    at: [-46, -2, 0], yaw: 0.36, eye: [0, -18, 238], look: [0, 0, 0],
    pose: { hips: [0, 0, 0], chest: [-0.08, -0.12, 0], head: [-0.06, 0.12, 0], armL: [-0.1, 0, 0.16], foreL: [-0.5, 0, 0.2], clawA: [0, 0, 0.2], clawB: [0, 0, -0.2], armR: [-0.5, 0, -0.55], foreR: [-1.0, 0, -0.75], boomL: [-0.1, 0, -0.1], jibL: [0.1, 0.2, 0], bank: [0.1, 0.2, 0], boomR: [0, 0, 0.12], jibR: [0.1, -0.2, 0] },
    key: [-0.75, 0.55, 0.45], keyColor: [2.5, 2.35, 2.1], rimA: [0.75, 0.35, -0.7], rimAColor: [4.6, 2.3, 0.85], rimB: [-0.9, 0.2, -0.5], rimBColor: [2.4, 1.1, 0.4], fillColor: [0.2, 0.27, 0.36], sky: [0.16, 0.17, 0.2], ground: [0.1, 0.06, 0.035], glow: 0.95,
    over: [
      ['radial', [0.2, 0.36, 0, 0, 0.36], [[0, 'rgba(255,130,40,.16)'], [1, 'rgba(255,130,40,0)']]],
      ['linear', [0, 0.72, 0, 1], [[0, 'rgba(13,12,12,0)'], [1, 'rgba(13,12,12,.82)']]],
      ['linear', [0.42, 0, 0.74, 0], [[0, 'rgba(10,12,15,0)'], [1, 'rgba(10,12,15,.6)']]],
    ],
  },
  'numerics-lost': {
    at: [-46, -12, 0], yaw: 0.55, eye: [0, 2, 238], look: [0, -2, 0],
    pose: { hips: [0.16, 0, 0.05], chest: [0.3, 0.1, 0.1], head: [0.36, 0.1, 0.14], armL: [-0.36, 0, -0.02], foreL: [-0.2, 0, -0.1], clawA: [0, 0, -0.1], clawB: [0, 0, 0.1], armR: [-0.42, 0, 0.0], foreR: [-0.05, 0, 0.06], boomL: [0.5, 0, -0.9], jibL: [0.7, 0, -0.5], bank: [0.5, 0, 0], boomR: [0.25, 0, 0.2], jibR: [1.1, 0, 0.2] },
    key: [-0.6, 0.75, 0.2], keyColor: [1.5, 1.75, 2.0], rimA: [0.8, 0.1, -0.55], rimAColor: [3.4, 0.75, 0.2], rimB: [-0.85, 0.45, -0.5], rimBColor: [0.8, 1.05, 1.3], fillColor: [0.07, 0.08, 0.1], sky: [0.07, 0.09, 0.11], ground: [0.09, 0.03, 0.015], glow: 0.07,
    over: [
      ['linear', [0, 0.62, 0, 1], [[0, 'rgba(14,12,12,0)'], [1, 'rgba(12,10,10,.92)']]],
      ['linear', [0.42, 0, 0.74, 0], [[0, 'rgba(9,10,12,0)'], [1, 'rgba(9,10,12,.6)']]],
    ],
  },
};
