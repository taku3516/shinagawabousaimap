#!/usr/bin/env node
/**
 * 品川区・東京都 公式オープンデータ取得・正規化スクリプト
 *
 * 取得元（すべて公式データ・CC BY 4.0 等）:
 * 1. 品川区「災害時等の避難所・広域避難場所」(hinanjo.csv)
 * 2. 品川区「水防用土のう置場一覧」(donouokiba.csv)
 * 3. 品川区「一時滞在施設一覧」(ichijitaizaishisetsuichiran.csv)
 * 4. 東京都水道局「給水拠点一覧データ」(kyoten_20251211.csv)
 * 5. 品川区公式「医療救護所一覧」（緊急7カ所＋学校13カ所）+ 国土地理院 住所検索API
 */

import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('public/data');
fs.mkdirSync(OUT_DIR, { recursive: true });

function decodeCsvBuffer(buf) {
  const u8 = new Uint8Array(buf);
  // UTF-8 BOM check
  if (u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(u8.slice(3));
  }
  const utf8 = new TextDecoder('utf-8').decode(u8);
  if (utf8.includes('\uFFFD')) {
    return new TextDecoder('shift_jis').decode(u8);
  }
  return utf8;
}

/** RFC 4180 準拠の簡易 CSV パーサ（クォート内改行対応） */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      // skip
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) {
      rows.push(row);
    }
  }
  return rows;
}

function toRecords(csvText) {
  const rows = parseCsv(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map((r) => {
    const obj = {};
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i]] = (r[i] ?? '').trim();
    }
    return obj;
  });
}

async function fetchCsvRecords(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  const text = decodeCsvBuffer(await res.arrayBuffer());
  return toRecords(text);
}

function isNearShinagawa(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 35.565 &&
    lat <= 35.645 &&
    lon >= 139.685 &&
    lon <= 139.775
  );
}

function normalizeShelterKey(name) {
  return String(name || '')
    .normalize('NFKC')
    .replace(/^品川区立/, '')
    .replace(/^区立/, '')
    .replace(/[\s　]/g, '')
    .trim();
}

// 1. 避難所詳細属性（対象地区・対象町会・電話番号・海抜・災害別対応可否）
async function buildShelterDetails() {
  const url = 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hinanjo.csv';
  const records = await fetchCsvRecords(url);
  const map = {};
  let count = 0;

  for (const r of records) {
    const name = r['施設名'] || '';
    if (!name) continue;
    const hazards = [];
    const checks = [
      ['地震対応', '地震'],
      ['洪水対応', '洪水'],
      ['高潮対応', '高潮'],
      ['土砂災害対応', '土砂災害'],
      ['浸水対応', '内水氾濫'],
      ['大火事対応', '大規模火災'],
      ['津波対応', '津波'],
    ];
    for (const [col, label] of checks) {
      const v = r[col] || '';
      if (v === '1' || v === '○' || v === '◯' || v === '対象' || v.includes('可')) {
        hazards.push(label);
      }
    }

    const entry = {
      name,
      category: r['カテゴリ'] || '',
      address: r['住所'] || '',
      phone: r['電話番号'] || '',
      targetArea: r['対象地区'] || '',
      targetChokai: r['対象に対する記述'] || '',
      elevationM: r['海抜(m)'] ? Number(r['海抜(m)']) : null,
      buildingHeightM: r['避難所高さ(m)'] ? Number(r['避難所高さ(m)']) : null,
      capacity: r['許容人数'] ? Number(r['許容人数'].replace(/,/g, '')) : null,
      supportedHazards: hazards,
      lat: r['緯度'] ? Number(r['緯度']) : null,
      lon: r['経度'] ? Number(r['経度']) : null,
    };
    map[normalizeShelterKey(name)] = entry;
    count++;
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_shelter_details.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        meta: {
          sourceTitle: '品川区「災害時等の避難所・広域避難場所」オープンデータ',
          sourceUrl: url,
          license: 'CC BY 4.0',
          updatedAt: '2025-12-12',
          count,
        },
        records: map,
      },
      null,
      2
    )
  );
  console.log(`[shelter_details] wrote ${count} records -> ${outPath}`);
}

// 2. 水防用土のう置場一覧（全54カ所）
async function buildSandbags() {
  const url = 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/donouokiba.csv';
  const records = await fetchCsvRecords(url);
  const features = [];

  for (const r of records) {
    const lat = Number(r['緯度']);
    const lon = Number(r['経度']);
    if (!isNearShinagawa(lat, lon)) continue;
    const countNum = Number(String(r['個数'] || '').replace(/[^\d]/g, '')) || 0;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: r['目標'] ? `土のう置場（${r['目標']}）` : `土のう置場（${r['住所']}）`,
        地区: r['地区'] || '品川区',
        住所: r['住所'] ? `東京都品川区${r['住所']}` : '東京都品川区',
        目標: r['目標'] || '',
        個数: countNum,
        設置個数表示: countNum > 0 ? `${countNum.toLocaleString()}個` : '要確認',
      },
    });
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_sandbags.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「水防用土のう置場一覧」オープンデータ',
        sourceUrl: url,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[sandbags] wrote ${features.length} features -> ${outPath}`);
}

// 3. 帰宅困難者 一時滞在施設一覧（20カ所）
async function buildTempStay() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/ichijitaizaishisetsuichiran.csv';
  const records = await fetchCsvRecords(url);
  const features = [];

  for (const r of records) {
    let lat = Number(r['緯度']);
    let lon = Number(r['経度']);
    if (!isNearShinagawa(lat, lon) && r['住所']) {
      const addr = r['住所'].startsWith('東京都') ? r['住所'] : `東京都${r['住所']}`;
      const pos = await geocodeGsi(addr);
      if (pos) {
        lat = pos.lat;
        lon = pos.lon;
      }
    }
    if (!isNearShinagawa(lat, lon)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: r['施設名称'] || '一時滞在施設',
        種別: r['種別'] || '区施設',
        住所: r['住所'] || '東京都品川区',
      },
    });
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_temp_stay.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「一時滞在施設一覧」オープンデータ',
        sourceUrl: url,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[temp_stay] wrote ${features.length} features -> ${outPath}`);
}

// 4. 東京都水道局 災害時給水ステーション（品川区内＋区境付近の近隣拠点）
async function buildWaterStations() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/suidou/R7/kyoten_20251211.csv';
  const records = await fetchCsvRecords(url);
  const features = [];

  for (const r of records) {
    const lat = Number(r['緯度']);
    const lon = Number(r['経度']);
    const addr = r['所在地'] || '';
    const isShinagawa = addr.includes('品川区');
    // 品川区内すべて + 品川区境から概ね1km圏内の隣接区拠点を含める
    if (!isShinagawa && !isNearShinagawa(lat, lon)) continue;

    const vol = r['確保水量（立方メートル）'] || '';
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: r['施設名'] || '災害時給水ステーション',
        区分: isShinagawa ? '品川区内' : '近隣区（参考）',
        種別: r['種別'] || '災害時給水ステーション',
        確保水量: vol ? `${Number(vol).toLocaleString()} m³` : '情報なし',
        所在地: addr,
        情報更新日: r['情報更新日'] || '',
        備考: r['備考'] || '',
      },
    });
  }

  // 品川区内を先頭に並べる
  features.sort((a, b) => {
    const aIn = a.properties['区分'] === '品川区内' ? 0 : 1;
    const bIn = b.properties['区分'] === '品川区内' ? 0 : 1;
    return aIn - bIn;
  });

  const outPath = path.join(OUT_DIR, 'shinagawa_water_stations.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '東京都水道局「給水拠点一覧データ（令和7年12月更新）」',
        sourceUrl: url,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-11',
        count: features.length,
        shinagawaCount: features.filter(
          (f) => f.properties['区分'] === '品川区内'
        ).length,
      },
      features,
    })
  );
  console.log(
    `[water_stations] wrote ${features.length} features (Shinagawa: ${
      features.filter((f) => f.properties['区分'] === '品川区内').length
    }) -> ${outPath}`
  );
}

// 5. 品川区公式 医療救護所（緊急医療救護所 7カ所 + 学校医療救護所 13カ所）
const OFFICIAL_MEDICAL_AID = [
  // 緊急医療救護所（発災からおおむね72時間まで・病院前）
  {
    name: '品川リハビリテーション病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区北品川5-2-1',
  },
  {
    name: '第三北品川病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区北品川3-3-7',
  },
  {
    name: 'NTT東日本関東病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区東五反田5-9-22',
  },
  {
    name: '東京品川病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区東大井6-3-22',
  },
  {
    name: '昭和医科大学病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区旗の台1-5-8',
  },
  {
    name: '昭和医科大学病院附属東病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区西中延2-14-19',
  },
  {
    name: '旗の台病院',
    kind: '緊急医療救護所',
    phase: '発災〜おおむね72時間（病院前）',
    address: '東京都品川区旗の台5-17-16',
  },
  // 学校医療救護所（発災後72時間以降〜おおむね1週間・学校等）
  {
    name: '品川学園',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区北品川3-9-30',
  },
  {
    name: '城南小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区南品川2-8-21',
  },
  {
    name: '第一日野小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区西五反田6-5-32',
  },
  {
    name: '三木小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区西品川3-16-28',
  },
  {
    name: '浜川中学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区東大井3-18-34',
  },
  {
    name: '山中小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区大井3-7-19',
  },
  {
    name: 'ウェルカムセンター原',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区西大井2-5-21',
  },
  {
    name: '後地小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区小山2-4-6',
  },
  {
    name: '第二延山小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区旗の台1-6-1',
  },
  {
    name: '京陽小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区平塚2-19-20',
  },
  {
    name: '源氏前小学校',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区中延6-2-18',
  },
  {
    name: '豊葉の杜学園',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区二葉1-3-40',
  },
  {
    name: '八潮学園',
    kind: '学校医療救護所',
    phase: '発災後72時間以降〜1週間（学校等）',
    address: '東京都品川区八潮5-11-2',
  },
];

async function geocodeGsi(address) {
  const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(
    address
  )}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const list = await res.json();
  if (!Array.isArray(list) || list.length === 0) return null;
  const coords = list[0]?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  return { lon: Number(coords[0]), lat: Number(coords[1]) };
}

async function buildMedicalAid() {
  const features = [];
  for (const item of OFFICIAL_MEDICAL_AID) {
    const pos = await geocodeGsi(item.address);
    if (!pos || !isNearShinagawa(pos.lat, pos.lon)) {
      console.warn(`[medical_aid] geocode failed for ${item.name} (${item.address})`);
      continue;
    }
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [pos.lon, pos.lat] },
      properties: {
        名称: item.name,
        救護所区分: item.kind,
        開設時期目安: item.phase,
        住所: item.address,
      },
    });
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_medical_aid.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区公式「医療救護所一覧」（緊急医療救護所7カ所・学校医療救護所13カ所）',
        sourceUrl: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
        geocodeNote: '住所から国土地理院公式 AddressSearch API で座標付与',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[medical_aid] wrote ${features.length} features -> ${outPath}`);
}

async function buildSecondaryShelters() {
  const url = 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/2hinansho.geojson';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  const geo = await res.json();
  const features = (geo.features || [])
    .filter((f) => {
      const coords = f.geometry?.coordinates;
      return Array.isArray(coords) && isNearShinagawa(coords[1], coords[0]);
    })
    .map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: String(f.properties?.['名称'] || '二次避難所').trim(),
        施設区分: '二次避難所（福祉避難所・要配慮者向け）',
        利用案内: '高齢者・障害者・乳幼児等、一般の避難所での生活が困難な要配慮者のための避難所です（発災後の状況に応じ区が開設）。',
      },
    }));

  const outPath = path.join(OUT_DIR, 'shinagawa_secondary_shelters.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「二次避難所の位置情報」オープンデータ',
        sourceUrl: url,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[secondary_shelters] wrote ${features.length} features -> ${outPath}`);
}

async function buildDisasterRadio() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/musenkoteikei.geojson';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  const geo = await res.json();
  const features = (geo.features || [])
    .filter((f) => {
      const coords = f.geometry?.coordinates;
      return Array.isArray(coords) && isNearShinagawa(coords[1], coords[0]);
    })
    .map((f, idx) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: `防災行政無線スピーカー #${idx + 1}`,
        種別: String(f.properties?.['種別'] || '行政防災無線固定系'),
        案内: '災害時の緊急放送・避難情報を屋外拡声する固定系子局です。聞こえにくい場合は品川区防災アプリ・電話応答サービス（0180-99-7788等）も併用してください。',
      },
    }));

  const outPath = path.join(OUT_DIR, 'shinagawa_disaster_radio.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「行政防災無線固定系の位置情報」オープンデータ',
        sourceUrl: url,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[disaster_radio] wrote ${features.length} features -> ${outPath}`);
}

async function buildFireStations() {
  const urlMain =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/firestation.geojson';
  const urlBranch =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/shoboshutchojo.geojson';
  const [rMain, rBranch] = await Promise.all([fetch(urlMain), fetch(urlBranch)]);
  if (!rMain.ok || !rBranch.ok) {
    throw new Error('Failed to fetch fire station GeoJSON');
  }
  const [gMain, gBranch] = await Promise.all([rMain.json(), rBranch.json()]);

  const features = [
    ...(gMain.features || []).map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: String(f.properties?.['名称'] || '消防署').trim(),
        種別: '消防署（本署）',
      },
    })),
    ...(gBranch.features || []).map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: String(f.properties?.['名称'] || '消防出張所').trim(),
        種別: '消防出張所',
      },
    })),
  ].filter((f) => {
    const coords = f.geometry?.coordinates;
    return Array.isArray(coords) && isNearShinagawa(coords[1], coords[0]);
  });

  const outPath = path.join(OUT_DIR, 'shinagawa_fire_stations.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「消防署・消防出張所の位置情報」オープンデータ',
        sourceUrl: urlMain,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[fire_stations] wrote ${features.length} features -> ${outPath}`);
}

async function buildPreparednessOfficial() {
  const goodsUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/bousaiyouhinassen.csv';
  const levelUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/keikailevel.csv';
  const criteriaUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hinanjohohatsurei.csv';

  const [goodsRecs, levelRecs, criteriaRecs] = await Promise.all([
    fetchCsvRecords(goodsUrl),
    fetchCsvRecords(levelUrl),
    fetchCsvRecords(criteriaUrl),
  ]);

  const cleanText = (s) =>
    String(s || '')
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const bousaiGoods = goodsRecs
    .map((r) => {
      const vals = Object.values(r);
      return {
        item: cleanText(vals[0]).replace(/^[・･]/, '').trim(),
        price: cleanText(vals[1]),
      };
    })
    .filter((x) => x.item);

  const alertLevels = levelRecs
    .map((r) => {
      const vals = Object.values(r);
      return {
        level: cleanText(vals[0]),
        info: cleanText(vals[1]),
        action: cleanText(vals[2]),
        issuer: cleanText(vals[3]),
      };
    })
    .filter((x) => x.level);

  const evacuationCriteria = criteriaRecs
    .map((r) => {
      const vals = Object.values(r);
      return {
        hazardType: cleanText(vals[0]),
        level: cleanText(vals[1]),
        infoType: cleanText(vals[2]),
        criteria: cleanText(vals[3]),
        residentAction: cleanText(vals[4]),
      };
    })
    .filter((x) => x.hazardType || x.criteria);

  const outPath = path.join(OUT_DIR, 'shinagawa_preparedness_official.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        meta: {
          sourceTitle:
            '品川区オープンデータ（防災用品販売あっせん・警戒レベル・風水害避難情報発令基準）',
          license: 'CC BY 4.0',
          updatedAt: '2025-12-12',
          sources: { goodsUrl, levelUrl, criteriaUrl },
        },
        bousaiGoods,
        alertLevels,
        evacuationCriteria,
      },
      null,
      2
    )
  );
  console.log(
    `[preparedness_official] goods=${bousaiGoods.length}, levels=${alertLevels.length}, criteria=${evacuationCriteria.length} -> ${outPath}`
  );
}

async function main() {
  await buildShelterDetails();
  await buildSandbags();
  await buildTempStay();
  await buildWaterStations();
  await buildMedicalAid();
  await buildSecondaryShelters();
  await buildDisasterRadio();
  await buildFireStations();
  await buildPreparednessOfficial();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
