import { VectorTile } from '@mapbox/vector-tile';
import * as Cesium from 'cesium';
import * as PbfNamespace from 'pbf';
import { SHINAGAWA_RECTANGLE } from './imageryHelper';

type PbfInstance = ConstructorParameters<typeof VectorTile>[0];
type PbfConstructor = new (buf: ArrayBuffer | Uint8Array) => PbfInstance;

const PbfCtor: PbfConstructor =
  (PbfNamespace as unknown as { default?: PbfConstructor }).default ??
  (PbfNamespace as unknown as { Pbf?: PbfConstructor }).Pbf ??
  (PbfNamespace as unknown as PbfConstructor);

export interface MvtStyleFn {
  (properties: Record<string, unknown>, geomType: number): {
    fill?: string;
    stroke?: string;
    lineWidth?: number;
  };
}

export interface MvtProviderOptions {
  urlTemplate: string;
  credit: string;
  styleFn: MvtStyleFn;
  minimumLevel?: number;
  maximumLevel?: number;
  rectangle?: Cesium.Rectangle;
}

/**
 * Mapbox Vector Tiles (.mvt) を Cesium ImageryProvider として描画する軽量プロバイダ。
 * PLATEAU の都市計画（防火地域・用途地域・高度地区）・土地利用・区域・道路・土砂災害MVTを
 * 256x256 Canvas へリアルタイムにラスタライズし、空タイル(404)は透明タイルとしてエラーゼロで処理します。
 */
export class PlateauMvtImageryProvider {
  readonly tilingScheme: Cesium.WebMercatorTilingScheme;
  readonly tileWidth = 256;
  readonly tileHeight = 256;
  readonly minimumLevel: number;
  readonly maximumLevel: number;
  readonly rectangle: Cesium.Rectangle;
  readonly credit: Cesium.Credit;
  readonly errorEvent = new Cesium.Event();
  readonly hasAlphaChannel = true;
  readonly ready = true;
  readonly readyPromise: Promise<boolean>;

  private readonly urlTemplate: string;
  private readonly styleFn: MvtStyleFn;
  private readonly emptyCanvas: HTMLCanvasElement;

  constructor(options: MvtProviderOptions) {
    this.urlTemplate = options.urlTemplate;
    this.styleFn = options.styleFn;
    this.tilingScheme = new Cesium.WebMercatorTilingScheme();
    this.minimumLevel = options.minimumLevel ?? 11;
    this.maximumLevel = options.maximumLevel ?? 16;
    this.rectangle = options.rectangle ?? SHINAGAWA_RECTANGLE;
    this.credit = new Cesium.Credit(options.credit);
    this.readyPromise = Promise.resolve(true);

    this.emptyCanvas = document.createElement('canvas');
    this.emptyCanvas.width = 1;
    this.emptyCanvas.height = 1;
  }

  getTileCredits(): Cesium.Credit[] {
    return [this.credit];
  }

  requestImage(
    x: number,
    y: number,
    level: number
  ): Promise<HTMLCanvasElement> {
    if (level < this.minimumLevel || level > this.maximumLevel) {
      return Promise.resolve(this.emptyCanvas);
    }

    const url = this.urlTemplate
      .replace('{z}', String(level))
      .replace('{x}', String(x))
      .replace('{y}', String(y));

    return fetch(url)
      .then(async (res) => {
        if (!res.ok) return this.emptyCanvas;
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0) return this.emptyCanvas;
        return this.renderMvtToCanvas(buf);
      })
      .catch(() => this.emptyCanvas);
  }

  pickFeatures(): undefined {
    return undefined;
  }

  private renderMvtToCanvas(buf: ArrayBuffer): HTMLCanvasElement {
    const tile = new VectorTile(new PbfCtor(buf));
    const canvas = document.createElement('canvas');
    canvas.width = this.tileWidth;
    canvas.height = this.tileHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return this.emptyCanvas;

    for (const layerName of Object.keys(tile.layers)) {
      const layer = tile.layers[layerName];
      const scale = this.tileWidth / layer.extent;

      for (let i = 0; i < layer.length; i++) {
        const feature = layer.feature(i);
        const geom = feature.loadGeometry();
        const style = this.styleFn(
          feature.properties as Record<string, unknown>,
          feature.type
        );

        ctx.beginPath();
        for (const ring of geom) {
          if (ring.length === 0) continue;
          ctx.moveTo(ring[0].x * scale, ring[0].y * scale);
          for (let j = 1; j < ring.length; j++) {
            ctx.lineTo(ring[j].x * scale, ring[j].y * scale);
          }
          if (feature.type === 3) {
            ctx.closePath();
          }
        }

        if (feature.type === 3 && style.fill) {
          ctx.fillStyle = style.fill;
          ctx.fill('evenodd');
        }
        if (style.stroke) {
          ctx.strokeStyle = style.stroke;
          ctx.lineWidth = style.lineWidth ?? 1.2;
          ctx.stroke();
        }
      }
    }

    return canvas;
  }
}
