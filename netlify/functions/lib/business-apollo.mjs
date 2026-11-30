import { invalid } from './business-input.mjs'

export async function searchApolloDomain(domain, key, fetchImpl = fetch) {
  if (!key) throw invalid('Apollo is optional. Configure a scoped key to search.', 503)
  const endpoint = new URL('https://api.apollo.io/api/v1/mixed_people/api_search')
  endpoint.searchParams.append('q_organization_domains_list[]', domain)
  for (const title of ['owner', 'buyer', 'purchasing manager', 'partnerships manager', 'wholesale manager']) {
    endpoint.searchParams.append('person_titles[]', title)
  }
  endpoint.searchParams.set('page', '1')
  endpoint.searchParams.set('per_page', '10')
  let response
  try {
    response = await fetchImpl(endpoint, { method: 'POST', headers: { 'x-api-key': key, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(8000) })
  } catch { throw invalid('Apollo could not be reached. Try again later.', 502) }
  if (response.status === 429) throw invalid('Apollo’s account limit was reached. Try again later.', 429)
  if ([401,403].includes(response.status)) throw invalid('Check Apollo key access and account eligibility.', 503)
  if (!response.ok) throw invalid('Apollo could not complete the search.', 502)
  const result = await response.json()
  if (!Array.isArray(result.people)) throw invalid('Apollo returned an unexpected response.', 502)
  return result.people.slice(0,10).map(person => ({
    name: [person.first_name,person.last_name_obfuscated].filter(value => typeof value === 'string').join(' ').slice(0,180),
    title: typeof person.title === 'string' ? person.title.slice(0,180) : '',
  }))
}
