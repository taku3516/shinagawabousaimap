import type { DisasterLayer } from '../core/types';
import { FireSpreadLayer } from './FireSpreadLayer';
import { LiquefactionLayer } from './LiquefactionLayer';
import { ChochomokuBorderLayer } from './base/ChochomokuBorderLayer';
import { ChokaiBorderLayer } from './base/ChokaiBorderLayer';
import { FiveDistrictsLayer } from './base/FiveDistrictsLayer';
import { PlateauBuildingLayer } from './base/PlateauBuildingLayer';
import { PlateauInfra3DLayer } from './base/PlateauInfra3DLayer';
import { PlateauUrbanPlanMvtLayer } from './base/PlateauUrbanPlanMvtLayer';
import { ShinagawaBorderLayer } from './base/ShinagawaBorderLayer';
import { EmergencyRouteLayer } from './earthquake/EmergencyRouteLayer';
import { FirefightingAssetsLayer } from './earthquake/FirefightingAssetsLayer';
import { SeismicIntensityLayer } from './earthquake/SeismicIntensityLayer';
import { StayAndEvacRouteLayer } from './earthquake/StayAndEvacRouteLayer';
import { DisasterBaseHospitalLayer } from './facility/DisasterBaseHospitalLayer';
import { DisasterRadioLayer } from './facility/DisasterRadioLayer';
import { FireStationLayer } from './facility/FireStationLayer';
import { KitakuSupportLayer } from './facility/KitakuSupportLayer';
import { MedicalAidLayer } from './facility/MedicalAidLayer';
import { ParkLayer } from './facility/ParkLayer';
import { PoliceStationLayer } from './facility/PoliceStationLayer';
import { PublicWifiLayer } from './facility/PublicWifiLayer';
import { SecondaryShelterLayer } from './facility/SecondaryShelterLayer';
import { ShelterLayer } from './facility/ShelterLayer';
import { TempStayFacilityLayer } from './facility/TempStayFacilityLayer';
import { TransitLandmarkLayer } from './facility/TransitLandmarkLayer';
import { WaterStationLayer } from './facility/WaterStationLayer';
import { LandslideHazardLayer } from './landslide/LandslideHazardLayer';
import { Flood3DLayer } from './water/Flood3DLayer';
import { FloodDurationLayer } from './water/FloodDurationLayer';
import { HighTide3DLayer } from './water/HighTide3DLayer';
import { SandbagStationLayer } from './water/SandbagStationLayer';

/**
 * 災害・都市レイヤー登録レジストリ（プラグイン方式）
 *
 * 【拡張方法】
 * 新しい災害レイヤー（例: 液状化、火災延焼、リアルタイム河川水位センサー等）を追加したい場合は、
 * 1. `DisasterLayer` インターフェースを実装したクラスを `src/layers/<category>/` に1ファイル作成
 * 2. 下記の `createDefaultLayers()` 配列に `new YourNewLayer()` を1行追加
 * これだけでサイドバーUI・動的コントロール・凡例・Cesiumライフサイクル管理に自動統合されます。
 *
 * 【削除・無効化方法】
 * 不要なレイヤーはこの配列から該当行をコメントアウトまたは削除するだけでアプリ全体から綺麗に外せます。
 */
export function createDefaultLayers(): DisasterLayer[] {
  return [
    // 水害（洪水・高潮・浸水継続時間・水防用土のう置場：すべて公式実データ）
    new Flood3DLayer(),
    new HighTide3DLayer(),
    new FloodDurationLayer(),
    new SandbagStationLayer(),

    // 地震・想定震度・液状化・火災延焼・地区内残留・緊急輸送・初期消火（すべて公式実データ）
    new SeismicIntensityLayer(),
    new LiquefactionLayer(),
    new FireSpreadLayer(),
    new StayAndEvacRouteLayer(),
    new EmergencyRouteLayer(),
    new FirefightingAssetsLayer(),

    // 土砂災害
    new LandslideHazardLayer(),

    // 避難所・二次避難所・給水・災害拠点病院・医療救護・一時滞在・帰宅支援・消防・警察・Wi-Fi・防災無線・公園・鉄道
    new ShelterLayer(),
    new SecondaryShelterLayer(),
    new WaterStationLayer(),
    new DisasterBaseHospitalLayer(),
    new MedicalAidLayer(),
    new TempStayFacilityLayer(),
    new KitakuSupportLayer(),
    new FireStationLayer(),
    new PoliceStationLayer(),
    new PublicWifiLayer(),
    new DisasterRadioLayer(),
    new ParkLayer(),
    new TransitLandmarkLayer(),

    // 都市モデル・インフラ・都市計画・行政界・地域境界（ベース）
    new PlateauBuildingLayer(),
    new PlateauInfra3DLayer(),
    new PlateauUrbanPlanMvtLayer(),
    new ShinagawaBorderLayer(),
    new FiveDistrictsLayer(),
    new ChochomokuBorderLayer(),
    new ChokaiBorderLayer(),
  ];
}
