import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.readonly',
];

let cachedAuth: Auth | null = null;
let cachedProvider: GoogleAuthProvider | null = null;

function getWorkspaceAuth(): { auth: Auth; provider: GoogleAuthProvider } {
  if (!cachedAuth || !cachedProvider) {
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedAuth = getAuth(app);
    cachedProvider = new GoogleAuthProvider();
    for (const scope of WORKSPACE_SCOPES) {
      cachedProvider.addScope(scope);
    }
    cachedProvider.setCustomParameters({ prompt: 'consent' });
  }
  return { auth: cachedAuth, provider: cachedProvider };
}

// Strictly in-memory token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthClear?: () => void
) {
  try {
    const { auth } = getWorkspaceAuth();
    return onAuthStateChanged(auth, (user) => {
      if (user && cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthClear?.();
      }
    });
  } catch {
    onAuthClear?.();
    return () => {};
  }
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  const { auth, provider } = getWorkspaceAuth();
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in did not return a Workspace access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutWorkspace(): Promise<void> {
  cachedAccessToken = null;
  try {
    const { auth } = getWorkspaceAuth();
    await auth.signOut();
  } catch {
    // ignore if auth was not initialized
  }
}
