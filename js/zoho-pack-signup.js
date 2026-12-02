(function () {
  // Existing pages share this entry point for Pack signups.
  async function submit({ email, firstName = '', company = '', flow = 'pack' }) {
    if (!email) throw new Error('Please enter your email address.');
    const response = await fetch('/.netlify/functions/brevo-signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flow, email, firstName, company }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || (response.status === 429
        ? 'Please wait a moment and try again.'
        : 'We could not start your signup. Please try again.'));
    }
    return result;
  }

  window.NomadicPawsPackSignup = { submit };
})();
