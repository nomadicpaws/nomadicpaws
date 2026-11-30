import { CATALOG } from './commerce-catalog.mjs'

const descriptions = {
  'NP-PEZ-BUNDLE3': 'Try Lionfish Sticks, Nilgai Antelope Heart, and Silver Carp Chips together in the Nomadic Paws Trail Pack.',
  'NP-PEZ-LION': 'Single-ingredient lionfish treats from Pezzy, with a crisp texture and a seafood flavor.',
  'NP-PEZ-NILGAI': 'Single-ingredient nilgai antelope heart treats from Pezzy.',
  'NP-PEZ-CARP': 'Single-ingredient silver carp chips from Pezzy, with a crunchy texture.',
  'NP-PEZ-DEVIL': 'Single-ingredient devil fish strips from Pezzy.',
}

export const storefrontListings = CATALOG.map(product => {
  const slug = product.id === 'pezzy-devil-fish-strips-preorder' ? 'pezzy-devil-fish-strips' : product.id
  const description = descriptions[product.sku]
  const packages = product.components ? CATALOG.filter(item => item.sku in product.components) : [product]
  const [primary, ...gallery] = packages.map(item => ({ image: item.image, alt: item.name + ' package' }))
  return {
    slug, storefrontProduct: product,
    details: { name: product.name, description, seoTitle: product.name + ' | Nomadic Paws',
      seoDescription: description, category: 'Pet Treats', ...primary, sku: product.sku, gallery,
      price: (product.unitPriceCents / 100).toFixed(2), availability: 'OutOfStock',
      shipping: 'Shipping and applicable tax are shown at checkout.',
      journal: { path: '/trail-journal/2026-08-09-how-to-leash-train-a-cat-what-worked-for-cheeto', title: 'How to Leash Train a Cat: What Worked for Cheeto' } },
  }
})

export function withStorefrontListings(rows) {
  return [...storefrontListings, ...rows.filter(row => !storefrontListings.some(listing => listing.slug === row.slug))]
}
