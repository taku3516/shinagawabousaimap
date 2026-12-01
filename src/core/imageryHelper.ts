import * as Cesium from 'cesium';

/** 品川区および隣接エリアをカバーする矩形範囲 */
export const SHINAGAWA_RECTANGLE = Cesium.Rectangle.fromDegrees(
  139.67,
  35.56,
  139.79,
  35.65
);

/** 関東広域（ベースマップ用） */
export const TOKYO_WIDE_RECTANGLE = Cesium.Rectangle.fromDegrees(
  138.8,
  34.8,
  140.9,
  36.5
);

interface GsiProviderOptions {
  url: string;
  credit: string;
  minimumLevel?: number;
  maximumLevel?: number;
  rectangle?: Cesium.Rectangle;
}

/**
 * 国土地理院XYZタイル用の UrlTemplateImageryProvider を安全に生成します。
 * - minimumLevel と rectangle を制限することで、対象外領域への無駄な404リクエストを防止
 * - errorEvent にハンドラを登録することで、データが存在しない領域（浸水なしエリア等）の
 *   空タイル404によるコンソールエラー大量出力を抑制
 */
export function createGsiImageryProvider(
  options: GsiProviderOptions
): Cesium.UrlTemplateImageryProvider {
  const provider = new Cesium.UrlTemplateImageryProvider({
    url: options.url,
    credit: new Cesium.Credit(options.credit),
    minimumLevel: options.minimumLevel ?? 5,
    maximumLevel: options.maximumLevel ?? 17,
    rectangle: options.rectangle ?? SHINAGAWA_RECTANGLE,
  });

  // リスナーを登録することでCesiumデフォルトのコンソールエラー出力を抑止
  provider.errorEvent.addEventListener(() => {
    // ハザードマップではリスク外エリアにタイルが存在しない(404)のが正常仕様
  });

  return provider;
}
