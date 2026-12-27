// vite-plugin-cesium が <head> に入れる Cesium.js は、そのままだと読み終わるまで
// 画面が描かれない。defer を付けて、描画を止めずに読み込ませる。
// defer とモジュールスクリプトは記述順に実行されるため、アプリより先に Cesium が動く。

/** @param {string} html @returns {string} */
export function deferCesiumScript(html) {
  return html.replace(/<script (src="[^"]*cesium\/Cesium\.js")/g, '<script defer $1');
}

/** @returns {import('vite').Plugin} */
export function deferCesium() {
  return {
    name: 'defer-cesium',
    transformIndexHtml: { order: 'post', handler: deferCesiumScript },
  };
}
