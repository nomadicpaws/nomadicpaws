import { getDatabase } from '@netlify/database'

const visible = `p.approved_at IS NOT NULL AND p.publish_at <= now()
  AND p.archived_at IS NULL AND p.details->>'availability' = 'InStock'`

export async function sellableVariants(db = getDatabase().pool, slug = null) {
  const { rows } = await db.query(`SELECT v.*, p.details, i.on_hand, i.reserved
    FROM business_variants v JOIN business_products p ON p.slug=v.product_slug
    JOIN commerce_inventory i ON i.sku=v.sku WHERE ${visible} AND ($1::text IS NULL OR p.slug=$1)
    ORDER BY v.product_slug,v.position`, [slug])
  return rows.map(v => ({
    sku: v.sku, id: v.sku, productSlug: v.product_slug, active: true,
    name: v.label === 'Standard' ? v.details.name : `${v.details.name} · ${v.label}`,
    unitPriceCents: v.unit_price_cents, image: v.details.image,
    taxCode: v.details.taxCode, fulfillment: v.details.fulfillment,
    stock: v.on_hand - v.reserved,
  }))
}

export async function lockSellableVariants(db, items) {
  const variants = items.filter(item => item.productSlug)
  if (!variants.length) return true
  const { rows } = await db.query(`SELECT v.sku,v.unit_price_cents FROM business_variants v
    JOIN business_products p ON p.slug=v.product_slug WHERE ${visible} AND v.sku=ANY($1::text[])
    ORDER BY p.slug,v.sku FOR SHARE OF p`, [variants.map(item => item.sku)])
  return variants.every(item => rows.some(row => row.sku === item.sku && row.unit_price_cents === item.unitPriceCents))
}
