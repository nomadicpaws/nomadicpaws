import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { change } from '../netlify/functions/business-center.mjs'
import { sellableVariants } from '../netlify/functions/lib/business-variants.mjs'
import { searchApolloDomain } from '../netlify/functions/lib/business-apollo.mjs'
import { CATALOG, quote } from '../netlify/functions/lib/commerce-catalog.mjs'
import { reserveOrder, transaction, attachSession, applySessionEvent } from '../netlify/functions/lib/commerce-db.mjs'
import { commerceConfig, checkoutParameters } from '../netlify/functions/lib/commerce-stripe.mjs'

const env = { COMMERCE_ENABLED:'true', COMMERCE_MODE:'test', STRIPE_SECRET_KEY:'sk_test_fixture', COMMERCE_STATUS_SECRET:'x'.repeat(32),
  COMMERCE_SITE_URL:'https://preview.example.com', COMMERCE_WEB_TAX_MODE:'stripe', COMMERCE_SHIPPING_CENTS:'500', COMMERCE_SHIPPING_COUNTRIES:'US' }
const listing = { slug: 'sample-scratcher', name:'Sample scratcher', description:'Fixture only', sku:'REFERENCE-1', price:'79.95',
  shipping:'US standard shipping', category:'Cat Furniture', seoTitle:'Sample scratcher', seoDescription:'Fixture', image:'/images/test.jpg',
  alt:'Sample scratcher', availability:'InStock', fulfillment:'handmade', taxCode:'txcd_99999999',
  variantLines:'NP-BC-STANDARD | Standard | 79.95 | 2\nNP-BC-LARGE | Large | 99.95 | 4' }

test('approved variants participate in mixed orders and durable existing Stripe fulfillment', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const client = { query: (...args) => db.query(...args), release() {} }
  const pool = { connect: async () => client, query: client.query }
  for (const name of ['202611090001_commerce','202611300001_business_center','202611300002_business_commerce','202611300003_business_partnerships']) {
    await db.exec(await readFile(new URL(`../netlify/database/migrations/${name}.sql`, import.meta.url), 'utf8'))
  }
  const changeTx = input => transaction(db => change(db, input), pool)
  await changeTx({ action:'save-product', ...listing, revision:0 })
  assert.deepEqual(await sellableVariants(db), [])
  await changeTx({ action:'approve-product', slug:listing.slug, revision:1 })
  const dynamic = (await sellableVariants(db)).map(({ stock, ...variant }) => variant)
  await db.query("UPDATE commerce_inventory SET on_hand=2 WHERE sku='NP-PEZ-LION'")
  const items = [{ sku:'NP-BC-STANDARD', quantity:2, unitPriceCents:1 }, { sku:'NP-PEZ-LION', quantity:1 }]
  assert.throws(() => quote(items, 'pos', env))
  const priced = quote(items,'web',env,'',[...CATALOG,...dynamic])
  assert.equal(priced.subtotalCents, 18090)
  assert.equal(priced.items[0].fulfillment,'handmade')
  const id = randomUUID()
  const parameters = checkoutParameters({ id, channel:'web' }, priced, env)
  assert.equal(parameters['automatic_tax[enabled]'],'true')
  assert.equal(parameters['line_items[0][price_data][unit_amount]'],'7995')
  const order = await reserveOrder(id, priced, 'stripe', 'test', 'mixed-test', pool)
  assert.equal(order.status,'pending')
  await assert.rejects(reserveOrder(randomUUID(), priced, 'stripe','test','second',pool), {code:'out_of_stock'})
  await changeTx({ action:'archive-product', slug:listing.slug, revision:2 })
  assert.deepEqual(await sellableVariants(db), [])
  assert.equal((await reserveOrder(id, priced,'stripe','test','mixed-test',pool)).id,id)
  await assert.rejects(reserveOrder(randomUUID(),priced,'stripe','test','no-longer-listed',pool),{code:'out_of_stock'})
  const session = { id:'cs_test_BusinessMixed',url:'https://checkout.stripe.com/test',payment_status:'paid',livemode:false,
    metadata:{commerce_order_id:id},client_reference_id:id,currency:'usd',amount_subtotal:18090,
    amount_total:18790,shipping_cost:{amount_subtotal:500},total_details:{amount_tax:200} }
  await attachSession(id,session,pool)
  assert.deepEqual(await applySessionEvent({ id:'evt_mixed' },session,'test',pool),{ paid:true,expired:false })
  assert.deepEqual(await applySessionEvent({ id:'evt_mixed' },session,'test',pool),{ duplicate:true })
  const stock = (await db.query("SELECT on_hand,reserved FROM commerce_inventory WHERE sku='NP-BC-STANDARD'")).rows[0]
  assert.deepEqual(stock,{on_hand:0,reserved:0})
  const adjustment = { action:'adjust-variant-stock', sku:'NP-BC-STANDARD', requestId:randomUUID(), delta:3, reason:'Stock count' }
  assert.equal((await changeTx(adjustment)).adjustment.on_hand,3)
  assert.equal((await changeTx(adjustment)).adjustment.duplicate,true)
  const company = { company:'Fixture',website:'https://example.com',source:'https://example.com/source' }
  await changeTx({ ...company,action:'add-contact' })
  const contactId = (await db.query('SELECT id FROM business_contacts')).rows[0].id
  const supplier = { action:'save-supplier',contactId,catalog:'https://example.com/catalog' }
  const { target } = await changeTx(supplier)
  await changeTx(supplier)
  await assert.rejects(changeTx({ action:'approve-supplier',id:target,revision:1 }),{status:409})
  await changeTx({ action:'approve-supplier',id:target,revision:2 })
  await changeTx({ action:'save-supplier-product', slug:'supplier-fixture', revision:0, name:'Supplier Fixture',
    supplierId:target, supplierSku:'TEST-1', source:'https://example.com/catalog', price:'24.00', cost:'8.00', freight:'4.00', otherCost:'0' })
  await assert.rejects(changeTx({ action:'approve-product', slug:'supplier-fixture', revision:1 }), { status:409 })
  await assert.rejects(changeTx({ ...listing, action:'save-product', slug:'supplier-fixture', revision:1 }), { status:409 })
  assert.deepEqual((await db.query("SELECT approved_at FROM business_products WHERE slug='supplier-fixture'")).rows,[{ approved_at:null }])
  const ref = { action:'save-conversation',contactId,externalRef:'zoho-fixture',state:'interested',summary:'Potential partnership.' }
  await changeTx(ref)
  await changeTx({ ...ref,state:'opt-out' })
  assert.deepEqual((await db.query('SELECT status FROM business_conversations')).rows,[{status:'opt-out'}])
})

test('preview contexts fail closed with live Stripe settings', () => {
  assert.throws(() => commerceConfig({ ...env, CONTEXT:'deploy-preview', COMMERCE_MODE:'live', COMMERCE_LIVE_APPROVED:'true', STRIPE_SECRET_KEY:'sk_live_fixture' }), /test mode/)
})

test('Apollo only calls the fixed search endpoint and returns limited professional fields', async () => {
  await assert.rejects(searchApolloDomain('example.com',''), {status:503})
  const result = await searchApolloDomain('example.com','test-key',async (url,options) => {
    assert.equal(url.origin,'https://api.apollo.io')
    assert.equal(url.searchParams.get('q_organization_domains_list[]'),'example.com')
    assert.equal(options.headers['x-api-key'],'test-key')
    return Response.json({ people:[{first_name:'Sam',last_name_obfuscated:'B***',title:'Buyer',email:'fixture@example.com'}] })
  })
  assert.deepEqual(result,[{name:'Sam B***',title:'Buyer'}])
})
