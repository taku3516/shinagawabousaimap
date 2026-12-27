// Firebase SDK を使う本体。firebaseSync.ts から後読みされる（直接 import しない）
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import {
  CURRENT_DEVICE_ID,
  firebaseConfig,
  isFirebaseConfigured,
  type CloudSyncState,
} from './firebaseSync';
import type { SavedLayerPrefs } from './LayerManager';
import type { PinVisibilityPrefs, UserPin } from './userPins';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }
  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export function subscribeAuthState(
  listener: (user: User | null) => void
): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    listener(null);
    return () => {};
  }
  return onAuthStateChanged(fb.auth, listener);
}

export async function signInWithGoogle(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Firebase設定が環境変数に設定されていません');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await signInWithPopup(fb.auth, provider);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    // ポップアップがブロックされた環境（スマホPWAなど）ではリダイレクト方式へ自動フォールバック
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(fb.auth, provider);
      return;
    }
    // ユーザー自身がポップアップを閉じた場合はエラー表示しない
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return;
    }
    throw err;
  }
}

export async function signOutFromFirebase(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  await signOut(fb.auth);
}

function getUserSyncDocRef(db: Firestore, uid: string) {
  return doc(db, 'users', uid, 'sync', 'state');
}

function sanitizeCloudState(raw: unknown): CloudSyncState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<CloudSyncState>;

  const pins: UserPin[] = Array.isArray(data.pins)
    ? data.pins
        .filter(
          (p): p is UserPin =>
            Boolean(p) &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.longitude === 'number' &&
            typeof p.latitude === 'number' &&
            Array.isArray(p.tags)
        )
        .map((p) => ({
          id: p.id,
          name: p.name,
          tags: p.tags.filter((t): t is string => typeof t === 'string'),
          color: typeof p.color === 'string' ? p.color : '#f43f5e',
          note: typeof p.note === 'string' ? p.note : '',
          longitude: p.longitude,
          latitude: p.latitude,
          visible: p.visible !== false,
          createdAt:
            typeof p.createdAt === 'string'
              ? p.createdAt
              : new Date().toISOString(),
        }))
    : [];

  const pinVisibility: PinVisibilityPrefs = {
    globalVisible: data.pinVisibility?.globalVisible !== false,
    hiddenTags: Array.isArray(data.pinVisibility?.hiddenTags)
      ? data.pinVisibility.hiddenTags.filter(
          (t): t is string => typeof t === 'string'
        )
      : [],
  };

  const layers: SavedLayerPrefs = {
    enabled:
      data.layers?.enabled && typeof data.layers.enabled === 'object'
        ? data.layers.enabled
        : {},
    params:
      data.layers?.params && typeof data.layers.params === 'object'
        ? data.layers.params
        : {},
  };

  return {
    pins,
    pinVisibility,
    layers,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    updatedByDevice:
      typeof data.updatedByDevice === 'string' ? data.updatedByDevice : '',
  };
}

export async function loadCloudSyncState(
  uid: string
): Promise<CloudSyncState | null> {
  const fb = ensureFirebase();
  if (!fb) return null;
  const snap = await getDoc(getUserSyncDocRef(fb.db, uid));
  if (!snap.exists()) return null;
  return sanitizeCloudState(snap.data());
}

export async function saveCloudSyncState(
  uid: string,
  payload: Omit<CloudSyncState, 'updatedAt' | 'updatedByDevice'>
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;

  const docData: CloudSyncState = {
    pins: payload.pins.map((p) => ({
      ...p,
      visible: p.visible !== false,
    })),
    pinVisibility: {
      globalVisible: payload.pinVisibility.globalVisible !== false,
      hiddenTags: [...payload.pinVisibility.hiddenTags],
    },
    layers: {
      enabled: { ...payload.layers.enabled },
      params: { ...payload.layers.params },
    },
    updatedAt: Date.now(),
    updatedByDevice: CURRENT_DEVICE_ID,
  };

  await setDoc(getUserSyncDocRef(fb.db, uid), docData);
}

export function subscribeCloudSyncState(
  uid: string,
  onRemoteUpdate: (state: CloudSyncState) => void,
  onError: (err: Error) => void
): () => void {
  const fb = ensureFirebase();
  if (!fb) return () => {};

  return onSnapshot(
    getUserSyncDocRef(fb.db, uid),
    (snap) => {
      if (!snap.exists()) return;
      // 自分の端末からのローカルペンディング書き込みは無視
      if (snap.metadata.hasPendingWrites) return;
      const parsed = sanitizeCloudState(snap.data());
      if (!parsed) return;
      if (parsed.updatedByDevice === CURRENT_DEVICE_ID) return;
      onRemoteUpdate(parsed);
    },
    (err) => {
      onError(err);
    }
  );
}
