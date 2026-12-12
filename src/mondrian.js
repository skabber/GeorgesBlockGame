/**
 * Generates a Piet Mondrian-style painting – white fields divided by black lines with a
 * few red, blue and yellow rectangles – as an SVG data URL for use as a CSS background.
 * Every call produces a new composition.
 */

const INK = '#141414';
const RED = '#d8392b';
const BLUE = '#2b5bb5';
const YELLOW = '#f7c826';
const WHITE = '#f5f2ea';
/** How often a rectangle is split at each depth (index), so subdivision thins out quickly. */
const SPLIT_CHANCE = [1, 1, 0.92, 0.78, 0.6, 0.4];
/** Cut positions: mostly well off-centre, because Mondrian's rectangles are strikingly unequal. */
const CUTS = [0.28, 0.33, 0.38, 0.5, 0.62, 0.67, 0.72];
/** Fields are white most of the time, otherwise one of the primaries. */
const FIELDS = [RED, RED, BLUE, BLUE, YELLOW, YELLOW, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function subdivide(rect, depth, leaves) {
  const { x, y, w, h } = rect;
  const tooSmall = Math.min(w, h) < 0.09;
  if (depth >= SPLIT_CHANCE.length || tooSmall || Math.random() > SPLIT_CHANCE[depth]) {
    leaves.push(rect);
    return;
  }
  // Cut the longer side most of the time.
  const cutVertical = w > h ? Math.random() < 0.85 : Math.random() < 0.15;
  const t = pick(CUTS);
  if (cutVertical) {
    subdivide({ x, y, w: w * t, h }, depth + 1, leaves);
    subdivide({ x: x + w * t, y, w: w * (1 - t), h }, depth + 1, leaves);
  } else {
    subdivide({ x, y, w, h: h * t }, depth + 1, leaves);
    subdivide({ x, y: y + h * t, w, h: h * (1 - t) }, depth + 1, leaves);
  }
}

function paint(leaves) {
  for (const leaf of leaves) leaf.color = pick(FIELDS);
  // Make sure each primary appears at least once, on a reasonably large field.
  const available = leaves.filter((leaf) => leaf.w * leaf.h > 0.04);
  for (const color of [RED, BLUE, YELLOW]) {
    if (leaves.some((leaf) => leaf.color === color)) continue;
    const candidates = available.length ? available : leaves;
    const index = Math.floor(Math.random() * candidates.length);
    candidates.splice(index, 1)[0].color = color;
  }
}

/** Returns a data: URL of an SVG painting with the given pixel size (it scales to any screen). */
export function mondrianDataUrl(width = 1600, height = 1000) {
  const leaves = [];
  subdivide({ x: 0, y: 0, w: 1, h: 1 }, 0, leaves);
  paint(leaves);

  // Line thickness relative to the canvas, like the bars in Mondrian's work.
  const line = Math.round(Math.min(width, height) * 0.018);
  const parts = [`<rect width="${width}" height="${height}" fill="${INK}"/>`];
  // Fields are inset by half a line, so the black behind shows through as the bars between them.
  for (const leaf of leaves) {
    parts.push(
      `<rect x="${(leaf.x * width + line / 2).toFixed(1)}" y="${(leaf.y * height + line / 2).toFixed(1)}"` +
        ` width="${(leaf.w * width - line).toFixed(1)}" height="${(leaf.h * height - line).toFixed(1)}" fill="${leaf.color}"/>`,
    );
  }
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="none" stroke="${INK}" stroke-width="${line}"/>`);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">` +
    `${parts.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
