import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFirebaseFacade } from '../src/core/firebaseFacade.ts';

const tick = () => new Promise((resolve) => setImmediate(resolve));

// SDK の代わりになる偽クライアント。呼び出しを calls に記録する
function fakeClient(calls) {
  return {
    subscribeAuthState: (listener) => {
      calls.push('subscribeAuth');
      listener('user');
      return () => calls.push('unsubscribeAuth');
    },
    signInWithGoogle: async () => calls.push('signIn'),
    subscribeCloudSyncState: () => {
      calls.push('subscribeSync');
      return () => calls.push('unsubscribeSync');
    },
  };
}

test('呼び出すまで SDK を読み込まず、読み込みは 1 回だけ', async () => {
  let loads = 0;
  const facade = createFirebaseFacade(async () => (loads++, fakeClient([])));
  assert.equal(loads, 0);
  await Promise.all([facade.signInWithGoogle(), facade.signInWithGoogle()]);
  assert.equal(loads, 1);
});

test('読み込み後に認証状態を通知し、解除できる', async () => {
  const calls = [];
  const seen = [];
  const facade = createFirebaseFacade(async () => fakeClient(calls));
  const unsubscribe = facade.subscribeAuthState((user) => seen.push(user));
  await tick();
  unsubscribe();
  assert.deepEqual(seen, ['user']);
  assert.deepEqual(calls, ['subscribeAuth', 'unsubscribeAuth']);
});

test('読み込み前に解除した購読は、開始しない', async () => {
  const calls = [];
  const facade = createFirebaseFacade(async () => fakeClient(calls));
  facade.subscribeAuthState(() => {})();
  facade.subscribeCloudSyncState('uid', () => {}, () => {})();
  await tick();
  assert.deepEqual(calls, []);
});

test('読み込みに失敗したら未ログイン扱いにし、ログイン操作で再試行して監視を始める', async () => {
  const calls = [];
  const seen = [];
  let loads = 0;
  const facade = createFirebaseFacade(async () => {
    if (++loads === 1) throw new Error('offline');
    return fakeClient(calls);
  });
  facade.subscribeAuthState((user) => seen.push(user));
  await tick();
  assert.deepEqual(seen, [null]);
  await facade.signInWithGoogle();
  assert.deepEqual(seen, [null, 'user']);
  assert.deepEqual(calls, ['subscribeAuth', 'signIn']);
});

test('同期の監視で読み込みに失敗したら onError に渡す', async () => {
  const errors = [];
  const facade = createFirebaseFacade(async () => {
    throw new Error('offline');
  });
  facade.subscribeCloudSyncState('uid', () => {}, (e) => errors.push(e.message));
  await tick();
  assert.deepEqual(errors, ['offline']);
});

test('起動時に読み込まれるモジュールは Firebase SDK を直接 import しない', () => {
  const source = fs.readFileSync(new URL('../src/core/firebaseSync.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^import (?!type)[^;]*from 'firebase\//m);
});
