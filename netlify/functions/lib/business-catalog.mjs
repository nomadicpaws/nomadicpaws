import { getDatabase } from '@netlify/database'

export const site = 'https://nomadicpaws.co'
const visible = 'approved_at IS NOT NULL AND publish_at <= now() AND archived_at IS NULL'

export async function publicProducts(slug, db = getDatabase().pool) {
  const result = slug
    ? await db.query(`SELECT slug, details, publish_at FROM business_products WHERE ${visible} AND slug=$1`, [slug])
    : await db.query(`SELECT slug, details, publish_at FROM business_products WHERE ${visible} ORDER BY slug`)
  return result.rows
}

export const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
export const productPath = slug => `/products/${encodeURIComponent(slug)}`
const e = escapeHtml

function page(title, description, path, body, image = '', data = [], shopping = false) {
  const canonical = site + path
  const jsonLd = data.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replaceAll('<', '\\u003c')}</script>` : ''
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="description" content="${e(description)}">
<link rel="canonical" href="${e(canonical)}"><link rel="stylesheet" href="/admin/business/business.css">
${shopping ? '<link rel="stylesheet" href="/css/store-cart.css"><script defer src="/js/store-cart.js"></script>' : ''}
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(canonical)}"><meta property="og:type" content="website">
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(description)}">
${image ? `<meta property="og:image" content="${e(site + image)}">` : ''}${jsonLd}
</head><body><header><nav aria-label="Site"><a href="/">Nomadic Paws</a> <a href="/cheetos-store/">Shop</a> <a href="/trail-journal">Trail Journal</a></nav></header>
<main>${body}</main></body></html>`
}

export function renderCatalog(rows) {
  const groups = Map.groupBy(rows, row => row.details.category)
  const sections = [...groups].map(([category, products]) => `<section><h2>${e(category)}</h2><ul>${products.map(({ slug, details }) =>
    `<li><a href="${productPath(slug)}">${e(details.name)}</a></li>`).join('')}</ul></section>`).join('')
  return page('Product Catalog | Nomadic Paws', 'Explore Nomadic Paws products for life with pets at home and on the trail.', '/products/', `<h1>Product Catalog</h1>${sections || '<p>Explore our current selection in <a href="/cheetos-store/">Cheeto’s Store</a>.</p>'}`)
}

export function renderProduct({ slug, details: p }, variants = []) {
  const path = productPath(slug)
  const offer = { '@type': 'Offer', priceCurrency: 'USD', price: p.price, availability: 'https://schema.org/' + p.availability, url: site + path }
  const offers = variants.length ? variants.map(variant => ({ ...offer, price: (variant.unitPriceCents / 100).toFixed(2), sku: variant.sku,
    availability: 'https://schema.org/' + (variant.stock > 0 ? 'InStock' : 'OutOfStock') })) : offer
  const images = [{ image: p.image, alt: p.alt }, ...(p.gallery || [])]
  const item = { '@type': 'Product', name: p.name, description: p.description, image: images.map(({ image }) => site + image), sku: p.sku, offers }
  const breadcrumbs = { '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], ['Products', '/products/'], [p.name, path]].map(([name, url], index) => ({ '@type': 'ListItem', position: index + 1, name, item: site + url })) }
  const availability = { InStock: 'In stock', OutOfStock: 'Out of stock', PreOrder: 'Preorder' }[p.availability]
  const shopping = variants.length > 0
  const choices = shopping ? `<h2>${variants.length > 1 ? 'Choose a variant' : 'Purchase options'}</h2><ul>${variants.map(variant => `<li>${e(variant.name)} · $${(variant.unitPriceCents / 100).toFixed(2)}
<button type="button" data-item-id="${e(variant.id)}" aria-label="Add ${e(variant.name)} to your pack" aria-disabled="true" disabled>Checking availability…</button></li>`).join('')}</ul>
<button class="np-checkout" type="button">View your pack (<span class="np-items-count">0</span>)</button>` : ''
  return page(p.seoTitle, p.seoDescription, path, `<nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/products/">Products</a></nav>
<h1>${e(p.name)}</h1><div class="product"><div>${images.map(({ image, alt }) => `<img src="${e(image)}" alt="${e(alt)}">`).join('')}</div><div>
<p>${e(p.category)}</p>${shopping ? '' : `<p>$${e(p.price)} · ${e(availability)}</p>`}<p class="copy">${e(p.description)}</p>${choices}
<h2>Shipping</h2><p class="copy">${e(p.shipping)}</p>
${p.journal ? `<h2>From the Trail Journal</h2><p><a href="${e(p.journal.path)}">${e(p.journal.title)}</a></p>` : ''}
<p><a href="/cheetos-store/">Visit Cheeto’s Store</a></p></div></div>`, p.image, [item, breadcrumbs], shopping)
}
