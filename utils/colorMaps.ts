import { ColorMapName } from '../types';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export const makeGradient = (modeName: ColorMapName, N: number): RGB[] => {
  let base: number[][];

  switch (modeName) {
    case 'sunset':
      base = [
        [40, 0, 70],
        [120, 0, 150],
        [200, 40, 120],
        [255, 120, 60],
        [255, 200, 0],
      ];
      break;

    case 'ocean':
      base = [
        [0, 5, 30],
        [0, 40, 100],
        [0, 120, 150],
        [80, 200, 220],
        [200, 240, 255],
      ];
      break;

    case 'rainbow':
      base = [
        [148, 0, 211],
        [75, 0, 130],
        [0, 0, 255],
        [0, 255, 0],
        [255, 255, 0],
        [255, 127, 0],
        [255, 0, 0],
      ];
      break;

    case 'turbo':
    default:
      base = [
        [34, 13, 87],
        [25, 55, 135],
        [31, 112, 180],
        [39, 169, 225],
        [151, 218, 90],
        [245, 253, 55],
        [245, 170, 35],
        [208, 48, 18],
      ];
      break;
  }

  // Normalize base to 0-1 for interpolation
  const baseNorm = base.map((c) => c.map((v) => v / 255.0));
  const m = baseNorm.length;
  const map: RGB[] = [];

  for (let i = 0; i < N; i++) {
    const x = i / (N - 1);
    const pos = x * (m - 1);
    let k = Math.floor(pos);
    let t = pos - k;

    if (k >= m - 1) {
      k = m - 2;
      t = 1.0;
    }

    const r = baseNorm[k][0] * (1 - t) + baseNorm[k + 1][0] * t;
    const g = baseNorm[k][1] * (1 - t) + baseNorm[k + 1][1] * t;
    const b = baseNorm[k][2] * (1 - t) + baseNorm[k + 1][2] * t;

    map.push({
      r: Math.min(Math.max(r * 255, 0), 255),
      g: Math.min(Math.max(g * 255, 0), 255),
      b: Math.min(Math.max(b * 255, 0), 255),
    });
  }

  return map;
};