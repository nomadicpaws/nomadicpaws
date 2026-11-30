import { publicProducts, renderCatalog, renderProduct, productPath } from './lib/business-catalog.mjs'
import { sellableVariants } from './lib/business-variants.mjs'

export async function catalogResponse(request, readProducts = publicProducts) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  const url = new URL(request.url)
  const pathname = url.pathname
  const slug = pathname.split('/')[2]
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  if (url.hostname !== 'nomadicpaws.co') headers['X-Robots-Tag'] = 'noindex'
  const respond = (body, status) => new Response(request.method === 'HEAD' ? null : body, { status, headers })
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return respond('Product not found.', 404)
  try {
    const rows = await readProducts(slug)
    if (slug && !rows.length) return respond('Product not found.', 404)
    const canonical = slug ? productPath(slug) : '/products/'
    if (pathname !== canonical) return Response.redirect(new URL(canonical, url), 301)
    const variants = slug && process.env.BUSINESS_COMMERCE_ENABLED === 'true'
      ? await sellableVariants(undefined, slug) : []
    return respond(slug ? renderProduct(rows[0], variants) : renderCatalog(rows), 200)
  } catch (error) {
    console.error('Product catalog unavailable', error.code || error.name)
    headers['Cache-Control'] = 'no-store'
    return respond('Product catalog temporarily unavailable.', 503)
  }
}

export default request => catalogResponse(request)

export const config = { path: ['/products', '/products/:slug'] }
