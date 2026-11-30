// B4: map Firebase sign-in failures to user-facing outcomes.
// Closing or replacing the Google popup is a user choice, not an error.
const CANCELED = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);
const MESSAGES = {
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'Sign-in failed because the network is unavailable. Check your connection and try again.',
  'auth/unauthorized-domain': 'Sign-in is not enabled for this web address yet.',
  'auth/operation-not-allowed': 'Google sign-in is not enabled for this app yet.',
  'auth/too-many-requests': 'Too many sign-in attempts. Wait a moment and try again.',
  'auth/internal-error': 'Sign-in failed. Please try again.',
};

export function signInErrorMessage(error) {
  if (CANCELED.has(error?.code)) return '';
  return MESSAGES[error?.code] || 'Sign-in failed. Please try again.';
}
