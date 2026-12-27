// Firebase SDK（約 700KB）を起動時に読み込まないための窓口。
// 最初に使うときに本体を import し、呼び出しをそのまま渡す。
import type * as Client from './firebaseClient';

export type FirebaseClient = typeof Client;

type AuthListener = Parameters<FirebaseClient['subscribeAuthState']>[0];

export function createFirebaseFacade(load: () => Promise<FirebaseClient>) {
  let pending: Promise<FirebaseClient> | null = null;
  // 認証状態の購読者と、その解除関数（未接続の間は null）
  const authListeners = new Map<AuthListener, (() => void) | null>();

  function getClient(): Promise<FirebaseClient> {
    pending ??= load().catch((err: unknown) => {
      // 失敗は持ち越さず、次の操作で再試行できるようにする
      pending = null;
      throw err;
    });
    return pending.then((client) => {
      authListeners.forEach((unsubscribe, listener) => {
        if (!unsubscribe) {
          authListeners.set(listener, client.subscribeAuthState(listener));
        }
      });
      return client;
    });
  }

  return {
    subscribeAuthState(listener: AuthListener): () => void {
      authListeners.set(listener, null);
      getClient().catch((err: unknown) => {
        console.error('[Firebase] 読み込みに失敗しました:', err);
        // 「確認中」のまま止まらないよう、未ログインとして扱う
        if (authListeners.has(listener)) listener(null);
      });
      return () => {
        authListeners.get(listener)?.();
        authListeners.delete(listener);
      };
    },

    async signInWithGoogle(): Promise<void> {
      await (await getClient()).signInWithGoogle();
    },

    async signOutFromFirebase(): Promise<void> {
      await (await getClient()).signOutFromFirebase();
    },

    async loadCloudSyncState(
      ...args: Parameters<FirebaseClient['loadCloudSyncState']>
    ) {
      return (await getClient()).loadCloudSyncState(...args);
    },

    async saveCloudSyncState(
      ...args: Parameters<FirebaseClient['saveCloudSyncState']>
    ): Promise<void> {
      await (await getClient()).saveCloudSyncState(...args);
    },

    subscribeCloudSyncState(
      ...[uid, onRemoteUpdate, onError]: Parameters<
        FirebaseClient['subscribeCloudSyncState']
      >
    ): () => void {
      let cancelled = false;
      let unsubscribe: (() => void) | null = null;
      getClient()
        .then((client) => {
          if (cancelled) return;
          unsubscribe = client.subscribeCloudSyncState(uid, onRemoteUpdate, onError);
        })
        .catch((err: Error) => {
          if (!cancelled) onError(err);
        });
      return () => {
        cancelled = true;
        unsubscribe?.();
      };
    },
  };
}
