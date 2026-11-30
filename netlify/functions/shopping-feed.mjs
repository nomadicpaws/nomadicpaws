import { commerceConfig } from './lib/commerce-stripe.mjs'
import { PEZZY_PRODUCT_SLUGS } from './lib/pezzy-product-pages.mjs'

const site = 'https://nomadicpaws.co'
const escapeXml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')

export function shoppingFeedXml(stock) {
  const items = stock.flatMap(product => {
    const slug = product.id === 'pezzy-devil-fish-strips-preorder' ? 'pezzy-devil-fish-strips' : product.id
    if (!PEZZY_PRODUCT_SLUGS.includes(slug) || !product.active || !Number.isInteger(product.stock) || product.stock < 0 ||
        !Number.isSafeInteger(product.unitPriceCents) || product.unitPriceCents <= 0) return []
    const attributes = {
      id: product.sku,
      title: product.name,
      description: `${product.name} are single-ingredient treats for dogs and cats.`,
      link: site + '/products/' + slug,
      image_link: site + product.image,
      availability: product.stock > 0 ? 'in_stock' : 'out_of_stock',
      price: (product.unitPriceCents / 100).toFixed(2) + ' USD',
      condition: 'new',
      brand: 'Pezzy',
    }
    return ['<item>' + Object.entries(attributes).map(([key, value]) =>
      `<g:${key}>${escapeXml(value)}</g:${key}>`).join('') + '</item>']
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>Nomadic Paws</title><link>${site}</link><description>Nomadic Paws pet treats</description>
${items.join('\n')}
</channel></rss>`
}

export async function feedResponse(request, readProducts = async () => (await import('./lib/commerce-db.mjs')).products(), env = process.env) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  if (new URL(request.url).origin !== site || env.SHOPPING_FEED_ENABLED !== 'true') return new Response(null, { status: 404 })
  const headers = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' }
  try {
    if (commerceConfig(env).mode !== 'live') throw new Error('Live checkout is unavailable.')
    const xml = shoppingFeedXml(await readProducts())
    return new Response(request.method === 'HEAD' ? null : xml, { headers })
  } catch {
    return new Response('Product data temporarily unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}

export default request => feedResponse(request)
export const config = { path: '/feeds/products.xml' }
