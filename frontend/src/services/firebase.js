import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { signInErrorMessage } from './authErrors';
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const auth = Object.values(config).every(Boolean) ? getAuth(initializeApp(config)) : null;
// Resolves to null when the user closes the popup; rejects with a readable message otherwise.
export async function logIn() {
  try {
    return await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    const message = signInErrorMessage(error);
    if (!message) return null;
    throw new Error(message);
  }
}
export async function logOut() {
  try {
    await signOut(auth);
  } catch {
    throw new Error('Sign-out failed. Please try again.');
  }
}
