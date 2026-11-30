# Existing inventory and shopping readiness

The scratcher is paused and excluded from shopping feeds. Use the existing Pezzy inventory for the next storefront release. Keep the launch signup intact.

## Before enabling organic listings

1. Approve releasing standalone product pages. Check HTTP 200, canonical tags, robots, Product and Offer markup, price and stock for each production URL. Run a complete Stripe sandbox order and verify release of an abandoned reservation. The protected review preview deliberately blocks indexing.
2. Confirm shipping destinations, rates, dispatch timing and delivery ranges. Confirm the food return policy, damaged or incorrect order process, refund timing, legal seller identity, and customer contact details. The storefront already communicates shipping through checkout and encodes product return restrictions. Publish reviewed shipping, returns and contact pages, then link them in the footer. Do not infer exceptions or delivery promises from markup.
3. Verify the existing nomadicpaws.co Domain property in Google Search Console, or verify ownership using its DNS record. Submit /sitemap.xml and inspect each production product URL. Search Console verification and index coverage require owner account access. [Ownership verification](https://support.google.com/webmasters/answer/9008080) · [URL Inspection](https://support.google.com/webmasters/answer/12482179)
4. Confirm Pezzy UPC/GTIN and supplier MPN where assigned. Supply the actual identifiers and evaluate the package photos against channel image guidelines. The Trail Pack uses three package images and is omitted from syndication until a single bundle image and bundle identifiers are reviewed.
5. Set SHOPPING_FEED_ENABLED=true only in the production Functions context after site and feed approval. In Merchant Center, claim the domain, set shipping and returns, then add https://nomadicpaws.co/feeds/products.xml as a scheduled source for free listings. No paid ads or feed submissions are enabled by this code. [Google product data specification](https://support.google.com/merchants/answer/7052112)
6. In Bing Webmaster Tools import the verified Search Console property or verify the site directly, then submit the sitemap. This is a search-indexing workflow. In a Pinterest business account, claim the website and test the same public XML as an RSS retail data source after reviewing policy pages, image quality and diagnostics. [Bing Webmaster Tools](https://www.bing.com/webmasters/) · [Pinterest retail catalog requirements](https://help.pinterest.com/en/business/article/before-you-get-started-with-catalogs)

The XML response reads current stock and prices on each fetch. It includes the four existing single-SKU Pezzy products, marks zero available stock as out of stock, and excludes inactive, unknown and draft items. Platform recrawl timing controls when shoppers see a change. Add variant feed support only when each variant has its own selectable landing URL and the required channel identifiers.

## Dropshipping preparation

- CJdropshipping. Vet actual shortlisted SKU variants against U.S. warehouse availability, real freight calculation, handling times, documentation, returns and sample inspection. Use read-only catalog, stock and freight calls first. Keep order submission and tracking writes disabled until supplier approval and a protected test. [CJ developer documentation](https://developers.cjdropshipping.com/)
- Phillips/Endless Aisles and Pet Stores USA. Compare domestic service regions, trade account requirements, branded packing, return terms, inventory refresh and ongoing fees. Ask for a cost and freight quote for the same destinations before selecting a supplier. [Endless Aisles API](https://docs.endlessaisles.io/) · [Pet Stores USA dropshipping](https://petstoresusa.com/drop-shipping/)
- Direct sources. Evaluate Sturdi Products for carriers and Cat Dancer for enrichment. Keep quoted wholesale terms and fulfillment commitments distinct from public retail prices. [Sturdi Products](https://sturdiproducts.com/) · [Cat Dancer](https://catdancer.com/)

For each opportunity capture supplier SKU, warehouse, purchase cost, freight, duties, packaging, payment fees, return allowance, stock timestamp, estimated delivery, sample result and proposed retail price. Gross contribution equals retail less landed cost, payment fees, and return allowance. Only reviewed products from approved suppliers may advance. Future mixed carts need a customer-facing shipping split, supplier-specific fulfillment assignments, idempotent submission, tracking, and synchronization that handles stale stock.

## Trail Journal

Keep the Pezzy story in draft pending editorial approval. Its product links now point to the standalone pages. The product pages point to the published leash-training article. Next content topics include choosing cat training rewards, packing treats for a day hike, and the story behind invasive-species pet treats. Use published facts and the existing affiliate disclosure.
