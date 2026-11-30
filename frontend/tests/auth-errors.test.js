import assert from 'node:assert/strict';
import test from 'node:test';
import { signInErrorMessage } from '../src/services/authErrors.js';

test('closing or replacing the Google popup is treated as a cancel, not an error', () => {
  for (const code of ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']) {
    assert.equal(signInErrorMessage({ code }), '');
  }
});

test('blocked, offline and unknown failures get readable messages without Firebase codes', () => {
  assert.match(signInErrorMessage({ code: 'auth/popup-blocked' }), /pop-ups/);
  assert.match(signInErrorMessage({ code: 'auth/network-request-failed' }), /network/);
  assert.equal(signInErrorMessage({ code: 'auth/something-new' }), 'Sign-in failed. Please try again.');
  assert.equal(signInErrorMessage(new Error('boom')), 'Sign-in failed. Please try again.');
  assert.doesNotMatch(signInErrorMessage({ code: 'auth/popup-blocked' }), /auth\//);
});
