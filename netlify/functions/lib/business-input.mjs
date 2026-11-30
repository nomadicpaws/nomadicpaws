import { storefrontListings } from './storefront-listings.mjs'

export function invalid(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

export function field(value, name, max, required = false) {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim()) || value.includes('\0')) {
    throw invalid(`Check the ${name} field (maximum ${max} characters).`)
  }
  return value.trim()
}

function httpsUrl(value, name) {
  let url
  try { url = new URL(field(value, name, 500, true)) } catch { throw invalid(`Enter a valid HTTPS ${name}.`) }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) throw invalid(`Enter a valid HTTPS ${name}.`)
  return url
}

export const contactFields = ['company', 'website', 'category', 'location', 'description', 'representative', 'position', 'email', 'phone', 'source', 'partnership', 'notes', 'tags', 'researchedOn', 'verification', 'outreachStatus']
const heading = key => key.trim().toLowerCase().replace(/[\s_-]+/g, '')
const aliases = { companyname:'company', organization:'company', organizationwebsite:'website', companywebsite:'website', websiteurl:'website',
  businesscategory:'category', citystate:'location', representativename:'representative', fullname:'representative', title:'position', role:'position', jobtitle:'position',
  professionalemail:'email', workemail:'email', sourceurl:'source', sources:'source', researchdate:'researchedOn',
  partnershiptype:'partnership', qualificationnotes:'notes', emailverificationstatus:'verification', emailstatus:'verification' }

export function contact(input) {
  const result = Object.fromEntries(contactFields.map(key => [key, field(input[key], key, key === 'notes' || key === 'description' ? 3000 : 500)]))
  result.company = field(input.company, 'company', 200, true)
  const website = httpsUrl(result.website, 'website')
  result.domain = website.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
  result.website = website.href
  result.source = httpsUrl(result.source, 'source URL').href
  result.email = result.email.toLowerCase()
  if (result.researchedOn && (!/^\d{4}-\d{2}-\d{2}$/.test(result.researchedOn) || Number.isNaN(Date.parse(result.researchedOn)))) throw invalid('Enter a research date in YYYY-MM-DD format.')
  if (result.email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(result.email)) throw invalid('Enter one valid professional email address.')
  result.verification = 'unverified'
  result.outreachStatus = result.outreachStatus.toLowerCase() || 'not contacted'
  if (!['not contacted', 'researching', 'draft prepared', 'contacted', 'interested', 'declined', 'opt-out', 'bounced'].includes(result.outreachStatus)) throw invalid('Enter a supported outreach status.')
  return result
}

export function parseContacts(csv, issues) {
  const raw = field(csv, 'CSV', 250000, true).replace(/^\uFEFF/, '')
  const rows = []
  let row = [], cell = '', quoted = false, closed = false
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (quoted) {
      if (c === '"' && raw[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') { quoted = false; closed = true }
      else cell += c
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(cell)
      cell = ''
      closed = false
      if (c !== ',') {
        if (c === '\r' && raw[i + 1] === '\n') i++
        rows.push(row)
        row = []
      }
    } else if (c === '"' && !cell && !closed) quoted = true
    else if (c === '"' || closed) throw invalid('The CSV contains malformed quotation marks.')
    else cell += c
  }
  if (quoted) throw invalid('The CSV contains an unterminated quoted field.')
  rows.push([...row, cell])
  const headers = rows.shift().map(heading).map(key => Object.hasOwn(aliases,key) ? aliases[key] : contactFields.find(name => heading(name) === key) || key)
  if (new Set(headers).size !== headers.length || !['company', 'website', 'source'].every(key => headers.includes(key))) {
    throw invalid('Use unique CSV headings with company, website and source columns.')
  }
  if (rows.length > 500) throw invalid('Import at most 500 contacts per file.')
  return rows.flatMap((cells, index) => {
    if (cells.every(value => !value.trim())) return []
    try {
      if (cells.length !== headers.length) throw invalid('The number of columns does not match the header.')
      return [contact(Object.fromEntries(headers.map((key, i) => [key, cells[i]])))]
    } catch (error) {
      const message = `CSV record ${index + 2}: ${error.message}`
      if (!issues) throw invalid(message)
      issues.push(message)
      return []
    }
  })
}

export function contactCsv(rows) {
  const safeCell = value => {
    const original = String(value ?? '')
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(original) ? "'" + original : original
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return [contactFields.join(','), ...rows.map(record => contactFields.map(key => safeCell(record[key])).join(','))].join('\r\n') + '\r\n'
}

export function product(input) {
  const slug = field(input.slug, 'slug', 100, true)
  if (storefrontListings.some(listing => listing.slug === slug)) throw invalid('This slug belongs to an existing storefront product.')
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw invalid('Use lowercase letters, numbers and hyphens for the slug.')
  const amount = field(input.price, 'price', 12, true)
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw invalid('Enter a positive USD price.')
  const image = field(input.image, 'image', 300, true)
  if (!/^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:webp|jpg|jpeg|png|avif)$/i.test(image)) throw invalid('Use a site product image under /images/.')
  const details = Object.fromEntries(Object.entries({ name: 120, description: 5000, seoTitle: 100, seoDescription: 180, alt: 180, sku: 80, category: 100, shipping: 1000 }).map(([key, max]) => [key, field(input[key], key, max, true)]))
  if (!['InStock', 'OutOfStock', 'PreOrder'].includes(input.availability)) throw invalid('Choose an availability status.')
  if (!['handmade', 'in-house'].includes(input.fulfillment)) throw invalid('Choose handmade or in-house fulfillment.')
  const taxCode = field(input.taxCode, 'Stripe tax code', 13)
  const lines = field(input.variantLines, 'variants', 2500)
  const variants = lines ? lines.split(/\r?\n/).map(line => {
    const [sku, label, price, quantity, ...extra] = line.split('|').map(part => part.trim())
    if (extra.length || !/^NP-BC-[A-Z0-9-]{1,48}$/.test(sku) || !label || label.length > 70 ||
        !/^\d{1,5}(?:\.\d{1,2})?$/.test(price) || Number(price) <= 0 || !/^\d{1,5}$/.test(quantity)) {
      throw invalid('Enter each variant as NP-BC-SKU | label | USD price | opening stock.')
    }
    return { sku, label, unitPriceCents: Math.round(Number(price) * 100), quantity: Number(quantity) }
  }) : []
  if (variants.length > 20 || new Set(variants.map(v => v.sku)).size !== variants.length) throw invalid('Use up to 20 distinct variant SKUs.')
  if (variants.length && !/^txcd_\d{8}$/.test(taxCode)) throw invalid('Enter a confirmed Stripe product tax code.')
  if (variants.length && Math.min(...variants.map(v => v.unitPriceCents)) !== Math.round(Number(amount) * 100)) throw invalid('The listing price must match the lowest variant price.')
  return { slug, details: { ...details, image, price: Number(amount).toFixed(2), availability: input.availability, fulfillment: input.fulfillment, taxCode, variants } }
}

export function revision(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw invalid('Reload the latest version and try again.')
  return value
}

export function supplierProduct(input) {
  const slug = field(input.slug, 'slug', 100, true)
  if (!/^(?!.*--)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || storefrontListings.some(row => row.slug === slug)) throw invalid('Choose a unique product slug.')
  const details = Object.fromEntries(Object.entries({ name:120, supplierSku:120, shipping:1000, qualityNotes:2000 }).map(([key,max]) =>
    [key,field(input[key],key,max,key === 'name' || key === 'supplierSku')]))
  for (const key of ['price','cost','freight','otherCost']) {
    const amount = field(input[key], key, 12)
    if (amount && !/^\d{1,6}(?:\.\d{1,2})?$/.test(amount)) throw invalid('Enter valid USD amounts.')
    details[key] = amount
  }
  const stock = field(input.supplierStock,'supplier stock',8)
  if (stock && !/^\d{1,8}$/.test(stock)) throw invalid('Enter supplier stock as a whole number.')
  return { slug, details: { ...details, supplierStock:stock, supplierId:uuid(input.supplierId),
    source:httpsUrl(input.source,'supplier product URL').href, fulfillment:'dropship' } }
}

export function uuid(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) throw invalid('Select a valid record.')
  return value
}
