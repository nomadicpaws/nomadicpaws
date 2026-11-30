import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PEZZY_PRODUCT_SLUGS } from '../netlify/functions/lib/pezzy-product-pages.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const origin = 'https://nomadicpaws.co'
const store = await readFile(join(root, 'Cheetos-store', 'index.html'), 'utf8')
const schemaPattern = /<script type="application\/ld\+json">\s*([\s\S]*?)<\/script>/
const catalog = JSON.parse(store.match(schemaPattern)[1]).itemListElement
const sectionPattern = /<header class="np-store-hero">[\s\S]*?(?=<p class="np-treats-grid-label"><a href="\/shipping-returns\/"|<section class="np-review-section")/
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

for (const slug of PEZZY_PRODUCT_SLUGS) {
  const id = slug.slice('pezzy-'.length)
  const url = origin + '/products/' + slug
  const product = catalog.find(item => item.offers.url.endsWith('#' + id))
  const start = store.indexOf('<div class="np-treat-card" id="' + id + '">')
  const end = store.indexOf('<div class="np-treat-card', start + 1)
  if (!product || start < 0 || end < 0) throw new Error('Missing storefront card or metadata for ' + slug)
  const card = store.slice(start, end)
    .replace(/<!--[^]*?-->\s*$/, '')
    .replace(/<a class="(np-treat-hero [^"]+)"[^>]*>(\s*<img[^>]+>\s*)<\/a>/, '<div class="$1">$2</div>')
    .replace(/<h3 class="np-treat-name">([^<]+)<\/h3>/, '<h1 class="np-treat-name">$1</h1>')
  const title = escape(product.name + ' | Nomadic Paws')
  const description = escape(product.description)
  const offer = { ...product.offers, url }
  // Stock is checked by the shared cart at runtime.
  delete offer.availability
  const structuredData = JSON.stringify({ '@context': 'https://schema.org', ...product, offers: offer }).replaceAll('<', '\\u003c')
  const page = store
    .replace(/<title>[^<]+<\/title>/, '<title>' + title + '</title>')
    .replace(/(<link rel="canonical" href=")[^"]+/, '$1' + url)
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]+/g, '$1' + description)
    .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]+/g, '$1' + title)
    .replace(/(<meta property="og:url" content=")[^"]+/, '$1' + url)
    .replace(/(<meta (?:name|property)="(?:og:image|twitter:image)" content=")[^"]+/g, '$1' + product.image)
    .replace(schemaPattern, () => '<script type="application/ld+json">' + structuredData + '</script>')
    .replace(sectionPattern, () => `<section class="np-treats-section">
      <div class="np-treats-grid" style="grid-template-columns:minmax(0,1fr);max-width:680px;margin-inline:auto">
        <a href="/cheetos-store/#${id}">← Back to Cheeto’s Store</a>
        ${card}
      </div>
      `)
  const directory = join(root, 'products', slug)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'index.html'), page)
}
