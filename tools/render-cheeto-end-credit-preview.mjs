import sharp from "sharp";

const width = 1080;
const height = 1920;
const background = await sharp({
  create: { width, height, channels: 4, background: "#3f352a" },
}).png().toBuffer();

const layout = Buffer.from(`
  <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="1080" height="1920" fill="#3f352a"/>
    <text x="540" y="790" text-anchor="middle" fill="#fff4df"
      font-family="Arial, sans-serif" font-size="48" font-weight="900" letter-spacing="7">NOMADIC PAWS</text>
    <text x="540" y="866" text-anchor="middle" fill="#f3c7a8"
      font-family="Georgia, serif" font-size="38" font-style="italic">Adventure Together</text>
    <rect x="410" y="910" width="260" height="3" rx="2" fill="#c1734b"/>
    <text x="540" y="978" text-anchor="middle" fill="#fff4df"
      font-family="Arial, sans-serif" font-size="31" font-weight="700">🐾  @nomadicpawstv</text>
    <rect x="405" y="1040" width="270" height="54" rx="27" fill="#c1734b"/>
    <text x="540" y="1075" text-anchor="middle" fill="#fff4df"
      font-family="Arial, sans-serif" font-size="20" font-weight="900" letter-spacing="3">CHEETO APPROVED</text>
  </svg>
`);

const logo = await sharp("native-app/assets/cheeto-camera-photo.png")
  .resize(180, 180, { fit: "contain" })
  .png()
  .toBuffer();

await sharp(background)
  .composite([
    { input: layout, left: 0, top: 0 },
    { input: logo, left: 450, top: 480 },
  ])
  .png()
  .toFile("artifacts/cheeto-ending-credit-preview.png");

