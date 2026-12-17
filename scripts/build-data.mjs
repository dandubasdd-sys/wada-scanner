// Builds src/data/colours.json and src/data/combos.json from the vendored dataset.
// Lab is recomputed with the app's own sRGB -> Lab (D65) conversion so camera and dataset share one pipeline.
import { readFileSync, writeFileSync } from 'node:fs';

const src = JSON.parse(readFileSync(new URL('../data/source/colors.json', import.meta.url), 'utf8'));

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
function hexToLab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(lin);
  const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  const Z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b;
  const fx = f(X / 0.95047), fy = f(Y / 1.0), fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)].map((v) => Math.round(v * 1000) / 1000);
}

const colours = src.map((c, i) => ({ id: i, name: c.name, hex: c.hex.toLowerCase(), lab: hexToLab(c.hex) }));
const combos = new Map();
src.forEach((c, i) => c.combinations.forEach((k) => { if (!combos.has(k)) combos.set(k, []); combos.get(k).push(i); }));
const comboList = [...combos.entries()].sort((a, b) => a[0] - b[0]).map(([id, colourIds]) => ({ id, colourIds }));

const errors = [];
if (colours.length !== 159) errors.push(`expected 159 colours, got ${colours.length}`);
if (comboList.length !== 348) errors.push(`expected 348 combinations, got ${comboList.length}`);
comboList.forEach((c, i) => {
  if (c.id !== i + 1) errors.push(`combination ids not 1..348 at ${c.id}`);
  if (c.colourIds.length < 2 || c.colourIds.length > 4) errors.push(`combination ${c.id} has ${c.colourIds.length} colours`);
  c.colourIds.forEach((id) => { if (!colours[id]) errors.push(`combination ${c.id} has unknown colour ${id}`); });
});
if (errors.length) { console.error('Dataset check failed:\n' + errors.join('\n')); process.exit(1); }

writeFileSync(new URL('../src/data/colours.json', import.meta.url), JSON.stringify(colours));
writeFileSync(new URL('../src/data/combos.json', import.meta.url), JSON.stringify(comboList));
console.log(`Built ${colours.length} colours and ${comboList.length} combinations.`);
