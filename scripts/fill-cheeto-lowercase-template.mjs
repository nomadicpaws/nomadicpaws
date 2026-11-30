import sharp from "sharp";

const sourcePath = "artifacts/font-library/Cheeto-Kitty-Lowercase-Redraw-v2.png";
const templatePath = "artifacts/font-library/calligraphr-template/Cheeto-Kitty-Lowercase-Template.png";
const outputPath = "artifacts/font-library/calligraphr-template/Cheeto-Kitty-Lowercase-Filled-v2.png";

const alphabet = "abcdefghijklmnopqrstuvwxyz";
// Hand-checked crop windows keep wide flourishes and the i/j dots together
// without borrowing pixels from the neighboring letter.
const sourceBoxes = {
  a: [45, 170, 185, 175], b: [235, 95, 180, 255], c: [420, 175, 150, 170],
  d: [580, 95, 175, 255], e: [750, 180, 150, 165], f: [910, 100, 145, 245],
  g: [1055, 175, 165, 220], h: [1225, 105, 190, 240], i: [1440, 110, 110, 235],
  j: [1575, 110, 150, 285],
  k: [35, 390, 200, 225], l: [255, 390, 125, 225], m: [380, 460, 240, 155],
  n: [630, 455, 200, 160], o: [835, 450, 175, 165], p: [1015, 450, 180, 200],
  q: [1190, 445, 195, 200], r: [1390, 455, 180, 165], s: [1560, 450, 165, 165],
  t: [145, 640, 175, 205], u: [315, 685, 205, 160], v: [520, 680, 175, 165],
  w: [690, 675, 245, 170], x: [950, 675, 205, 175], y: [1165, 675, 205, 205],
  z: [1380, 675, 220, 170],
};
const templateRows = [
  { letters: "abcdef", top: 130 },
  { letters: "ghijkl", top: 388 },
  { letters: "mnopqrst", top: 646 },
  { letters: "uvwxyz", top: 904 },
];
const ascenders = new Set("bdfhklt");
const descenders = new Set("gjpqy");

const sourceMeta = await sharp(sourcePath).metadata();
const sourceWidth = sourceMeta.width;
const sourceBuffer = await sharp(sourcePath).removeAlpha().raw().toBuffer();

function glyphBounds(left, top, width, height) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = ((top + y) * sourceWidth + left + x) * 3;
      const r = sourceBuffer[offset];
      const g = sourceBuffer[offset + 1];
      const b = sourceBuffer[offset + 2];
      if (r < 190 && g < 130 && b < 105) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX < 0) throw new Error(`No glyph found in source region ${left},${top},${width},${height}`);
  return { left: left + minX, top: top + minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

const sourceGlyphs = new Map();
for (const [letter, [left, top, width, height]] of Object.entries(sourceBoxes)) {
  sourceGlyphs.set(letter, glyphBounds(left, top, width, height));
}

const composites = [];
const cellLeft = 33;
const cellWidth = 201;
for (const row of templateRows) {
  for (const [index, letter] of [...row.letters].entries()) {
    const bounds = sourceGlyphs.get(letter);
    if (!bounds) throw new Error(`Missing source glyph ${letter}`);
    const targetHeight = ascenders.has(letter) ? 142 : descenders.has(letter) ? 132 : 102;
    const glyph = await sharp(sourcePath)
      .extract(bounds)
      .grayscale()
      .threshold(218)
      .resize({ height: targetHeight, width: 154, fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer({ resolveWithObject: true });
    const targetLeft = Math.round(cellLeft + index * cellWidth + (cellWidth - glyph.info.width) / 2);
    const baseline = row.top + 211;
    const targetTop = descenders.has(letter)
      ? baseline - Math.round(glyph.info.height * 0.72)
      : baseline - glyph.info.height;
    composites.push({ input: glyph.data, left: targetLeft, top: targetTop });
  }
}

if ([...sourceGlyphs.keys()].sort().join("") !== alphabet) {
  throw new Error("The source proof did not contain the exact lowercase alphabet.");
}

await sharp(templatePath).composite(composites).png().toFile(outputPath);
console.log(outputPath);
