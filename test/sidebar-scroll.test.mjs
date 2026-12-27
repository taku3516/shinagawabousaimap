import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../src/styles/app.css');
const tsx = read('../src/components/Sidebar/LayerPanel.tsx');
// 指定した見出しコメント直後の @media ブロックを取り出す
const block = (title) =>
  css.match(new RegExp(`/\\* ${title} \\*/\\s*@media [^{]+\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
const pc = block('PC：上の操作欄は固定し、下だけをスクロール');
const low = block('PC：高さが足りないときはパネル全体をスクロール');

test('PC では固定部分の下の領域だけがスクロールする', () => {
  assert.match(pc, /\.layer-sidebar > \.sidebar-scroll \{[^}]*overflow-y: auto;/);
  assert.doesNotMatch(pc, /\.layer-sidebar \{[^}]*overflow-y: auto;/);
});

test('PC ではレイヤー一覧を内側だけでスクロールさせない', () => {
  assert.match(pc, /\.sidebar-scroll \.layer-list \{[^}]*overflow: visible;/);
});

test('高さが足りない画面ではパネル全体をスクロールする', () => {
  assert.match(low, /\.layer-sidebar \{[^}]*overflow-y: auto;/);
  assert.match(low, /\.layer-sidebar > \.sidebar-scroll \{[^}]*display: contents;/);
});

test('分類タブは固定部分に置き、その下からスクロール領域にする', () => {
  assert.match(tsx, /sidebar-submode-bar[\s\S]*?className="sidebar-scroll"[\s\S]*?scenario-preset-bar/);
});

test('スマホではスクロール領域の枠を無いものとして扱う', () => {
  assert.match(css, /\n\.sidebar-scroll \{\s*display: contents;/);
  assert.match(css, /\.sidebar-scroll > \* \{\s*flex-shrink: 0 !important;/);
});
