const $ = id => document.getElementById(id)
const session = $('session')
const workspace = $('workspace')
const status = $('status')
const draftForm = $('draft-form')
const productForm = $('product-form')
const supplierProductForm = $('supplier-product-form')
const blank = () => ({ contacts: [], drafts: [], products: [], suppliers: [], conversations: [], stock: [], settings: {} })
let records = blank()
let draft
let product
let supplierProductDraft
let generation = 0
let busy = false
let pendingImport

const contactFields = { company: 'Company', website: 'Official website (HTTPS)', category: 'Category', location: 'Location', description: 'Company description', representative: 'Representative', position: 'Position', email: 'Public professional email', phone: 'Public business phone', source: 'Source URL (HTTPS)', partnership: 'Potential partnership', notes: 'Notes', tags: 'Tags', researchedOn: 'Research date' }
const supplierFields = { inquiry: 'Partnership inquiry notes', catalog: 'Catalog URL', pricing: 'Pricing and minimums', fulfillment: 'Fulfillment policy', shipping: 'Shipping times and locations', returns: 'Return policy', api: 'API capabilities' }
const supplierProductFields = { slug:'URL slug', name:'Product name', supplierSku:'Supplier SKU', source:'Supplier product URL',
  price:'Proposed retail price (USD)', cost:'Supplier unit cost (USD)', freight:'Freight per unit (USD)', otherCost:'Other cost per unit (USD)',
  supplierStock:'Supplier stock at time of research', shipping:'Shipping estimate', qualityNotes:'Sample, quality and safety notes' }
const productFields = { slug: 'URL slug', name: 'Product name', description: 'Original description', sku: 'Product reference SKU', category: 'Category', price: 'Price of lowest-priced variant (USD)', shipping: 'Shipping information', seoTitle: 'SEO title', seoDescription: 'Search description', image: 'Image path under /images/', alt: 'Image alt text', availability: 'Availability', fulfillment: 'Fulfillment', taxCode: 'Confirmed Stripe product tax code', variantLines: 'Variants, one per line: NP-BC-SKU | label | USD price | opening stock' }
const make = (tag, value) => Object.assign(document.createElement(tag), { textContent: value || '' })

function buildFields(id, fields, required) {
  for (const [key, text] of Object.entries(fields)) {
    const options = { availability: { InStock: 'In stock', OutOfStock: 'Out of stock', PreOrder: 'Preorder' }, fulfillment: { handmade: 'Handmade', 'in-house': 'In-house' } }[key]
    const control = make(options ? 'select' : ['description', 'notes', 'shipping', 'seoDescription', 'variantLines'].includes(key) ? 'textarea' : 'input')
    if (options) for (const [value, label] of Object.entries(options)) control.add(new Option(label, value))
    if (['website', 'source', 'catalog', 'email', 'researchedOn'].includes(key)) control.type = key === 'researchedOn' ? 'date' : key === 'email' ? 'email' : 'url'
    Object.assign(control, { name: key, required: required.includes(key) })
    const label = make('label', text)
    label.append(control)
    $(id).append(label)
  }
}
buildFields('contact-fields', contactFields, ['company', 'website', 'source'])
buildFields('product-fields', productFields, Object.keys(productFields).filter(key => !['taxCode', 'variantLines'].includes(key)))
buildFields('supplier-fields', supplierFields, ['catalog'])
buildFields('supplier-product-fields', supplierProductFields, ['slug','name','supplierSku','source'])

async function api(payload, format = '') {
  const auth = window.netlifyIdentity?.currentUser()
  if (!auth) throw new Error('Sign in to the Business Center.')
  const token = await auth.jwt()
  const response = await fetch('/api/business-center' + format, {
    method: payload ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: 'no-store',
  })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'The request could not be completed.')
  return format ? response.blob() : response.json()
}

async function run(task) {
  if (busy) return
  const started = generation
  busy = true
  status.textContent = 'Working…'
  try {
    const message = await task()
    if (started === generation) status.textContent = message || ''
  } catch (error) {
    if (started === generation) status.textContent = error.message
  } finally { busy = false }
}

async function refresh() {
  const started = generation
  const data = await api()
  if (started !== generation) return
  records = data
  render()
  workspace.hidden = false
}

function action(label, handler) {
  const button = make('button', label)
  button.type = 'button'
  button.addEventListener('click', handler)
  return button
}

function fill(form, values) {
  for (const [key, value] of Object.entries(values)) {
    const input = form.elements.namedItem(key)
    if (input) input.value = value
  }
  form.scrollIntoView({ block: 'start' })
}

function showContacts() {
  const query = $('search').value.toLowerCase().trim()
  $('contact-list').replaceChildren(...records.contacts.filter(c =>
    [c.company, c.category, c.location, c.email, c.tags].some(value => value.toLowerCase().includes(query))
  ).map(c => {
    const row = make('li', [c.company, c.category, c.location, c.email && c.email + ' (unverified)'].filter(Boolean).join(' · ') + ' ')
    const link = make('a', 'Source')
    link.href = c.source
    row.append(link)
    const details = make('details')
    details.append(make('summary', 'Contact details'))
    for (const key of ['website', 'description', 'representative', 'position', 'phone', 'partnership', 'notes', 'tags', 'researchedOn']) {
      if (c[key]) details.append(make('p', contactFields[key] + ' · ' + c[key]))
    }
    for (const rep of c.representatives || []) {
      if (rep.email ? rep.email === c.email : rep.representative === c.representative) continue
      details.append(make('p', [rep.representative, rep.position, rep.email, rep.verification].filter(Boolean).join(' · ')))
    }
    row.append(details)
    return row
  }))
}

function render() {
  showContacts()
  const select = draftForm.elements.contactId
  const selection = select.value
  select.replaceChildren(new Option('Choose a contact', ''), ...records.contacts.filter(c => c.email).map(c => new Option(c.company + ' · ' + c.email, c.id)))
  select.value = [...select.options].some(option => option.value === selection) ? selection : ''
  renderPartnerships()
  const supplierSelect = supplierProductForm.elements.supplierId
  const selectedSupplier = supplierSelect.value
  supplierSelect.replaceChildren(new Option('Choose a supplier',''), ...records.suppliers.map(row =>
    new Option(records.contacts.find(contact => contact.id === row.contact_id)?.company || row.id, row.id)))
  if ([...supplierSelect.options].some(option => option.value === selectedSupplier)) supplierSelect.value = selectedSupplier
  const stockSelect = $('stock-form').elements.sku
  const stockSelection = stockSelect.value
  stockSelect.replaceChildren(new Option('Choose a stock item', ''), ...records.stock.map(row => new Option(row.sku + ' · ' + (row.on_hand-row.reserved) + ' available', row.sku)))
  if ([...stockSelect.options].some(option => option.value === stockSelection)) stockSelect.value = stockSelection
  $('summary').replaceChildren(...[
    records.contacts.length + ' of 500 unique businesses',
    records.drafts.filter(d => !d.approved_at).length + ' drafts awaiting approval',
    records.products.filter(p => !p.approved_at && !p.archived_at).length + ' listings awaiting approval',
    records.suppliers.filter(p => !p.approved_at).length + ' suppliers awaiting approval',
    records.conversations.filter(p => p.status === 'interested').length + ' interested partner conversations',
    records.settings.commerceEnabled ? 'Dynamic purchasing enabled' : 'Set up dynamic purchasing in Netlify',
  ].map(child => make('li', child)))
  $('import-history').replaceChildren(...(records.imports || []).map(batch => {
    const counts = JSON.parse(batch.target)
    return make('li', new Date(batch.created_at).toLocaleString() + ' · ' + importSummary(counts))
  }))
  $('draft-list').replaceChildren(...records.drafts.map(d => {
    const row = make('article')
    const body = make('p', d.body)
    body.className = 'copy'
    row.append(make('h3', d.subject), make('p', d.recipient + ' · ' + (d.approved_at ? 'Approved' : 'Awaiting approval')), body,
      action('Edit draft', () => {
        draft = d
        fill(draftForm, { contactId: d.contact_id, subject: d.subject, body: d.body })
        select.disabled = true
      }))
    if (!d.approved_at) row.append(action('Approve draft', () => mutate({ action: 'approve-draft', id: d.id, revision: d.revision }, 'Draft approved.')))
    return row
  }))
  $('product-list').replaceChildren(...records.products.map(p => {
    const row = make('article')
    if (p.details.fulfillment === 'dropship') {
      const d = p.details
      const knownCosts = [d.cost,d.freight,d.otherCost].every(value => value !== '')
      row.append(make('h3', d.name), make('p', p.archived_at ? 'Archived supplier draft' : 'Supplier draft · publication disabled'),
        make('p', [d.supplierSku,d.shipping,d.qualityNotes].filter(Boolean).join(' · ')))
      if (knownCosts && d.price) {
        const landed = Number(d.cost) + Number(d.freight) + Number(d.otherCost)
        row.append(make('p', `Landed cost $${landed.toFixed(2)} · $${(Number(d.price)-landed).toFixed(2)} before fees and returns`))
      }
      if (!p.archived_at) row.append(action('Edit supplier draft', () => {
        supplierProductDraft = p
        $('supplier-product-entry').open = true
        fill(supplierProductForm, { ...d, slug:p.slug })
        supplierProductForm.elements.slug.readOnly = true
      }))
      return row
    }
    const state = p.archived_at ? 'Archived' : !p.approved_at ? 'Draft' : Date.parse(p.publish_at) > Date.now() ? 'Scheduled for ' + new Date(p.publish_at).toLocaleString() : 'Published'
    row.append(make('h3', p.details.name), make('p', [state, p.details.category, '$' + p.details.price, p.details.seoTitle, p.details.seoDescription].join(' · ')), make('p', p.details.description))
    const image = make('img')
    image.src = p.details.image
    image.alt = p.details.alt
    image.width = 160
    image.loading = 'lazy'
    row.append(image, make('br'))
    for (const variant of p.details.variants || []) {
      row.append(make('p', `${variant.sku} · ${variant.label} · $${(variant.unitPriceCents / 100).toFixed(2)} · Opening stock ${variant.quantity}`))
    }
    if (!p.approved_at && !p.archived_at) {
      row.append(action('Edit listing', () => {
        product = p
        fill(productForm, { ...p.details, slug: p.slug, taxCode: p.details.taxCode || '',
          variantLines: (p.details.variants || []).map(v => [v.sku, v.label, (v.unitPriceCents / 100).toFixed(2), v.quantity].join(' | ')).join('\n') })
        productForm.elements.slug.readOnly = true
      }), action('Approve listing', () => {
        const date = $('publish-at').value
        if (!window.confirm(date ? 'Approve this listing for the selected time?' : 'Approve and publish this listing now?')) return
        mutate({ action: 'approve-product', slug: p.slug, revision: p.revision, publishAt: date ? new Date(date).toISOString() : '' }, 'Listing approved.')
      }))
    }
    if (!p.archived_at) row.append(action('Archive listing', () => {
      if (window.confirm('Archive this listing and remove it from the public catalog?')) mutate({ action: 'archive-product', slug: p.slug, revision: p.revision }, 'Listing archived.')
    }))
    return row
  }))
}

function renderPartnerships() {
  const supplierForm = $('supplier-form')
  const conversationForm = $('conversation-form')
  const company = id => records.contacts.find(c => c.id === id)?.company
  for (const form of [supplierForm, conversationForm, $('apollo-form')]) {
    const select = form.elements.contactId
    const selection = select.value
    select.replaceChildren(new Option('Choose a business', ''), ...records.contacts.map(c => new Option(c.company, c.id)))
    select.value = [...select.options].some(option => option.value === selection) ? selection : ''
  }
  $('supplier-list').replaceChildren(...records.suppliers.map(supplier => {
    const card = make('article')
    card.append(make('h3', company(supplier.contact_id)), make('p', supplier.approved_at ? 'Approved' : 'Under review'))
    for (const [key, label] of Object.entries(supplierFields)) {
      if (supplier.details[key]) card.append(make('p', label + ' · ' + supplier.details[key]))
    }
    card.append(action('Edit supplier', () => fill(supplierForm, { ...supplier.details, contactId: supplier.contact_id })))
    if (!supplier.approved_at) card.append(action('Approve supplier', () => mutate({ action: 'approve-supplier', id: supplier.id, revision: supplier.revision }, 'Supplier approved.')))
    return card
  }))
  $('conversation-list').replaceChildren(...records.conversations.map(entry => {
    const card = make('article')
    card.append(make('h3', company(entry.contact_id)), make('p', entry.status + ' · ' + entry.external_ref), make('p', entry.summary),
      action('Edit conversation', () => fill(conversationForm, { contactId: entry.contact_id, externalRef: entry.external_ref, state: entry.status, summary: entry.summary, followUpOn: entry.follow_up_date || '' })),
      action('Prepare a reply', () => {
        draftForm.reset()
        fill(draftForm, { contactId: entry.contact_id })
        draftForm.elements.subject.focus()
      }))
    if (entry.follow_up_date) card.append(make('p', 'Follow up ' + entry.follow_up_date))
    return card
  }))
  $('apollo-state').textContent = records.settings.apolloKeyConfigured ? 'Apollo key configured. CSV imports remain available.' : 'Apollo key is optional. CSV imports are available.'
  $('apollo-form').hidden = !records.settings.apolloKeyConfigured
  $('commerce-state').textContent = records.settings.commerceEnabled ? 'Dynamic purchasing is enabled.' : 'Dynamic purchasing is disabled.'
}

function mutate(payload, message, form) {
  return run(async () => {
    const started = generation
    const result = await api(payload)
    if (started !== generation) return
    form?.reset()
    await refresh()
    if ('added' in result) return result.added + ' added. ' + result.duplicates.length + ' duplicate records skipped.'
    return message
  })
}
const values = form => Object.fromEntries(new FormData(form))
$('contact-form').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  mutate({ ...values(form), action: 'add-contact' }, 'Contact saved.', form)
}
$('import-form').onsubmit = event => {
  event.preventDefault()
  const file = event.currentTarget.elements.file.files[0]
  if (!file || file.size > 250000) { status.textContent = 'Choose a CSV file under 250 KB.'; return }
  clearImport()
  run(async () => {
    const started = generation
    const csv = await file.text()
    const preview = await api({ action: 'preview-research-import', csv })
    if (started !== generation || $('import-form').elements.file.files[0] !== file) return
    const report = $('import-report')
    report.append(make('p', importSummary(preview.counts)))
    const list = make('ul')
    list.append(...preview.issues.map(issue => make('li', issue)),
      ...preview.outcomes.map(row => make('li', row.domain + ' · ' + row.action + ' · ' + row.records + ' input rows')))
    report.append(list)
    if (!preview.issues.length && preview.outcomes.length) {
      pendingImport = csv
      $('apply-import').disabled = false
    }
    return preview.issues.length ? 'Correct the listed errors and preview again.' : 'Review the proposed import.'
  })
}
function importSummary(counts) {
  return counts.new + ' new · ' + counts.update + ' updated · ' + counts.unchanged + ' unchanged'
}
function clearImport() {
  pendingImport = undefined
  $('apply-import').disabled = true
  $('import-report').replaceChildren()
}
$('import-form').elements.file.onchange = clearImport
$('import-form').onreset = clearImport
$('apply-import').onclick = () => {
  if (!pendingImport) return
  run(async () => {
    const started = generation
    const result = await api({ action: 'apply-research-import', csv: pendingImport })
    if (started !== generation) return
    $('import-form').reset()
    await refresh()
    return importSummary(result.counts)
  })
}
$('export').onclick = () => run(async () => {
  const href = URL.createObjectURL(await api(null, '?format=csv'))
  const link = make('a')
  Object.assign(link, { href, download: 'business-contacts.csv' })
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
  return 'Contact export downloaded.'
})
$('search').oninput = showContacts
$('apollo-form').onsubmit = event => {
  event.preventDefault()
  const contactId = event.currentTarget.elements.contactId.value
  const results = $('apollo-results')
  results.replaceChildren()
  run(async () => {
    const started = generation
    const { people } = await api({ action: 'apollo-search', contactId })
    if (started !== generation) return
    results.replaceChildren(...people.map(person => make('li', [person.name,person.title].filter(Boolean).join(' · '))))
    return people.length ? 'Review these Apollo results before recording any contact.' : 'Apollo returned no matching contacts.'
  })
}
$('stock-form').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const entry = values(form)
  const fingerprint = JSON.stringify(entry)
  if (form.dataset.fingerprint !== fingerprint) {
    form.dataset.fingerprint = fingerprint
    form.dataset.requestId = crypto.randomUUID()
  }
  mutate({ ...entry, action: 'adjust-variant-stock', delta: Number(entry.delta), requestId: form.dataset.requestId }, 'Stock adjusted.', form)
}
$('stock-form').onreset = event => {
  delete event.currentTarget.dataset.fingerprint
  delete event.currentTarget.dataset.requestId
}
for (const [id, eventAction, message] of [
  ['supplier-form','save-supplier','Supplier saved for review.'], ['conversation-form','save-conversation','Correspondence saved.']
]) {
  $(id).onsubmit = event => {
    event.preventDefault()
    mutate({ ...values(event.currentTarget), action: eventAction }, message, event.currentTarget)
  }
}
draftForm.onsubmit = event => {
  event.preventDefault()
  mutate({ ...values(draftForm), contactId: draftForm.elements.contactId.value, action: 'save-draft', id: draft?.id, revision: draft?.revision }, 'Draft saved.', draftForm)
}
draftForm.onreset = () => { draft = null; draftForm.elements.contactId.disabled = false }
productForm.onsubmit = event => {
  event.preventDefault()
  mutate({ ...values(productForm), action: 'save-product', revision: product?.revision || 0 }, 'Listing draft saved.', productForm)
}
productForm.onreset = () => { product = null; productForm.elements.slug.readOnly = false }
supplierProductForm.onsubmit = event => {
  event.preventDefault()
  mutate({ ...values(supplierProductForm), action:'save-supplier-product', revision:supplierProductDraft?.revision || 0 }, 'Supplier draft saved.', supplierProductForm)
}
supplierProductForm.onreset = () => { supplierProductDraft = null; supplierProductForm.elements.slug.readOnly = false }

const identity = window.netlifyIdentity
if (!identity) {
  status.textContent = 'The sign-in service did not load.'
  session.disabled = true
} else {
  const authenticated = user => {
    session.textContent = user ? 'Sign out' : 'Sign in'
    if (user) {
      refresh().catch(error => {
        if (identity.currentUser() === user) status.textContent = error.message
      })
    }
  }
  identity.on('init', authenticated)
  identity.on('login', user => { identity.close(); authenticated(user) })
  identity.on('logout', () => {
    generation++
    workspace.hidden = true
    records = blank()
    $('apollo-results').replaceChildren()
    for (const form of workspace.querySelectorAll('form')) form.reset()
    render()
    status.textContent = ''
    authenticated(null)
  })
  session.onclick = () => identity.currentUser() ? identity.logout().catch(() => { status.textContent = 'Sign-out could not be completed. Try again.' }) : identity.open('login')
  identity.init()
}
