import { escapeHtml, productPath, site } from './lib/business-catalog.mjs'
import { products } from './lib/commerce-db.mjs'
import { commerceConfig } from './lib/commerce-stripe.mjs'
import { storefrontListings } from './lib/storefront-listings.mjs'

export function shoppingFeedXml(stock) {
  const bySku = new Map(stock.map(product => [product.sku, product]))
  const items = storefrontListings.flatMap(({ slug, details, storefrontProduct }) => {
    const product = bySku.get(details.sku)
    if (!product?.active || storefrontProduct.components || !Number.isInteger(product.stock) || product.stock < 0 ||
      !Number.isSafeInteger(product.unitPriceCents) || product.unitPriceCents <= 0) return []
    const attributes = {
      id: product.sku, title: details.name, description: details.description,
      link: site + productPath(slug), image_link: site + details.image,
      availability: product.stock > 0 ? 'in_stock' : 'out_of_stock',
      price: (product.unitPriceCents / 100).toFixed(2) + ' USD',
      condition: 'new', brand: 'Pezzy',
    }
    return ['<item>' + Object.entries(attributes).map(([key, value]) =>
      `<g:${key}>${escapeHtml(value)}</g:${key}>`).join('') + '</item>']
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>Nomadic Paws</title><link>${site}</link><description>Nomadic Paws pet products</description>
${items.join('\n')}
</channel></rss>`
}

export async function feedResponse(request, readProducts = products, env = process.env) {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  const hostname = new URL(request.url).hostname
  const production = hostname === new URL(site).hostname
  if (!production && !/^deploy-preview-\d+--nomadicpaws\.netlify\.app$/.test(hostname)) return new Response(null, { status: 404 })
  if (production && env.SHOPPING_FEED_ENABLED !== 'true') return new Response(null, { status: 404 })
  const headers = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' }
  if (!production) headers['X-Robots-Tag'] = 'noindex'
  try {
    if (production && commerceConfig(env).mode !== 'live') throw new Error('Live checkout is not enabled.')
    const xml = shoppingFeedXml(await readProducts())
    return new Response(request.method === 'HEAD' ? null : xml, { headers })
  } catch {
    return new Response('Product data temporarily unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}

export default request => feedResponse(request)
export const config = { path: '/feeds/products.xml' }
