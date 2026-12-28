import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

const LOCAL_SESSION_KEY = 'rukunin_local_auth_v1';

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
  provider: 'local' | 'firebase';
}

interface StoredLocalSession {
  token: string;
  user: {
    id: string;
    uid: string;
    email: string;
    fullName: string;
  };
}

let activeTenantIdHeader: string | null = null;
const authListeners = new Set<(user: AuthSessionUser | null) => void>();

function readLocalSession(): StoredLocalSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLocalSession;
    if (!parsed?.token || !parsed?.user?.uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalSession(session: StoredLocalSession | null) {
  if (typeof window === 'undefined') return;
  if (!session) {
    window.localStorage.removeItem(LOCAL_SESSION_KEY);
  } else {
    window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
  }
}

function getCurrentAuthUser(): AuthSessionUser | null {
  const local = readLocalSession();
  if (local) {
    return {
      uid: local.user.uid,
      email: local.user.email,
      displayName: local.user.fullName,
      provider: 'local',
    };
  }
  const fb = auth.currentUser;
  if (fb) {
    return {
      uid: fb.uid,
      email: fb.email || '',
      displayName: fb.displayName || fb.email?.split('@')[0] || 'Pengguna',
      provider: 'firebase',
    };
  }
  return null;
}

function notifyAuthListeners() {
  const current = getCurrentAuthUser();
  for (const cb of authListeners) {
    cb(current);
  }
}

export function subscribeAuthState(cb: (user: AuthSessionUser | null) => void): () => void {
  let lastKey: string | null = null;
  const wrappedCb = (user: AuthSessionUser | null) => {
    const nextKey = user ? `${user.provider}:${user.uid}` : 'null';
    if (nextKey === lastKey) return;
    lastKey = nextKey;
    cb(user);
  };
  authListeners.add(wrappedCb);

  const local = readLocalSession();
  if (local) {
    wrappedCb({
      uid: local.user.uid,
      email: local.user.email,
      displayName: local.user.fullName,
      provider: 'local',
    });
  }

  const unsubFb = onAuthStateChanged(auth, () => {
    notifyAuthListeners();
  });

  return () => {
    authListeners.delete(wrappedCb);
    unsubFb();
  };
}

export async function getActiveAuthToken(): Promise<string | null> {
  const local = readLocalSession();
  if (local?.token) return local.token;
  await auth.authStateReady();
  const fbUser = auth.currentUser;
  if (!fbUser) return null;
  return await fbUser.getIdToken();
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

async function postLocalAuth(path: string, payload: Record<string, unknown>) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || data?.error || `Autentikasi gagal (${res.status})`;
    throw new Error(message);
  }
  const session: StoredLocalSession = {
    token: data.token,
    user: data.user,
  };
  writeLocalSession(session);
  notifyAuthListeners();
  return session.user;
}

export const signInWithEmail = (email: string, password: string) =>
  postLocalAuth('/api/v1/auth/login', { email, password });

export const registerWithEmail = (email: string, password: string, fullName: string) =>
  postLocalAuth('/api/v1/auth/register', { email, password, fullName });

export const loginLocalDemo = (
  role: 'rt_chair' | 'treasurer' | 'resident' | 'super_admin' = 'rt_chair',
) => postLocalAuth('/api/v1/auth/demo-login', { role });

export const logOut = async () => {
  writeLocalSession(null);
  setActiveTenantHeader(null);
  void fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  if (auth.currentUser) {
    await signOut(auth);
  }
  notifyAuthListeners();
};

export function setActiveTenantHeader(tenantId: string | null) {
  activeTenantIdHeader = tenantId;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getActiveAuthToken();
  if (!token) {
    throw new Error('Anda belum masuk. Silakan login terlebih dahulu.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (activeTenantIdHeader) {
    headers.set('X-Tenant-Id', activeTenantIdHeader);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(input, { ...init, headers });
  if (res.status === 401 && readLocalSession()) {
    writeLocalSession(null);
    notifyAuthListeners();
  }
  return res;
}

export async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(input, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || data?.error || `Permintaan gagal (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}
