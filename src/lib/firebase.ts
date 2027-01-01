import type { Auth, User as FirebaseUser } from 'firebase/auth';

const LOCAL_SESSION_KEY = 'rukunin_local_auth_v1';
const FIREBASE_SESSION_HINT_KEY = 'rukunin_fb_auth_hint_v1';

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

interface FirebaseAuthBundle {
  auth: Auth;
  signInWithPopup: typeof import('firebase/auth').signInWithPopup;
  signOut: typeof import('firebase/auth').signOut;
  onAuthStateChanged: typeof import('firebase/auth').onAuthStateChanged;
  GoogleAuthProvider: typeof import('firebase/auth').GoogleAuthProvider;
}

let firebaseBundlePromise: Promise<FirebaseAuthBundle> | null = null;
let loadedFirebaseAuth: Auth | null = null;
let firebaseWatcherStarted = false;

async function loadFirebaseAuth(): Promise<FirebaseAuthBundle> {
  if (!firebaseBundlePromise) {
    firebaseBundlePromise = Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('../../firebase-config.json'),
    ]).then(([fbApp, fbAuth, configMod]) => {
      const firebaseConfig = configMod.default ?? configMod;
      const app = fbApp.getApps().length ? fbApp.getApp() : fbApp.initializeApp(firebaseConfig);
      const auth = fbAuth.getAuth(app);
      loadedFirebaseAuth = auth;
      return {
        auth,
        signInWithPopup: fbAuth.signInWithPopup,
        signOut: fbAuth.signOut,
        onAuthStateChanged: fbAuth.onAuthStateChanged,
        GoogleAuthProvider: fbAuth.GoogleAuthProvider,
      };
    });
  }
  return firebaseBundlePromise;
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

function hasFirebaseSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(FIREBASE_SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setFirebaseSessionHint(active: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(FIREBASE_SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(FIREBASE_SESSION_HINT_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function mapFirebaseUser(fb: FirebaseUser | null): AuthSessionUser | null {
  if (!fb) return null;
  return {
    uid: fb.uid,
    email: fb.email || '',
    displayName: fb.displayName || fb.email?.split('@')[0] || 'Pengguna',
    provider: 'firebase',
  };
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
  return mapFirebaseUser(loadedFirebaseAuth?.currentUser ?? null);
}

function notifyAuthListeners() {
  const current = getCurrentAuthUser();
  for (const cb of authListeners) {
    cb(current);
  }
}

function ensureFirebaseAuthListener() {
  if (firebaseWatcherStarted) return;
  firebaseWatcherStarted = true;
  void loadFirebaseAuth()
    .then(({ auth, onAuthStateChanged }) => {
      onAuthStateChanged(auth, (fbUser) => {
        setFirebaseSessionHint(Boolean(fbUser));
        notifyAuthListeners();
      });
    })
    .catch(() => {
      firebaseWatcherStarted = false;
    });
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
  } else if (hasFirebaseSessionHint()) {
    ensureFirebaseAuthListener();
  } else {
    // Immediately unblock first paint on public landing/auth pages without waiting for Firebase SDK
    wrappedCb(null);
  }

  return () => {
    authListeners.delete(wrappedCb);
  };
}

export async function getActiveAuthToken(): Promise<string | null> {
  const local = readLocalSession();
  if (local?.token) return local.token;
  if (!hasFirebaseSessionHint() && !loadedFirebaseAuth) return null;
  const { auth } = await loadFirebaseAuth();
  await auth.authStateReady();
  const fbUser = auth.currentUser;
  if (!fbUser) return null;
  return await fbUser.getIdToken();
}

export const signInWithGoogle = async () => {
  ensureFirebaseAuthListener();
  const { auth, signInWithPopup, GoogleAuthProvider } = await loadFirebaseAuth();
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  setFirebaseSessionHint(true);
  notifyAuthListeners();
  return cred;
};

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

export interface LoginDirectoryTenant {
  id: string;
  name: string;
  district: string | null;
  city: string | null;
}

export interface LoginDirectoryMember {
  userId: string;
  fullName: string;
  houseCode: string | null;
}

export async function fetchLoginDirectoryTenants(): Promise<LoginDirectoryTenant[]> {
  const res = await fetch('/api/v1/public/login-directory/tenants');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Gagal memuat daftar lingkungan RT.');
  }
  return Array.isArray(data.tenants) ? data.tenants : [];
}

export async function fetchLoginDirectoryMembers(
  tenantId: string,
  query = '',
): Promise<{ total: number; members: LoginDirectoryMember[] }> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  const res = await fetch(`/api/v1/public/login-directory/tenants/${encodeURIComponent(tenantId)}/members${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Gagal memuat daftar warga.');
  }
  return {
    total: Number(data.total) || 0,
    members: Array.isArray(data.members) ? data.members : [],
  };
}

export const signInWithEmail = (email: string, password: string) =>
  postLocalAuth('/api/v1/auth/login', { email, password });

export const signInByMember = (tenantId: string, userId: string, password: string) =>
  postLocalAuth('/api/v1/auth/login-by-member', { tenantId, userId, password });

export const registerWithEmail = (email: string, password: string, fullName: string) =>
  postLocalAuth('/api/v1/auth/register', { email, password, fullName });

export const changeOwnPassword = (currentPassword: string, newPassword: string) =>
  apiJson<{ ok: boolean; message: string }>('/api/v1/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });

export const loginLocalDemo = (
  role: 'rt_chair' | 'treasurer' | 'resident' = 'rt_chair',
) => postLocalAuth('/api/v1/auth/demo-login', { role });

export const logOut = async () => {
  writeLocalSession(null);
  setFirebaseSessionHint(false);
  setActiveTenantHeader(null);
  void fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  if (loadedFirebaseAuth?.currentUser) {
    const { auth, signOut } = await loadFirebaseAuth();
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
