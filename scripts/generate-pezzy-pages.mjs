import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { PEZZY_PRODUCT_SLUGS } from '../netlify/functions/lib/pezzy-product-pages.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const origin = 'https://nomadicpaws.co'
const store = await readFile(join(root, 'Cheetos-store', 'index.html'), 'utf8')
const schemaPattern = /<script type="application\/ld\+json">\s*([\s\S]*?)<\/script>/
const catalog = JSON.parse(store.match(schemaPattern)[1]).itemListElement
const sectionPattern = /<header class="np-store-hero">[\s\S]*?(?=<section class="np-review-section")/
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const sharp = createRequire(import.meta.url)('sharp')
const featureImages = 'images/products/feature'
await mkdir(join(root, featureImages), { recursive: true })

async function featureSlide(image, slug, index) {
  const src = image.match(/\bsrc="([^"]+)"/)[1]
  const alt = image.match(/\balt="([^"]*)"/)[1]
  const input = sharp(join(root, src.slice(1))).autoOrient()
  const variants = await Promise.all([640, 1200].map(async width => {
    const path = `${featureImages}/${slug}-${index + 1}-${width}.webp`
    const result = await input.clone().resize({ width, withoutEnlargement: true }).webp({ quality: 83 }).toFile(join(root, path))
    return { ...result, url: '/' + path }
  }))
  const [small, large] = variants
  const srcset = small.width === large.width ? '' : `${small.url} ${small.width}w, ${large.url} ${large.width}w`
  const packagePhoto = /class="(?:np-product-photo|np-treat-img np-treat-img--product)"/.test(image)
  return `<figure data-gallery-slide${packagePhoto ? ' class="np-feature-package"' : ''}${index ? ' hidden' : ''}><img alt="${alt}" width="${large.width}" height="${large.height}" sizes="(max-width: 1000px) calc(100vw - 2rem), 960px" ${index ? 'data-src' : 'src'}="${large.url}"${srcset ? ` ${index ? 'data-srcset' : 'srcset'}="${srcset}"` : ''}${index ? ' decoding="async"' : ' fetchpriority="high"'}></figure>`
}

for (const [index, slug] of PEZZY_PRODUCT_SLUGS.entries()) {
  const id = slug.slice('pezzy-'.length)
  const url = origin + '/products/' + slug
  const product = catalog.find(item => item.offers.url.endsWith('#' + id))
  const start = store.indexOf('<div class="np-treat-card" id="' + id + '">')
  const end = store.indexOf('<div class="np-treat-card', start + 1)
  if (!product || start < 0 || end < 0) throw new Error('Missing storefront card or metadata for ' + slug)
  const sourceCard = store.slice(start, end)
  const hero = sourceCard.match(/<a class="np-treat-hero [^"]+"[^>]*>\s*(<img[^>]+>)\s*<\/a>/)
  const photos = sourceCard.match(/<details class="np-product-detail">\s*<summary>Product photos[^<]*<\/summary>[\s\S]*?<\/details>/)
  if (!hero || !photos) throw new Error('Missing product photos for ' + slug)
  const slides = [hero[1], ...Array.from(photos[0].matchAll(/<img[^>]+>/g), match => match[0])]
  const uniqueSlides = slides.filter((slide, position) => {
    const src = slide.match(/\bsrc="([^"]+)"/)?.[1]
    return slides.findIndex(candidate => candidate.match(/\bsrc="([^"]+)"/)?.[1] === src) === position
  })
  const slideMarkup = await Promise.all(uniqueSlides.map((image, i) => featureSlide(image, slug, i)))
  const gallery = `<section class="np-feature-gallery" aria-label="Product photos" data-product-gallery>
    ${slideMarkup.join('')}
    <div class="np-feature-gallery-controls" data-gallery-controls hidden>
      <button type="button" data-gallery-step="-1" aria-label="Previous product photo">←</button>
      <span data-gallery-count aria-live="polite">1 / ${uniqueSlides.length}</span>
      <button type="button" data-gallery-step="1" aria-label="Next product photo">→</button>
    </div>
  </section>`
  const card = sourceCard
    .replace(/<!--[^]*?-->\s*$/, '')
    .replace(hero[0], gallery)
    .replace(photos[0], '')
    .replace(/<h3 class="np-treat-name">([^<]+)<\/h3>/, '<h1 class="np-treat-name">$1</h1>')
    .replace('<div class="np-product-accordions">', '<p class="np-feature-policy">Flat $5 U.S. shipping per order. <a href="/shipping-returns/">Shipping &amp; returns</a></p><div class="np-product-accordions">')
  const title = escape(product.name + ' | Nomadic Paws')
  const description = escape(product.description)
  const offer = { ...product.offers, url }
  // Stock is checked by the shared cart at runtime.
  delete offer.availability
  const structuredData = JSON.stringify({ '@context': 'https://schema.org', ...product, offers: offer }).replaceAll('<', '\\u003c')
  const next = PEZZY_PRODUCT_SLUGS[(index + 1) % PEZZY_PRODUCT_SLUGS.length]
  const nextName = catalog.find(item => item.offers.url.endsWith('#' + next.slice('pezzy-'.length))).name
  const page = store
    .replace('<body>', '<body class="np-product-feature">')
    .replace('</head>', '<link rel="stylesheet" href="/css/pezzy-feature.css"><script src="/js/product-gallery.js" defer></script></head>')
    .replace(/<title>[^<]+<\/title>/, '<title>' + title + '</title>')
    .replace(/(<link rel="canonical" href=")[^"]+/, '$1' + url)
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]+/g, '$1' + description)
    .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]+/g, '$1' + title)
    .replace(/(<meta property="og:url" content=")[^"]+/, '$1' + url)
    .replace(/(<meta (?:name|property)="(?:og:image|twitter:image)" content=")[^"]+/g, '$1' + product.image)
    .replace(schemaPattern, () => '<script type="application/ld+json">' + structuredData + '</script>')
    .replace(sectionPattern, () => `<section class="np-treats-section">
      <div class="np-feature-wrap">
        <nav class="np-feature-nav" aria-label="Product navigation">
          <a href="/cheetos-store/#${id}">← Back to Cheeto’s Store</a>
          <a href="/products/${next}">Next: ${escape(nextName)} →</a>
        </nav>
        ${card}
      </div>
      `)
  const directory = join(root, 'products', slug)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'index.html'), page)
}
