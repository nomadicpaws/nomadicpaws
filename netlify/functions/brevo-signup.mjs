const flows = {
  pack: { listIds: [3], path: '/cheetos-store/' },
  guides: { listIds: [3, 4], path: '/checklist/#training-guides' },
};

export const config = {
  rateLimit: { windowSize: 60, windowLimit: 6, aggregateBy: ['ip', 'domain'] },
};

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default async function signup(request) {
  if (request.method !== 'POST') return json({ error: 'Please submit the signup form.' }, 405);
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return json({ error: 'Please submit the signup form.' }, 415);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return json({ error: 'The signup is too long.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Please check the signup details.' }, 400);
  }
  if (!body || !Object.hasOwn(flows, body.flow)) {
    return json({ error: 'Please use a Nomadic Paws signup form.' }, 400);
  }

  const message = 'Check your inbox and confirm your email address to finish signing up.';
  if (body.company) return json({ message });
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const firstName = typeof body.firstName === 'string' ? body.firstName.trim().slice(0, 80) : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Please enter a valid email address.' }, 400);
  }

  const { BREVO_API_KEY, BREVO_DOI_TEMPLATE_ID } = process.env;
  const templateId = Number(BREVO_DOI_TEMPLATE_ID);
  if (!BREVO_API_KEY || !Number.isSafeInteger(templateId) || templateId < 1) {
    return json({ error: 'Email signup is temporarily unavailable. Please try again later.' }, 503);
  }

  const flow = flows[body.flow];
  try {
    const response = await fetch('https://api.brevo.com/v3/contacts/doubleOptinConfirmation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': BREVO_API_KEY },
      body: JSON.stringify({
        email,
        includeListIds: flow.listIds,
        redirectionUrl: new URL(flow.path, 'https://nomadicpaws.co').href,
        templateId,
        ...(firstName ? { attributes: { FIRSTNAME: firstName } } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return json({ message });
    if (response.status === 429) return json({ error: 'Please wait a moment and try again.' }, 429);
    console.error('Brevo signup HTTP status:', response.status);
  } catch {
    console.error('Brevo signup request failed.');
  }
  return json({ error: 'We could not start your signup. Please try again.' }, 502);
}
