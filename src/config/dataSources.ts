/**
 * データソースURL一元管理ファイル
 *
 * 【保守性・差し替えポイント】
 * 外部データソースのURL更新、年度版アップデート、ローカルGeoJSONへの差し替えなどは
 * このファイルのみを編集することで、各レイヤーのロジックを変更せずに対応できます。
 */

const BASE_URL = import.meta.env.BASE_URL;

export const DATA_SOURCES = {
  /**
   * Project PLATEAU (国土交通省) 2025年度版 東京都品川区(13109) 公式オープンデータ
   * ライセンス: CC BY 4.0
   */
  plateau: {
    buildingsLod1:
      'https://assets.cms.plateau.reearth.io/assets/27/58e4c5-4b15-4b44-a819-a97fe8842c2d/13109_shinagawa-ku_pref_2025_citygml_1_op_bldg_3dtiles_13109_shinagawa-ku_lod1/tileset.json',
    buildingsLod2:
      'https://assets.cms.plateau.reearth.io/assets/e3/6b15f6-43f5-442f-abb8-dea27f5b16c3/13109_shinagawa-ku_pref_2025_citygml_1_op_bldg_3dtiles_13109_shinagawa-ku_lod2/tileset.json',
    buildingsLod2NoTexture:
      'https://assets.cms.plateau.reearth.io/assets/be/403449-37a8-4dbb-a756-c3d4e6639f5d/13109_shinagawa-ku_pref_2025_citygml_1_op_bldg_3dtiles_13109_shinagawa-ku_lod2_no_texture/tileset.json',

    /** 洪水浸水想定区域 3D Tiles（城南地区河川流域・想定最大規模） */
    floodJonanL2:
      'https://assets.cms.plateau.reearth.io/assets/0d/02dac4-1213-4a7d-8528-6d7c86dd66f3/13109_shinagawa-ku_pref_2025_citygml_1_op_fld_pref_jonan-chiku_3dtiles_l2_no_texture/tileset.json',
    /** 洪水浸水想定区域 3D Tiles（目黒川・立会川・古川水系等・想定最大規模） */
    floodMeguroTachiaiL2:
      'https://assets.cms.plateau.reearth.io/assets/25/7f3277-242b-45f5-82bf-c2fd8a0aeb90/13109_shinagawa-ku_pref_2025_citygml_1_op_fld_pref_furukawa_shibuyagawa-furukawa-etc-2_3dtiles_l2_no_texture/tileset.json',
    /** 洪水浸水想定区域 3D Tiles（目黒川・立会川・古川水系等・計画規模） */
    floodMeguroTachiaiL1:
      'https://assets.cms.plateau.reearth.io/assets/18/97bd92-c35c-4519-a7d6-22e2357a44e9/13109_shinagawa-ku_pref_2025_citygml_1_op_fld_pref_furukawa_shibuyagawa-furukawa-etc-2_3dtiles_l1_no_texture/tileset.json',
    /** 洪水浸水想定区域 3D Tiles（多摩川水系・想定最大規模） */
    floodTamagawaL2:
      'https://assets.cms.plateau.reearth.io/assets/91/d554df-5242-48db-94ef-667ba31b9bf1/13109_shinagawa-ku_pref_2025_citygml_1_op_fld_natl_tamagawa_tamagawa-asakawa-etc_3dtiles_l2_no_texture/tileset.json',
    /** 洪水浸水想定区域 3D Tiles（江東内部河川流域・想定最大規模） */
    floodKotoL2:
      'https://assets.cms.plateau.reearth.io/assets/20/238b51-c35c-432d-86bc-7cd8bfd7bde1/13109_shinagawa-ku_pref_2025_citygml_1_op_fld_pref_koto-naibu_3dtiles_l2_no_texture/tileset.json',

    /** 高潮浸水想定区域 3D Tiles（東京都高潮浸水想定区域図 令和6年12月19日） */
    highTide3D:
      'https://assets.cms.plateau.reearth.io/assets/e2/dfe2ed-5fbb-4494-8c1e-472a72b642c1/13109_shinagawa-ku_pref_2025_citygml_1_op_htd_13_2_3dtiles_no_texture/tileset.json',

    /** 橋梁・道路・都市設備・水部 3D Tiles（2025年度版） */
    bridgeLod2:
      'https://assets.cms.plateau.reearth.io/assets/46/3c7ed9-452b-4210-980f-5cdb3bc9b3c3/13109_shinagawa-ku_pref_2025_citygml_1_op_brid_3dtiles_lod2/tileset.json',
    roadLod3:
      'https://assets.cms.plateau.reearth.io/assets/e6/a33e41-e9e8-46b6-8c39-6e433df8ed32/13109_shinagawa-ku_pref_2025_citygml_1_op_tran_3dtiles_lod3/tileset.json',
    furnitureLod3:
      'https://assets.cms.plateau.reearth.io/assets/d5/37a3b4-4287-4fee-94e8-476528d51e5c/13109_shinagawa-ku_pref_2025_citygml_1_op_frn_3dtiles_lod3/tileset.json',
    waterBodyLod1:
      'https://assets.cms.plateau.reearth.io/assets/d3/47fe65-fce4-4fa5-bc5f-2e84a2e5335f/13109_shinagawa-ku_pref_2025_citygml_1_op_wtr_3dtiles_lod1/tileset.json',

    /** 防災エリアマネジメントDX v2.0 ユースケース3D Tiles */
    usecaseHotelTower:
      'https://assets.cms.plateau.reearth.io/assets/b9/3b45f7-c268-4ac1-815f-aa04c0406e75/13109_shinagawa-ku_bldg-mlit_2024_citygml_1_op2JH/tileset.json',
    usecaseOfficeTower:
      'https://assets.cms.plateau.reearth.io/assets/7d/2e3f81-19e2-43e3-97cb-c7e4e014820e/13109_shinagawa-ku_bldg-mlit_2024_citygml_1_op3OF/tileset.json',
    usecasePlazaBuilding:
      'https://assets.cms.plateau.reearth.io/assets/d5/d22202-e7b7-48e7-a914-8f5ab083828b/13109_shinagawa-ku_bldg-mlit_2024_citygml_1_op4SQ/tileset.json',

    /** 都市計画・土地利用・交通・区域・土砂災害 MVT（2025年度版） */
    mvtFirePrevention:
      'https://assets.cms.plateau.reearth.io/assets/a8/5bdf09-5a2a-42fc-8609-76a008b68887/13109_shinagawa-ku_pref_2025_citygml_1_op_urf_FirePreventionDistrict_mvt_lod1/{z}/{x}/{y}.mvt',
    mvtUseDistrict:
      'https://assets.cms.plateau.reearth.io/assets/c1/0e7925-20dc-41cf-96cc-c678758c054d/13109_shinagawa-ku_pref_2025_citygml_1_op_urf_UseDistrict_mvt_lod1/{z}/{x}/{y}.mvt',
    mvtHeightControl:
      'https://assets.cms.plateau.reearth.io/assets/2c/4428fa-5c93-4401-8d89-90f54aceb5db/13109_shinagawa-ku_pref_2025_citygml_1_op_urf_HeightControlDistrict_mvt_lod1/{z}/{x}/{y}.mvt',
    mvtLandUse:
      'https://assets.cms.plateau.reearth.io/assets/5f/036a65-4746-42d4-87f8-151d7b95926f/13109_shinagawa-ku_pref_2025_citygml_1_op_luse_mvt/{z}/{x}/{y}.mvt',
    mvtZone:
      'https://assets.cms.plateau.reearth.io/assets/3f/f66475-7751-415b-8167-6d55d7266a75/13109_shinagawa-ku_pref_2025_citygml_1_op_area_Zone_mvt/{z}/{x}/{y}.mvt',
    mvtRoadLod1:
      'https://assets.cms.plateau.reearth.io/assets/59/ae373b-1639-4d45-b236-387445423032/13109_shinagawa-ku_pref_2025_citygml_1_op_tran_mvt_lod1/{z}/{x}/{y}.mvt',
    mvtRoadLod2:
      'https://assets.cms.plateau.reearth.io/assets/c5/454d00-96db-4835-a886-abe47f8fb7f4/13109_shinagawa-ku_pref_2025_citygml_1_op_tran_mvt_lod2/{z}/{x}/{y}.mvt',
    mvtLandslide:
      'https://assets.cms.plateau.reearth.io/assets/25/71c90e-d4a7-402e-bc2a-d17052d8c147/13109_shinagawa-ku_pref_2025_citygml_1_op_lsld_mvt/{z}/{x}/{y}.mvt',
    mvtWaterLod0:
      'https://assets.cms.plateau.reearth.io/assets/35/680df2-5d6f-47a2-9601-78b7a6c88c8a/13109_shinagawa-ku_pref_2025_citygml_1_op_wtr_mvt_lod0/{z}/{x}/{y}.mvt',

    /** 品川区 避難施設情報 GeoJSON（131施設） */
    sheltersGeoJson:
      'https://assets.cms.plateau.reearth.io/assets/6b/5ddab8-8e41-4c47-bf4d-69151cf2e3d7/13109_shinagawa-ku_pref_2023_shelter.geojson',
    /** 品川区 公園情報 GeoJSON */
    parkGeoJson:
      'https://assets.cms.plateau.reearth.io/assets/63/454cef-0995-470b-8b68-67328abe9c13/13109_shinagawa-ku_pref_2023_park.geojson',
    /** 品川区 鉄道情報 GeoJSON */
    railwayGeoJson:
      'https://assets.cms.plateau.reearth.io/assets/e0/aaf702-06e1-40b1-ace3-094497604010/13109_shinagawa-ku_pref_2025_railway.geojson',
    /** 品川区 鉄道駅情報 CZML */
    stationCzml:
      'https://assets.cms.plateau.reearth.io/assets/ee/f5d38b-27f3-4bae-8e89-d720722824f4/13109_shinagawa-ku_pref_2025_station.czml',
    /** 品川区 ランドマーク情報 CZML */
    landmarkCzml:
      'https://assets.cms.plateau.reearth.io/assets/f9/13e964-47c2-4e85-b750-09a3ee507fc8/13109_shinagawa-ku_pref_2025_landmark.czml',
    /** 品川区 緊急輸送道路情報 GeoJSON（54路線） */
    emergencyRouteGeoJson:
      'https://assets.cms.plateau.reearth.io/assets/ae/0014d6-e1e6-4781-9e54-d107d808c917/13109_shinagawa-ku_pref_2025_emergency_route.geojson',
    /** 品川区 行政界 GeoJSON */
    borderGeoJson:
      'https://assets.cms.plateau.reearth.io/assets/47/503a6a-a10c-4bc0-af94-f225a9a01205/13109_shinagawa-ku_pref_2025_border.geojson',
  },

  /**
   * ローカル同梱の品川区詳細境界・ハザード実データ
   */
  localBoundaries: {
    /** 令和2年国勢調査 品川区 町丁・字等別境界 TopoJSON（全131町丁目） */
    chochomokuTopoJson: `${BASE_URL}data/shinagawa_chochomoku.topojson`,
    /** 品川区 町会・自治会区域 GeoJSON（全203区域・品川区公式13地域順・一時集合場所統合） */
    chokaiGeoJson: `${BASE_URL}data/shinagawa_chokai.geojson?v=20261203`,
    /** 東京都公式 250mメッシュ液状化PL値・沈下量 GeoJSON（品川区周辺621メッシュ） */
    liquefaction250mGeoJson: `${BASE_URL}data/shinagawa_liquefaction_250m.geojson`,
    /** 東京都都市整備局 第9回地域危険度測定調査（品川区全130町丁目 ランク1〜5） */
    regionalRiskJson: `${BASE_URL}data/shinagawa_regional_risk.json`,
    /** 東京都総務局 令和4年度首都直下地震等被害想定 想定震度分布 GeoJSON（3シナリオ） */
    seismicIntensityGeoJson: `${BASE_URL}data/shinagawa_seismic_intensity.geojson`,
    /** 品川区公式 避難所詳細属性 JSON（対象町丁目・対象町会・電話番号・海抜・災害別対応） */
    shelterDetailsJson: `${BASE_URL}data/shinagawa_shelter_details.json`,
    /** 品川区公式 水防用土のう置場一覧 GeoJSON（54カ所・設置個数付） */
    sandbagsGeoJson: `${BASE_URL}data/shinagawa_sandbags.geojson`,
    /** 品川区公式 帰宅困難者 一時滞在施設一覧 GeoJSON */
    tempStayGeoJson: `${BASE_URL}data/shinagawa_temp_stay.geojson`,
    /** 東京都水道局 災害時給水ステーション GeoJSON（令和7年12月更新） */
    waterStationsGeoJson: `${BASE_URL}data/shinagawa_water_stations.geojson`,
    /** 品川区公式 医療救護所一覧 GeoJSON（緊急7カ所＋学校13カ所） */
    medicalAidGeoJson: `${BASE_URL}data/shinagawa_medical_aid.geojson`,
    /** 品川区公式 二次避難所（福祉避難所・要配慮者向け）GeoJSON（25カ所） */
    secondarySheltersGeoJson: `${BASE_URL}data/shinagawa_secondary_shelters.geojson`,
    /** 品川区公式 行政防災無線固定系スピーカー GeoJSON（133基） */
    disasterRadioGeoJson: `${BASE_URL}data/shinagawa_disaster_radio.geojson`,
    /** 品川区公式 消防署・消防出張所 GeoJSON（7カ所） */
    fireStationsGeoJson: `${BASE_URL}data/shinagawa_fire_stations.geojson`,
    /** 品川区公式 防災用品あっせん・警戒レベル・避難情報発令基準 JSON */
    preparednessOfficialJson: `${BASE_URL}data/shinagawa_preparedness_official.json`,
    /** 品川区公式 地区内残留地区・避難道路 GeoJSON */
    stayAndEvacRoutesGeoJson: `${BASE_URL}data/shinagawa_stay_and_evac_routes.geojson`,
    /** 品川区公式 公衆 FREE Wi-Fi GeoJSON（69カ所） */
    wifiGeoJson: `${BASE_URL}data/shinagawa_wifi.geojson`,
    /** 品川区公式 警察署・交番 GeoJSON（37カ所） */
    policeGeoJson: `${BASE_URL}data/shinagawa_police.geojson`,
    /** 品川区公式 小中学校通学区域 JSON（129町丁目・2026年5月更新） */
    schoolDistrictsJson: `${BASE_URL}data/shinagawa_school_districts.json`,
    /** 品川区公式 防火水槽・消火栓・街頭消火器3種 コンパクトJSON（8,820点） */
    firefightingJson: `${BASE_URL}data/shinagawa_firefighting.json`,
    /** 東京都 災害時帰宅支援ステーション（346店舗）＋ 品川区 徒歩帰宅支援対象道路 JSON */
    kitakuSupportJson: `${BASE_URL}data/shinagawa_kitaku_support.json`,
    /** 東京都保健医療局 災害拠点病院・災害拠点連携病院 GeoJSON（品川区内5病院） */
    disasterHospitalsGeoJson: `${BASE_URL}data/shinagawa_disaster_hospitals.geojson`,
    /** 東京都福祉局 車椅子使用者対応トイレのバリアフリー情報（令和7年度更新版・品川区内205施設） */
    barrierFreeToiletsGeoJson: `${BASE_URL}data/shinagawa_barrier_free_toilets.geojson`,
    /** 品川区公式 子育てネウボラ相談実施児童センター・区立幼稚園 GeoJSON（19施設） */
    childcareFacilitiesGeoJson: `${BASE_URL}data/shinagawa_childcare_facilities.geojson`,
    /** 東京都建設局・港湾局 河川監視カメラ＆海面・水門ライブカメラ GeoJSON（19基・YouTube公式URL付） */
    waterCamerasGeoJson: `${BASE_URL}data/shinagawa_water_cameras.geojson`,
    /** 品川区公式 応急給水槽 GeoJSON（4カ所・貯水容量付） */
    emergencyWaterTanksGeoJson: `${BASE_URL}data/shinagawa_emergency_water_tanks.geojson`,
    /** 品川区公式 ヒヤリハットマップ情報 GeoJSON（令和元〜5年度 99地点） */
    hiyariHattoGeoJson: `${BASE_URL}data/shinagawa_hiyari_hatto.geojson`,
    /** 品川区公式 指定道路現況図 GeoJSON（要調査・2号/3号/4号道路 328区域） */
    designatedRoadsGeoJson: `${BASE_URL}data/shinagawa_designated_roads.geojson`,
    /** 国土地理院公式 自然災害伝承碑 GeoJSON（品川区・周辺 5基・石碑写真URL付） */
    disasterLoreGeoJson: `${BASE_URL}data/shinagawa_disaster_lore.geojson`,
  },

  /**
   * 国土地理院 重ねるハザードマップ ポータルサイト ラスタタイル
   */
  gsiHazard: {
    floodL2:
      'https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/{z}/{x}/{y}.png',
    floodL1:
      'https://disaportaldata.gsi.go.jp/raster/01_flood_l1_shinsuishin_newlegend_data/{z}/{x}/{y}.png',
    floodDuration:
      'https://disaportaldata.gsi.go.jp/raster/01_flood_l2_keizoku_data/{z}/{x}/{y}.png',
    highTide:
      'https://disaportaldata.gsi.go.jp/raster/03_hightide_l2_shinsuishin_data/{z}/{x}/{y}.png',
    landslideSteepSlope:
      'https://disaportaldata.gsi.go.jp/raster/05_kyukeishakeikaikuiki/{z}/{x}/{y}.png',
    landslideDebrisFlow:
      'https://disaportaldata.gsi.go.jp/raster/05_dosekiryukeikaikuiki/{z}/{x}/{y}.png',
    landslideSlide:
      'https://disaportaldata.gsi.go.jp/raster/05_jisuberikeikaikuiki/{z}/{x}/{y}.png',
  },

  /**
   * 国土地理院 地形分類図・明治期の低湿地・年代別航空写真タイル（APIキー不要・公式タイル）
   */
  gsiHistoric: {
    lcmfc2: 'https://cyberjapandata.gsi.go.jp/xyz/lcmfc2/{z}/{x}/{y}.png',
    swale: 'https://cyberjapandata.gsi.go.jp/xyz/swale/{z}/{x}/{y}.png',
    lcm25k: 'https://cyberjapandata.gsi.go.jp/xyz/lcm25k_2012/{z}/{x}/{y}.png',
    ortUSA10: 'https://cyberjapandata.gsi.go.jp/xyz/ort_USA10/{z}/{x}/{y}.png',
    ortOld10: 'https://cyberjapandata.gsi.go.jp/xyz/ort_old10/{z}/{x}/{y}.png',
    gazo1: 'https://cyberjapandata.gsi.go.jp/xyz/gazo1/{z}/{x}/{y}.jpg',
  },

  /**
   * 国土地理院 ベースマップタイル
   */
  gsiBaseMaps: {
    pale: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
    std: 'https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',
    seamlessphoto:
      'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg',
    hillshade:
      'https://cyberjapandata.gsi.go.jp/xyz/hillshademap/{z}/{x}/{y}.png',
  },
} as const;
