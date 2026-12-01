import { randomUUID } from 'node:crypto'
import { getDatabase } from '@netlify/database'
import { adjustStock, transaction } from './lib/commerce-db.mjs'
import { CATALOG } from './lib/commerce-catalog.mjs'
import { contact, contactCsv, field, invalid, parseContacts, product, supplierProduct, revision, uuid } from './lib/business-input.mjs'
import { searchApolloDomain } from './lib/business-apollo.mjs'
import { exportRows, researchImport } from './lib/business-research.mjs'

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const json = (data, status = 200) => Response.json(data, { status, headers })
const stockedStorefront = CATALOG.filter(product => !product.components)

async function owner(request) {
  const origin = process.env.BUSINESS_IDENTITY_ORIGIN
  const ownerId = process.env.BUSINESS_ADMIN_USER_ID
  if (!origin || !ownerId) throw invalid('Business Center access has not been configured.', 503)
  const token = request.headers.get('Authorization')
  if (!token || !/^Bearer [\w.-]{20,4096}$/.test(token)) throw invalid('Sign in to the Business Center.', 401)
  const endpoint = new URL('/.netlify/identity/user', origin)
  if (endpoint.protocol !== 'https:') throw invalid('Business Center access has not been configured.', 503)
  const result = await fetch(endpoint, { headers: { Authorization: token }, redirect: 'error', signal: AbortSignal.timeout(5000) })
  if (result.status === 401 || result.status === 403) throw invalid('Sign in to the Business Center.', 401)
  if (!result.ok) throw invalid('The sign-in service is temporarily unavailable.', 503)
  const account = await result.json()
  if (account.id !== ownerId) throw invalid('This account does not have Business Center access.', 403)
  return account.id
}

async function boundedJson(request) {
  if (!request.body || request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw invalid('Send a JSON request.', 415)
  let size = 0
  const chunks = []
  for await (const chunk of request.body) {
    size += chunk.byteLength
    if (size > 320000) throw invalid('This request is too large.', 413)
    chunks.push(chunk)
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error()
    return value
  } catch { throw invalid('Send a valid JSON object.') }
}

function updated(result) {
  if (!result.rowCount) throw invalid('The record changed or is already approved. Reload and try again.', 409)
  return result.rows[0]
}

export async function change(db, input) {
  switch (input.action) {
    case 'apply-research-import': return researchImport(db, input.csv, true)
    case 'add-contact':
    case 'import-contacts': {
      const entries = input.action === 'add-contact' ? [contact(input)] : parseContacts(input.csv)
      const { rows } = await db.query(`INSERT INTO business_contacts (id, domain, company, details)
        SELECT id, domain, company, details FROM jsonb_to_recordset($1::jsonb)
        AS entry(id uuid, domain text, company text, details jsonb)
        ON CONFLICT (domain) DO NOTHING RETURNING domain`,
      [JSON.stringify(entries.map(details => ({ id: randomUUID(), domain: details.domain, company: details.company, details })))])
      const accepted = new Set(rows.map(row => row.domain))
      const duplicates = entries.flatMap(({ domain }) => accepted.delete(domain) ? [] : [domain])
      return { target: rows.map(row => row.domain).join(',').slice(0, 2000), added: rows.length, duplicates }
    }
    case 'save-draft': {
      const contactId = uuid(input.contactId)
      const subject = field(input.subject, 'subject', 200, true)
      if (/[\r\n]/.test(subject)) throw invalid('Use a single-line subject.')
      const body = field(input.body, 'body', 10000, true)
      if (input.id) {
        const id = uuid(input.id)
        const result = await db.query(`UPDATE business_drafts SET subject=$4, body=$5, revision=revision+1,
          approved_at=NULL, updated_at=now() WHERE id=$1 AND contact_id=$2 AND revision=$3 RETURNING id`,
        [id, contactId, revision(input.revision), subject, body])
        return { target: updated(result).id }
      }
      const id = randomUUID()
      const result = await db.query(`INSERT INTO business_drafts (id,contact_id,recipient,subject,body)
        SELECT $1,id,details->>'email',$3,$4 FROM business_contacts
        WHERE id=$2 AND details->>'email' <> '' RETURNING id`, [id, contactId, subject, body])
      if (!result.rowCount) throw invalid('Choose a contact with a sourced email address.')
      return { target: id }
    }
    case 'approve-draft': {
      const id = uuid(input.id)
      const result = await db.query(`UPDATE business_drafts SET approved_at=now(), revision=revision+1, updated_at=now()
        WHERE id=$1 AND revision=$2 AND approved_at IS NULL RETURNING id`, [id, revision(input.revision)])
      return { target: updated(result).id }
    }
    case 'save-product': {
      const { slug, details } = product(input)
      const version = revision(input.revision)
      const result = version === 0
        ? await db.query(`INSERT INTO business_products (slug,details) VALUES ($1,$2)
          ON CONFLICT DO NOTHING RETURNING slug`, [slug, details])
        : await db.query(`UPDATE business_products SET details=$2, revision=revision+1, updated_at=now()
          WHERE slug=$1 AND revision=$3 AND approved_at IS NULL AND archived_at IS NULL
          AND details->>'fulfillment' IS DISTINCT FROM 'dropship' RETURNING slug`, [slug, details, version])
      return { target: updated(result).slug }
    }
    case 'save-supplier-product': {
      const { slug, details } = supplierProduct(input)
      if (!(await db.query('SELECT 1 FROM business_suppliers WHERE id=$1',[details.supplierId])).rowCount) throw invalid('Choose an existing supplier.')
      const version = revision(input.revision)
      const result = version === 0 ? await db.query(`INSERT INTO business_products (slug,details) VALUES ($1,$2)
        ON CONFLICT DO NOTHING RETURNING slug`, [slug, details]) : await db.query(`UPDATE business_products
        SET details=$2, revision=revision+1, updated_at=now() WHERE slug=$1 AND revision=$3 AND approved_at IS NULL
        AND archived_at IS NULL AND details->>'fulfillment'='dropship' RETURNING slug`, [slug,details,version])
      return { target: updated(result).slug }
    }
    case 'approve-product': {
      const slug = field(input.slug, 'slug', 100, true)
      const schedule = field(input.publishAt, 'publish date', 30)
      if (schedule && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(schedule) || Number.isNaN(Date.parse(schedule)))) throw invalid('Use a valid UTC publication date.')
      const result = await db.query(`UPDATE business_products SET approved_at=now(),
        publish_at=coalesce($3::timestamptz,now()), revision=revision+1, updated_at=now()
        WHERE slug=$1 AND revision=$2 AND approved_at IS NULL AND archived_at IS NULL
        AND details->>'fulfillment' IS DISTINCT FROM 'dropship' RETURNING slug,details`,
      [slug, revision(input.revision), schedule || null])
      const listing = updated(result)
      const variants = listing.details.variants || []
      if (process.env.BUSINESS_COMMERCE_ENABLED === 'true' && !variants.length) throw invalid('Add at least one purchasable SKU before approving this listing.')
      for (const [position, variant] of [...variants].sort((a,b) => a.sku.localeCompare(b.sku)).entries()) {
        const inventory = await db.query('INSERT INTO commerce_inventory(sku,on_hand) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING sku', [variant.sku, variant.quantity])
        if (!inventory.rowCount) throw invalid('That SKU already exists in inventory.', 409)
        await db.query('INSERT INTO business_variants(sku,product_slug,label,unit_price_cents,position) VALUES ($1,$2,$3,$4,$5)',
          [variant.sku, slug, variant.label, variant.unitPriceCents, position])
      }
      return { target: listing.slug }
    }
    case 'archive-product': {
      const slug = field(input.slug, 'slug', 100, true)
      const result = await db.query(`UPDATE business_products SET archived_at=now(), revision=revision+1, updated_at=now()
        WHERE slug=$1 AND revision=$2 AND archived_at IS NULL RETURNING slug`, [slug, revision(input.revision)])
      return { target: updated(result).slug }
    }
    case 'save-supplier': {
      const contactId = uuid(input.contactId)
      const keys = ['inquiry', 'catalog', 'pricing', 'fulfillment', 'shipping', 'returns', 'api']
      const details = Object.fromEntries(keys.map(key => [key, field(input[key], key, 2000, key === 'catalog')]))
      if (!/^https:\/\//i.test(details.catalog)) throw invalid('Use an HTTPS catalog URL.')
      const result = await db.query(`INSERT INTO business_suppliers(id,contact_id,details)
        SELECT $1,id,$3 FROM business_contacts WHERE id=$2
        ON CONFLICT(contact_id) DO UPDATE SET details=EXCLUDED.details, approved_at=NULL,
        revision=business_suppliers.revision+1, updated_at=now() RETURNING id`, [randomUUID(), contactId, details])
      return { target: updated(result).id }
    }
    case 'approve-supplier': {
      const id = uuid(input.id)
      const result = await db.query(`UPDATE business_suppliers SET approved_at=now()
        WHERE id=$1 AND revision=$2 AND approved_at IS NULL RETURNING id`, [id, revision(input.revision)])
      return { target: updated(result).id }
    }
    case 'adjust-variant-stock': {
      const sku = field(input.sku,'SKU',60,true)
      if (!stockedStorefront.some(product => product.sku === sku) &&
          !(await db.query('SELECT 1 FROM business_variants WHERE sku=$1',[sku])).rowCount) throw invalid('Select a registered stock item.')
      const adjustment = await adjustStock(db, uuid(input.requestId), sku, input.delta, input.reason)
      return { target: sku, adjustment }
    }
    case 'save-conversation': {
      const contactId = uuid(input.contactId)
      const externalRef = field(input.externalRef,'mail conversation reference',200,true)
      const summary = field(input.summary,'conversation notes',3000,true)
      const state = field(input.state,'response category',20,true)
      if (!['new','waiting','interested','declined','closed','opt-out','bounce'].includes(state)) throw invalid('Choose a response category.')
      const followUp = field(input.followUpOn, 'follow-up date', 10)
      if (followUp) {
        const date = new Date(followUp + 'T00:00:00Z')
        if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(followUp) || !Number.isFinite(date.valueOf()) ||
            date.toISOString().slice(0, 10) !== followUp) throw invalid('Enter a valid follow-up date.')
      }
      const result = await db.query(`INSERT INTO business_conversations(id,contact_id,external_ref,status,summary,follow_up_on)
        SELECT $1,id,$3,$4,$5,$6::date FROM business_contacts WHERE id=$2
        ON CONFLICT(external_ref) DO UPDATE SET status=EXCLUDED.status, summary=EXCLUDED.summary,
        follow_up_on=CASE WHEN $7 THEN EXCLUDED.follow_up_on ELSE business_conversations.follow_up_on END, updated_at=now()
        WHERE business_conversations.contact_id=EXCLUDED.contact_id RETURNING id`,
      [randomUUID(),contactId,externalRef,state,summary,followUp || null,Object.hasOwn(input, 'followUpOn')])
      return { target: updated(result).id }
    }
    default: throw invalid('Choose a valid Business Center action.')
  }
}

export default async function business(request) {
  if (!['GET', 'POST'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405)
  try {
    const actor = await owner(request)
    const pool = getDatabase().pool
    const rate = await pool.query(`INSERT INTO business_rate_limits VALUES ($1,date_trunc('minute',now()),1)
      ON CONFLICT (actor,minute_bucket) DO UPDATE SET hits=business_rate_limits.hits+1 RETURNING hits`, [actor])
    if (rate.rows[0].hits > 60) return json({ error: 'Too many requests. Try again in a minute.' }, 429)
    if (request.method === 'GET') {
      const contacts = (await pool.query('SELECT id,details FROM business_contacts ORDER BY lower(company),domain')).rows
        .map(({ id, details }) => ({ ...details, id }))
      if (new URL(request.url).searchParams.get('format') === 'csv') {
        return new Response(contactCsv(exportRows(contacts)), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="business-contacts.csv"' } })
      }
      const [drafts, products, suppliers, conversations, stock, imports] = await Promise.all([
        pool.query('SELECT * FROM business_drafts ORDER BY updated_at DESC'),
        pool.query('SELECT * FROM business_products ORDER BY updated_at DESC'),
        pool.query('SELECT * FROM business_suppliers ORDER BY updated_at DESC'),
        pool.query("SELECT *, to_char(follow_up_on,'YYYY-MM-DD') AS follow_up_date FROM business_conversations ORDER BY follow_up_on NULLS LAST, updated_at DESC"),
        pool.query(`SELECT i.sku,i.on_hand,i.reserved FROM commerce_inventory i
          WHERE i.sku=ANY($1::text[]) OR EXISTS (SELECT 1 FROM business_variants v WHERE v.sku=i.sku)
          ORDER BY i.sku`, [stockedStorefront.map(product => product.sku)]),
        pool.query("SELECT created_at,target FROM business_audit WHERE action='apply-research-import' ORDER BY id DESC LIMIT 20"),
      ])
      return json({ contacts, drafts: drafts.rows, products: products.rows, suppliers: suppliers.rows, conversations: conversations.rows, stock: stock.rows, imports: imports.rows,
        settings: { commerceEnabled: process.env.BUSINESS_COMMERCE_ENABLED === 'true', apolloKeyConfigured: Boolean(process.env.APOLLO_API_KEY) } })
    }
    const input = await boundedJson(request)
    if (input.action === 'preview-research-import') return json(await researchImport(pool, input.csv))
    if (input.action === 'apollo-search') {
      const { rows } = await pool.query('SELECT domain FROM business_contacts WHERE id=$1', [uuid(input.contactId)])
      if (!rows.length) throw invalid('Select a contact to research.', 404)
      return json({ people: await searchApolloDomain(rows[0].domain, process.env.APOLLO_API_KEY) })
    }
    const result = await transaction(async db => {
      const changed = await change(db, input)
      await db.query('INSERT INTO business_audit(actor,action,target) VALUES ($1,$2,$3)', [actor,input.action,changed.target])
      return changed
    }, pool)
    return json(result)
  } catch (error) {
    const status = Number(error.status) || 500
    if (status === 500) console.error('Business Center request failed', error.code || error.name)
    return json({ error: status === 500 ? 'The Business Center is temporarily unavailable.' : error.message }, status)
  }
}

export const config = { path: '/api/business-center' }
