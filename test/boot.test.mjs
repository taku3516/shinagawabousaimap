import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { deferCesiumScript } from '../scripts/defer-cesium.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Cesium.js の script タグに defer を付ける', () => {
  const out = deferCesiumScript('<script src="/base/cesium/Cesium.js"></script>');
  assert.equal(out, '<script defer src="/base/cesium/Cesium.js"></script>');
});

test('他の script タグは変更しない', () => {
  const tag = '<script type="module" src="/assets/index.js"></script>';
  assert.equal(deferCesiumScript(tag), tag);
});

test('React 起動前の #root に読み込み中表示がある', () => {
  assert.match(html, /<div id="root">\s*<div id="boot"[^>]*role="status"/);
});

// index.html 内の監視スクリプトを、最小限の偽 DOM で実行する
function runGuard({ mounted = false } = {}) {
  const code = html.match(/<script id="boot-guard">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(code, 'boot-guard スクリプトがありません');
  const message = { textContent: '読み込み中' };
  const retry = { hidden: true };
  const spinner = { hidden: false };
  const listeners = {};
  const timers = [];
  vm.runInNewContext(code, {
    document: {
      getElementById: (id) =>
        mounted ? null : { 'boot-message': message, 'boot-retry': retry, 'boot-spinner': spinner }[id] ?? null,
    },
    window: { addEventListener: (type, fn) => (listeners[type] = fn) },
    setTimeout: (fn) => timers.push(fn),
  });
  return { spinner, message, retry, listeners, timers };
}

test('スクリプトの取得に失敗したら、失敗の案内と再読み込みボタンを出す', () => {
  const g = runGuard();
  g.listeners.error({ target: { tagName: 'SCRIPT' } });
  assert.match(g.message.textContent, /読み込めませんでした/);
  assert.equal(g.retry.hidden, false);
  assert.equal(g.spinner.hidden, true);
});

test('画像など、スクリプト以外の取得失敗では案内を変えない', () => {
  const g = runGuard();
  g.listeners.error({ target: { tagName: 'IMG' } });
  assert.equal(g.message.textContent, '読み込み中');
});

test('時間がかかる場合は、その旨と再読み込みボタンを出す', () => {
  const g = runGuard();
  g.timers.forEach((fn) => fn());
  assert.match(g.message.textContent, /時間がかかって/);
  assert.equal(g.retry.hidden, false);
});

test('失敗の案内は、後から時間切れの文言で上書きしない', () => {
  const g = runGuard();
  g.listeners.error({ target: { tagName: 'SCRIPT' } });
  g.timers.forEach((fn) => fn());
  assert.match(g.message.textContent, /読み込めませんでした/);
});

test('アプリ起動後は何もしない', () => {
  const g = runGuard({ mounted: true });
  assert.doesNotThrow(() => g.timers.forEach((fn) => fn()));
  assert.equal(g.retry.hidden, true);
});
