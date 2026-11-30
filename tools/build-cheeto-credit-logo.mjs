import sharp from "sharp";

const size = 1254;
const lensSize = 590;
const lensLeft = 333;
const lensTop = 315;

const portrait = await sharp("images/home-hero-cheeto-optimized.jpg")
  .extract({ left: 575, top: 145, width: 300, height: 300 })
  .resize(lensSize, lensSize, { fit: "cover" })
  .composite([
    {
      input: Buffer.from(
        `<svg width="${lensSize}" height="${lensSize}"><circle cx="295" cy="295" r="286" fill="white"/></svg>`,
      ),
      blend: "dest-in",
    },
  ])
  .png()
  .toBuffer();

const lensCutout = Buffer.from(
  `<svg width="${size}" height="${size}"><circle cx="628" cy="610" r="287" fill="white"/></svg>`,
);

const cameraFrame = await sharp("native-app/assets/cheeto-camera-frame.png")
  .resize(size, size)
  .composite([{ input: lensCutout, blend: "dest-out" }])
  .png()
  .toBuffer();

await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    { input: portrait, left: lensLeft, top: lensTop },
    { input: cameraFrame, left: 0, top: 0 },
  ])
  .png()
  .toFile("native-app/assets/cheeto-camera-photo.png");

