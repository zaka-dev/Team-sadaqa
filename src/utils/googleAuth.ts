import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Strictly least-privilege scope for bilateral Google Sheets synchronization
export const SHEETS_OAUTH_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

// Access token is kept strictly in memory (never in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export interface GoogleAuthSession {
  user: User;
  accessToken: string;
}

export function initAuth(onUserChange: (user: User | null, hasToken: boolean) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      onUserChange(null, false);
      return;
    }
    onUserChange(user, Boolean(cachedAccessToken));
  });
}

export async function googleSignIn(): Promise<GoogleAuthSession> {
  const provider = new GoogleAuthProvider();
  provider.addScope(SHEETS_OAUTH_SCOPE);
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;

  if (!token) {
    throw new Error(
      'Accesso Google riuscito ma permesso Google Sheets non concesso. Riprova accettando i permessi richiesti.'
    );
  }

  cachedAccessToken = token;
  return {
    user: result.user,
    accessToken: token,
  };
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export function getCurrentFirebaseUser(): User | null {
  return auth.currentUser;
}
