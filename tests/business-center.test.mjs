import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import business, { change } from '../netlify/functions/business-center.mjs'
import { catalogResponse } from '../netlify/functions/business-products.mjs'
import { sitemapResponse } from '../netlify/functions/sitemap.mts'
import { contactCsv, parseContacts } from '../netlify/functions/lib/business-input.mjs'
import { publicProducts, renderProduct } from '../netlify/functions/lib/business-catalog.mjs'
import { researchImport, exportRows } from '../netlify/functions/lib/business-research.mjs'
import { storefrontListings } from '../netlify/functions/lib/storefront-listings.mjs'
import { feedResponse, shoppingFeedXml } from '../netlify/functions/shopping-feed.mjs'

test('shopping feed reflects stock and price and restricts its approved routes and products', async () => {
  const stock = storefrontListings.map(({ storefrontProduct }) => ({ ...storefrontProduct, stock: 3 }))
  stock.push({ sku:'NP-BC-WMCS0001', active:true, stock:50, unitPriceCents:13600 })
  stock.find(p => p.sku === 'NP-PEZ-LION').stock = 0
  stock.find(p => p.sku === 'NP-PEZ-NILGAI').active = false
  stock.find(p => p.sku === 'NP-PEZ-CARP').unitPriceCents = 1800
  const xml = shoppingFeedXml(stock)
  assert.match(xml, /NP-PEZ-LION.*out_of_stock/)
  assert.match(xml, /NP-PEZ-CARP.*18\.00 USD/)
  assert.doesNotMatch(xml, /NP-PEZ-NILGAI|NP-BC-WMCS0001|NP-PEZ-BUNDLE3/)
  const production = new Request('https://nomadicpaws.co/feeds/products.xml')
  assert.equal((await feedResponse(production, async () => stock, {})).status,404)
  assert.equal((await feedResponse(production, async () => stock, {SHOPPING_FEED_ENABLED:'true'})).status,503)
  assert.equal((await feedResponse(new Request('https://nomadicpaws.netlify.app/feeds/products.xml'), async () => stock, {})).status,404)
  const preview = await feedResponse(new Request('https://deploy-preview-3--nomadicpaws.netlify.app/feeds/products.xml'), async () => stock, {})
  assert.equal(preview.status,200)
  assert.equal(preview.headers.get('X-Robots-Tag'),'noindex')
})

test('existing products have standalone pages linked to their exact cart IDs and live stock', async () => {
  assert.equal(storefrontListings.length, 5)
  const stock = storefrontListings.map(({ storefrontProduct }) => ({ ...storefrontProduct, stock: 2 }))
  const sitemap = await (await sitemapResponse(async () => [])).text()
  for (const { slug, storefrontProduct, details } of storefrontListings) {
    const response = await catalogResponse(new Request('https://nomadicpaws.co/products/' + slug), async () => [], async () => stock)
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.ok(html.includes('data-item-id="' + storefrontProduct.id + '"'))
    assert.ok(html.includes('/js/store-cart.js'))
    assert.ok(html.includes('https://schema.org/InStock'))
    assert.ok(sitemap.includes('/products/' + slug + '</loc>'))
    for (const { image } of [details, ...details.gallery]) await readFile(new URL('..' + image, import.meta.url))
  }
})

const contact = { company: 'Desert Cats', website: 'https://www.example.com', source: 'https://example.com/contact', email: 'shop@example.com' }
test('research preview validates aliases and merges representatives without replacing company notes', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(await readFile(new URL('../netlify/database/migrations/202611300001_business_center.sql', import.meta.url), 'utf8'))
  const csv = 'Company Name,Company Website,Source URL,Representative Name,Work Email,Qualification Notes\nDesert Cats,https://example.com,https://example.com/team,First Buyer,first@example.com,Existing notes\nDesert Cats,https://www.example.com,https://example.com/team,Second Buyer,second@example.com,New notes'
  const preview = await researchImport(db,csv)
  assert.deepEqual(preview.counts,{new:1,update:0,unchanged:0})
  assert.equal((await db.query('SELECT id FROM business_contacts')).rows.length,0)
  await researchImport(db,csv,true)
  assert.equal((await researchImport(db,csv,true)).counts.unchanged,1)
  const [{ details }] = (await db.query('SELECT details FROM business_contacts')).rows
  assert.equal(details.notes,'Existing notes')
  assert.deepEqual(exportRows([details]).map(row=>row.email),['first@example.com','second@example.com'])
  assert.equal((await researchImport(db,csv+'\nBad,,,')).issues.length,1)
})
const listing = { slug: 'window-scratcher', name: 'Window Scratcher', description: 'Test </script><img src=x>', sku: 'TEST-1', price: '79.95', shipping: 'Ships from Arizona', category: 'Cat Furniture', seoTitle: 'Window Scratcher | Nomadic Paws', seoDescription: 'A test listing', image: '/images/scratcher.jpg', alt: 'Scratcher by a window', availability: 'InStock', fulfillment: 'handmade' }

test('CSV validates structure and sources, imports quoted records and exports spreadsheet-safe text', () => {
  const [row] = parseContacts('company,website,source,notes,verification\r\n"Desert, Cats",https://www.example.com,https://example.com/contact,"a\r\nb",verified')
  assert.equal(row.company, 'Desert, Cats')
  assert.equal(row.domain, 'example.com')
  assert.equal(row.verification, 'unverified')
  assert.equal(row.notes, 'a\r\nb')
  assert.match(contactCsv([{ ...row, notes: '  =1+1' }]), /"'  =1\+1"/)
  assert.throws(() => parseContacts('company,website,source\nA,https://example.com,'))
  assert.throws(() => parseContacts('company,website,source\n"broken'))
})

test('authorization fails closed without configuration and rejects unapproved identities', async t => {
  const env = process.env
  t.after(() => { process.env = env })
  process.env = { ...env }
  delete process.env.BUSINESS_ADMIN_USER_ID
  const request = new Request('https://example.com/api/business-center')
  assert.equal((await business(request)).status, 503)
  process.env.BUSINESS_ADMIN_USER_ID = 'owner'
  process.env.BUSINESS_IDENTITY_ORIGIN = 'https://example.com'
  assert.equal((await business(request)).status, 401)
  t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'other' }))
  const authorized = new Request(request.url, { headers: { Authorization: 'Bearer ' + 'a'.repeat(32) } })
  assert.equal((await business(authorized)).status, 403)
})

test('database skips duplicate domains, guards exact approvals, and exposes only eligible product rows', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(await readFile(new URL('../netlify/database/migrations/202611300001_business_center.sql', import.meta.url), 'utf8'))
  assert.equal((await change(db, { ...contact, action: 'add-contact' })).added, 1)
  assert.deepEqual((await change(db, { ...contact, action: 'add-contact', website: 'https://example.com/another' })).duplicates, ['example.com'])
  const contactId = (await db.query('SELECT id FROM business_contacts')).rows[0].id
  const message = { action: 'save-draft', contactId, subject: 'Hello', body: 'A sample fixture.' }
  const { target: id } = await change(db, message)
  await change(db, { action: 'approve-draft', id, revision: 1 })
  await assert.rejects(change(db, { ...message, id, revision: 1 }), { status: 409 })
  await change(db, { ...message, id, revision: 2 })
  const saved = (await db.query('SELECT * FROM business_drafts')).rows[0]
  assert.equal(saved.approved_at, null)
  assert.equal(saved.recipient, contact.email)
  await change(db, { ...listing, action: 'save-product', revision: 0 })
  assert.deepEqual(await publicProducts(listing.slug, db), [])
  await assert.rejects(change(db, { action: 'approve-product', slug: listing.slug, revision: 0 }), { status: 409 })
  await change(db, { action: 'approve-product', slug: listing.slug, revision: 1, publishAt: '2099-01-01T00:00:00Z' })
  assert.deepEqual(await publicProducts(undefined, db), [])
  await db.query("UPDATE business_products SET publish_at = now() - interval '1 second'")
  const [published] = await publicProducts(listing.slug, db)
  const readProducts = slug => publicProducts(slug, db)
  const catalog = await catalogResponse(new Request('https://example.com/products/'), readProducts)
  assert.equal(catalog.headers.get('X-Robots-Tag'), 'noindex')
  assert.match(await catalog.text(), /Cat Furniture.*window-scratcher/s)
  const publishedRequest = new Request('https://example.com/products/window-scratcher')
  assert.equal((await catalogResponse(publishedRequest, readProducts)).status, 200)
  const sitemap = await (await sitemapResponse(readProducts)).text()
  assert.match(sitemap, /<loc>https:\/\/nomadicpaws.co\/products\/window-scratcher<\/loc>/)
  assert.match(sitemap, /<loc>https:\/\/nomadicpaws.co\/trail-journal\//)
  const html = renderProduct(published)
  assert.match(html, /rel="canonical" href="https:\/\/nomadicpaws.co\/products\/window-scratcher"/)
  assert.match(html, /alt="Scratcher by a window"/)
  assert.ok(!html.includes('<img src=x>'))
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])
  assert.equal(data['@graph'][0].offers.price, '79.95')
  assert.equal(data['@graph'][1].itemListElement.length, 3)
  await change(db, { action: 'archive-product', slug: listing.slug, revision: 2 })
  assert.deepEqual(await publicProducts(undefined, db), [])
  assert.equal((await catalogResponse(publishedRequest, readProducts)).status, 404)
  assert.equal((await catalogResponse(new Request('https://example.com/products/BAD'))).status, 404)
  assert.doesNotMatch(await (await sitemapResponse(readProducts)).text(), /\/products\/window-scratcher/)
})
