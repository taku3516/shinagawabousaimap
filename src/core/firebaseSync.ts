import type { SavedLayerPrefs } from './LayerManager';
import type { PinVisibilityPrefs, UserPin } from './userPins';
import { createFirebaseFacade } from './firebaseFacade';

export interface CloudSyncState {
  pins: UserPin[];
  pinVisibility: PinVisibilityPrefs;
  layers: SavedLayerPrefs;
  updatedAt: number;
  updatedByDevice: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as
    | string
    | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as
    | string
    | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** 現在のタブ/端末を識別するセッションID（自分の書き込みエコーを無視するため） */
export const CURRENT_DEVICE_ID = `dev-${Date.now().toString(36)}-${Math.random()
  .toString(36)
  .slice(2, 8)}`;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

/**
 * ローカルの既存ピンとクラウドのピンをIDベースで統合（ローカル専用ピンを失わない）
 */
export function mergeLocalAndCloudPins(
  localPins: UserPin[],
  cloudPins: UserPin[]
): { merged: UserPin[]; hadLocalOnly: boolean } {
  const cloudIds = new Set(cloudPins.map((p) => p.id));
  const localOnly = localPins.filter((p) => !cloudIds.has(p.id));
  return {
    merged: [...cloudPins, ...localOnly],
    hadLocalOnly: localOnly.length > 0,
  };
}

// ここから下は SDK を後読みして実行する
export const {
  subscribeAuthState,
  signInWithGoogle,
  signOutFromFirebase,
  loadCloudSyncState,
  saveCloudSyncState,
  subscribeCloudSyncState,
} = createFirebaseFacade(() => import('./firebaseClient'));
