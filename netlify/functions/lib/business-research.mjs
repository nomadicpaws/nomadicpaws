import { randomUUID } from 'node:crypto'
import { invalid, parseContacts } from './business-input.mjs'

const representativeFields = ['representative','position','email','phone','source','researchedOn','verification','outreachStatus']
const hasContact = row => row.email || row.representative
const person = row => Object.fromEntries(representativeFields.map(key => [key,row[key] || '']))
const matches = (a,b) => a.email && b.email
  ? a.email.toLowerCase() === b.email.toLowerCase()
  : Boolean(a.representative && b.representative && a.representative.toLowerCase() === b.representative.toLowerCase())
const companyFields = ['category','location','description','partnership','notes','tags','representative','position','email','phone','source','researchedOn']

export function exportRows(contacts) {
  return contacts.flatMap(({ representatives = [], ...company }) => [
    company, ...representatives.filter(other => !matches(company, other)).map(other => ({ ...company, ...other })),
  ])
}

export async function researchImport(db, csv, apply = false) {
  const issues = []
  const entries = parseContacts(csv, issues)
  if (apply && issues.length) throw invalid('Fix the validation errors before importing.')
  const domains = [...new Set(entries.map(row => row.domain))].sort()
  const { rows } = await db.query(`SELECT id,domain,details FROM business_contacts WHERE domain=ANY($1::text[]) ORDER BY domain ${apply ? 'FOR UPDATE' : ''}`, [domains])
  const existing = new Map(rows.map(row => [row.domain,row]))
  const outcomes = []
  for (const domain of domains) {
    const rows = entries.filter(entry => entry.domain === domain)
    const stored = existing.get(domain)
    const details = structuredClone(stored?.details || rows[0])
    const prior = JSON.stringify(details)
    for (const entry of rows) {
      for (const key of companyFields) if (!details[key] && entry[key]) details[key] = entry[key]
      if (!hasContact(entry)) continue
      const representatives = details.representatives || (details.representatives = [])
      const known = representatives.find(other => matches(other,entry))
      if (known) {
        for (const key of representativeFields) if (!known[key] && entry[key]) known[key] = entry[key]
      } else if (!matches(details,entry) || !stored) representatives.push(person(entry))
    }
    const action = !stored ? 'new' : JSON.stringify(details) === prior ? 'unchanged' : 'update'
    outcomes.push({ domain, action, records: rows.length })
    if (!apply || action === 'unchanged') continue
    if (stored) await db.query('UPDATE business_contacts SET details=$2 WHERE id=$1',[stored.id,details])
    else {
      const inserted = await db.query('INSERT INTO business_contacts(id,domain,company,details) VALUES ($1,$2,$3,$4) ON CONFLICT (domain) DO NOTHING RETURNING id',
        [randomUUID(),domain,details.company,details])
      if (!inserted.rowCount) throw invalid('A company was added during the import. Preview the file again.',409)
    }
  }
  const counts = Object.fromEntries(['new','update','unchanged'].map(action => [action,outcomes.filter(row => row.action === action).length]))
  return { issues, outcomes, counts, target: JSON.stringify(counts) }
}
