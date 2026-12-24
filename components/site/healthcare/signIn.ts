/** Sends a patient to the platform's sign-in and back to the page they came from. */
export function goToSignIn(kind: 'signin' | 'signup', returnPath: string) {
  const back = new URL(returnPath, window.location.origin).toString();
  const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const target = new URL(local ? `/${kind}` : `https://auth.salesmanpro.store/${kind}`, window.location.origin);
  target.searchParams.set('callbackUrl', back);
  window.location.href = target.toString();
}
