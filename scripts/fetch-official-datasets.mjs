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

async function buildStayAndEvacRoutes() {
  const stayUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/chikunaizanryuchiku.geojson';
  const roadUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hinandoro.geojson';
  const [rStay, rRoad] = await Promise.all([fetch(stayUrl), fetch(roadUrl)]);
  if (!rStay.ok || !rRoad.ok) {
    throw new Error('Failed to fetch stay/evac route GeoJSON');
  }
  const [gStay, gRoad] = await Promise.all([rStay.json(), rRoad.json()]);

  const features = [
    ...(gStay.features || []).map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: String(f.properties?.['名称'] || '地区内残留地区'),
        区分: '地区内残留地区',
        番号: String(f.properties?.['No'] || ''),
        案内: '不燃化が進んでおり、大規模地震による火災時にも広域避難場所へ避難せず地区内にとどまることができる区域です。',
      },
    })),
    ...(gRoad.features || []).map((f, idx) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: `品川区 公式避難道路 #${idx + 1}`,
        区分: '避難道路',
        案内: '広域避難場所へ向かう際の主要避難経路として指定されている道路です。',
      },
    })),
  ];

  const outPath = path.join(OUT_DIR, 'shinagawa_stay_and_evac_routes.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「地区内残留地区・避難道路」オープンデータ',
        sourceUrl: stayUrl,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[stay_and_evac_routes] wrote ${features.length} features -> ${outPath}`);
}

async function enrichChokaiWithAssemblyAreas() {
  const urls = [
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/ittokisyuugoubasyoshinagawa.csv',
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/ittokisyuugoubasyooosaki.csv',
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/ittokisyuugoubasyoooi.csv',
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/ittokisyuugoubasyoebara.csv',
  ];
  const normName = (s) =>
    String(s || '')
      .normalize('NFKC')
      .replace(/[ッツ]/g, 'ツ')
      .replace(/[ヶケ]/g, 'ケ')
      .replace(/[・･‧ー－-\s　]/g, '')
      .replace(/一/g, '1')
      .replace(/二/g, '2')
      .replace(/三/g, '3')
      .replace(/四/g, '4')
      .replace(/五/g, '5')
      .replace(/六/g, '6')
      .replace(/七/g, '7')
      .replace(/八/g, '8')
      .replace(/九/g, '9')
      .trim();

  const map = new Map();
  for (const url of urls) {
    const recs = await fetchCsvRecords(url);
    for (const r of recs) {
      const vals = Object.values(r);
      const chokai = vals[1] || '';
      const place = vals[2] || '';
      if (!chokai || !place) continue;
      const key = normName(chokai);
      const prev = map.get(key);
      if (prev && !prev.includes(place)) {
        map.set(key, `${prev} / ${place}`);
      } else if (!prev) {
        map.set(key, place);
      }
    }
  }

  const chokaiPath = path.join(OUT_DIR, 'shinagawa_chokai.geojson');
  if (!fs.existsSync(chokaiPath)) return;
  const geo = JSON.parse(fs.readFileSync(chokaiPath, 'utf8'));
  let matched = 0;
  for (const f of geo.features || []) {
    const name = String(f.properties?.['名称'] || '');
    const key = normName(name);
    let place = map.get(key);
    if (!place && name.includes('・')) {
      place = map.get(normName(name.split('・')[0]));
    }
    if (place) {
      f.properties['一時集合場所'] = place;
      matched++;
    }
  }
  fs.writeFileSync(chokaiPath, JSON.stringify(geo));
  console.log(`[chokai_assembly] enriched ${matched} chokai features -> ${chokaiPath}`);
}

async function buildPublicWifi() {
  const url = 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/PublicWIFI.csv';
  const recs = await fetchCsvRecords(url);
  const features = [];
  for (const r of recs) {
    const lat = Number(r['緯度']);
    const lon = Number(r['経度']);
    if (!isNearShinagawa(lat, lon)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: r['施設名'] || '品川区 FREE Wi-Fi',
        住所: r['住所'] || '東京都品川区',
        利用時間帯: r['利用時間帯'] || '施設開館時間等に準ずる',
        フリー電源: r['フリー電源'] || '情報なし',
        電話番号: r['電話番号'] || '',
      },
    });
  }
  const outPath = path.join(OUT_DIR, 'shinagawa_wifi.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「FREE Wi-Fi」オープンデータ',
        sourceUrl: url,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[wifi] wrote ${features.length} features -> ${outPath}`);
}

async function buildPoliceStations() {
  const stationUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/policestation.geojson';
  const kobanUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/koban.geojson';
  const [rSt, rKb] = await Promise.all([fetch(stationUrl), fetch(kobanUrl)]);
  if (!rSt.ok || !rKb.ok) throw new Error('Failed to fetch police GeoJSON');
  const [gSt, gKb] = await Promise.all([rSt.json(), rKb.json()]);

  const features = [
    ...(gSt.features || []).map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: String(f.properties?.['名称'] || '警察署').trim(),
        種別: '警察署',
      },
    })),
    ...(gKb.features || []).map((f, idx) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        名称: String(f.properties?.['名称'] || `交番 #${idx + 1}`).trim(),
        種別: '交番',
      },
    })),
  ].filter((f) => {
    const c = f.geometry?.coordinates;
    return Array.isArray(c) && isNearShinagawa(c[1], c[0]);
  });

  const outPath = path.join(OUT_DIR, 'shinagawa_police.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '品川区「警察署・交番の位置情報」オープンデータ',
        sourceUrl: stationUrl,
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[police] wrote ${features.length} features -> ${outPath}`);
}

async function buildSchoolDistricts() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/131091_school_district.csv';
  const recs = await fetchCsvRecords(url);
  const byTown = {};
  const addSchool = (townKey, kind, schoolName) => {
    if (!byTown[townKey]) {
      byTown[townKey] = { elementary: [], juniorHigh: [] };
    }
    const list = kind === 'jr' ? byTown[townKey].juniorHigh : byTown[townKey].elementary;
    if (!list.includes(schoolName)) list.push(schoolName);
  };

  for (const r of recs) {
    const schoolName = String(r['学校名称'] || '').trim();
    const areasRaw = String(r['通学区域の住所'] || '').normalize('NFKC');
    if (!schoolName || !areasRaw) continue;
    const isJr = schoolName.includes('中学校');
    const isComp = schoolName.includes('学園'); // 義務教育学校（小中一貫）

    const parts = areasRaw.split(/[;；、,]/).map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/^([一-龥ぁ-んァ-ヶ]+?)(\d+丁目)/);
      if (!m) continue;
      const townKey = `${m[1]}${m[2]}`;
      if (isComp) {
        addSchool(townKey, 'el', schoolName);
        addSchool(townKey, 'jr', schoolName);
      } else if (isJr) {
        addSchool(townKey, 'jr', schoolName);
      } else {
        addSchool(townKey, 'el', schoolName);
      }
    }
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_school_districts.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        meta: {
          sourceTitle: '品川区「小中学校通学区域情報」オープンデータ（2026年5月更新）',
          sourceUrl: url,
          license: 'CC BY 4.0',
          updatedAt: '2026-05-11',
          townCount: Object.keys(byTown).length,
        },
        byTown,
      },
      null,
      2
    )
  );
  console.log(
    `[school_districts] mapped ${Object.keys(byTown).length} towns -> ${outPath}`
  );
}

async function buildFirefightingAssets() {
  const bokaUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/bokasuiso.geojson';
  const hydrantUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/shokasen.geojson';
  const extUrls = [
    [
      'F',
      'https://www.opendata.metro.tokyo.lg.jp/shinagawa/shokaki(funmatsu).csv',
    ],
    [
      'K',
      'https://www.opendata.metro.tokyo.lg.jp/shinagawa/shokaki(kyokaeki).csv',
    ],
    [
      'A',
      'https://www.opendata.metro.tokyo.lg.jp/shinagawa/shokaki(kikaiawa).csv',
    ],
  ];

  // Compact tuple: [lon, lat, typeCode, label, detail]
  // typeCode: B=防火水槽, H=消火栓, F=消火器(粉末), K=消火器(強化液), A=消火器(機械泡)
  const items = [];
  const round5 = (n) => Math.round(n * 1e5) / 1e5;

  const [rBoka, rHyd] = await Promise.all([fetch(bokaUrl), fetch(hydrantUrl)]);
  if (rBoka.ok) {
    const g = await rBoka.json();
    for (const f of g.features || []) {
      const c = f.geometry?.coordinates;
      if (!Array.isArray(c) || !isNearShinagawa(c[1], c[0])) continue;
      const p = f.properties || {};
      const cap = p['使用条件容量(m3)'] ? `${p['使用条件容量(m3)']}m³` : '';
      items.push([
        round5(c[0]),
        round5(c[1]),
        'B',
        `防火水槽 ${cap}`.trim(),
        `${p['所在地'] || ''}（${p['管轄'] || ''}）`.trim(),
      ]);
    }
  }
  if (rHyd.ok) {
    const g = await rHyd.json();
    for (const f of g.features || []) {
      const c = f.geometry?.coordinates;
      if (!Array.isArray(c) || !isNearShinagawa(c[1], c[0])) continue;
      const p = f.properties || {};
      items.push([
        round5(c[0]),
        round5(c[1]),
        'H',
        `消火栓 #${p['水利番号'] ?? ''}`.trim(),
        `${p['所在地'] || ''}（${p['管轄'] || ''}）`.trim(),
      ]);
    }
  }

  for (const [code, url] of extUrls) {
    const recs = await fetchCsvRecords(url);
    for (const r of recs) {
      const lat = Number(r['緯度']);
      const lon = Number(r['経度']);
      if (!isNearShinagawa(lat, lon)) continue;
      const target = r['目標'] || r['設置場所'] || '';
      const chokai = r['町会名'] ? ` / ${r['町会名']}` : '';
      items.push([
        round5(lon),
        round5(lat),
        code,
        target,
        `${r['設置場所'] || ''}${chokai}`.trim(),
      ]);
    }
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_firefighting.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      meta: {
        sourceTitle: '品川区「防火水槽・消火栓・街頭消火器（粉末/強化液/機械泡）」オープンデータ',
        license: 'CC BY 4.0',
        updatedAt: '2025-12-12',
        counts: {
          B: items.filter((x) => x[2] === 'B').length,
          H: items.filter((x) => x[2] === 'H').length,
          F: items.filter((x) => x[2] === 'F').length,
          K: items.filter((x) => x[2] === 'K').length,
          A: items.filter((x) => x[2] === 'A').length,
        },
      },
      items,
    })
  );
  console.log(`[firefighting] wrote ${items.length} compact points -> ${outPath}`);
}

async function buildKitakuSupport() {
  const storesUrl =
    'https://www.opendata.metro.tokyo.lg.jp/soumu/kitaku.shien.station_r7.3.31.csv';
  const routesUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/tohokitakushiendoro.geojson';

  const [storesRes, routesRes] = await Promise.all([
    fetch(storesUrl),
    fetch(routesUrl),
  ]);
  if (!storesRes.ok || !routesRes.ok) {
    throw new Error('Failed to fetch kitaku support datasets');
  }

  const storesText = decodeCsvBuffer(await storesRes.arrayBuffer());
  const rows = parseCsv(storesText);
  const round5 = (n) => Math.round(n * 1e5) / 1e5;
  const stores = [];
  for (const r of rows) {
    const name = (r[1] || '').trim();
    const addr = (r[2] || '').trim();
    const lat = Number(r[3]);
    const lon = Number(r[4]);
    if (!addr.includes('品川区')) continue;
    if (!isNearShinagawa(lat, lon)) continue;
    stores.push([round5(lon), round5(lat), name, addr]);
  }

  const routesGeo = await routesRes.json();
  const outPath = path.join(OUT_DIR, 'shinagawa_kitaku_support.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      meta: {
        sourceTitle:
          '東京都総務局「都内災害時帰宅支援ステーション協力店舗一覧（R7.3.31）」 / 品川区「徒歩帰宅支援対象道路」',
        license: 'CC BY 4.0',
        updatedAt: '2025-03-31',
        storeCount: stores.length,
        routeCount: routesGeo.features?.length ?? 0,
      },
      routes: routesGeo,
      stores,
    })
  );
  console.log(
    `[kitaku_support] wrote ${stores.length} stores & ${
      routesGeo.features?.length ?? 0
    } routes -> ${outPath}`
  );
}

async function buildDisasterHospitals() {
  const baseUrl =
    'https://www.hokeniryo.metro.tokyo.lg.jp/documents/d/hokeniryo/kyotenbyoinlist';
  const coopUrl =
    'https://www.hokeniryo.metro.tokyo.lg.jp/documents/d/hokeniryo/renkeibyouinlist';

  const features = [];
  const processList = async (url, roleLabel) => {
    const res = await fetch(url);
    if (!res.ok) return;
    const text = decodeCsvBuffer(await res.arrayBuffer());
    const rows = parseCsv(text);
    for (const r of rows) {
      // Find cell containing 品川区
      const addrIdx = r.findIndex((c) => c.includes('品川区'));
      if (addrIdx < 1) continue;
      const name = String(r[addrIdx - 1] || '').trim();
      const addr = String(r[addrIdx] || '').trim();
      const phone = String(r[addrIdx + 1] || '').trim();
      if (!name || name.includes('病院名')) continue;
      const fullAddr = addr.startsWith('東京都') ? addr : `東京都${addr}`;
      const pos = await geocodeGsi(fullAddr);
      if (!pos || !isNearShinagawa(pos.lat, pos.lon)) continue;
      const beds = r.find((c, idx) => idx > addrIdx + 1 && /^\d{2,4}$/.test(c.trim()));
      const helipad = r.some((c) => c.trim() === '〇' || c.trim() === '○');
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [pos.lon, pos.lat] },
        properties: {
          名称: name,
          病院区分: roleLabel,
          所在地: fullAddr,
          電話番号: phone,
          病床数目安: beds ? `${beds}床` : '情報なし',
          ヘリポート: helipad ? 'あり' : 'なし／要確認',
          役割:
            roleLabel === '東京都災害拠点病院'
              ? '重篤傷病者の受入れ・災害医療の中心拠点（24時間緊急対応）'
              : '災害拠点病院と連携し中等症・専門医療等を担う拠点病院',
        },
      });
    }
  };

  await processList(baseUrl, '東京都災害拠点病院');
  await processList(coopUrl, '東京都災害拠点連携病院');

  const outPath = path.join(OUT_DIR, 'shinagawa_disaster_hospitals.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      metadata: {
        sourceTitle: '東京都保健医療局「東京都の災害拠点病院・災害拠点連携病院一覧」',
        sourceUrl: baseUrl,
        license: 'CC BY 4.0',
        count: features.length,
      },
      features,
    })
  );
  console.log(`[disaster_hospitals] wrote ${features.length} hospitals -> ${outPath}`);
}

async function appendSeismicSubsidiesToPreparedness() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/taishinka_servicelist.csv';
  const prepPath = path.join(OUT_DIR, 'shinagawa_preparedness_official.json');
  if (!fs.existsSync(prepPath)) return;
  const prep = JSON.parse(fs.readFileSync(prepPath, 'utf8'));

  const recs = await fetchCsvRecords(url);
  const cleanText = (s) =>
    String(s || '')
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const seismicSubsidies = recs
    .map((r) => {
      const vals = Object.values(r);
      const summary = cleanText(vals[0]);
      const docs = cleanText(vals[1]);
      return { summary, docs };
    })
    .filter((x) => x.summary && x.summary.length > 6);

  prep.seismicSubsidies = seismicSubsidies;
  fs.writeFileSync(prepPath, JSON.stringify(prep, null, 2));
  console.log(
    `[seismic_subsidies] appended ${seismicSubsidies.length} records -> ${prepPath}`
  );
}

// 18b. 品川区公式「火災・風水害見舞金」CSV を preparedness JSON へ統合
async function appendConsolationMoneyToPreparedness() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/huusuigaimimaikin.csv';
  const prepPath = path.join(OUT_DIR, 'shinagawa_preparedness_official.json');
  if (!fs.existsSync(prepPath)) return;
  const prep = JSON.parse(fs.readFileSync(prepPath, 'utf8'));

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  const text = decodeCsvBuffer(await res.arrayBuffer());
  const rows = parseCsv(text).slice(1);
  const clean = (s) =>
    String(s || '')
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const consolationMoney = rows
    .map((cols) => ({
      disasterType: clean(cols[0]),
      damageKind: clean(cols[1]),
      degree: clean(cols[2]),
      scale: clean(cols[3]),
      household: clean(cols[4]),
      amount: clean(cols[5]),
    }))
    .filter((x) => x.disasterType && x.amount);

  prep.consolationMoney = consolationMoney;
  prep.consolationMoneySource = {
    title: '品川区「火災・風水害見舞金」公式オープンデータ（CC BY 4.0）',
    url,
  };
  fs.writeFileSync(prepPath, JSON.stringify(prep, null, 2));
  console.log(
    `[consolation_money] appended ${consolationMoney.length} records -> ${prepPath}`
  );
}

// 19. 東京都福祉局 車椅子使用者対応トイレのバリアフリー情報（令和7年度更新版・品川区内）
async function buildBarrierFreeToilets() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/fukushi/R07/01/3_koukyoshisetsu_barieer_free_wc.csv';
  const recs = await fetchCsvRecords(url);

  // 同一施設・同一座標の複数トイレを1施設に集約し、設備の充実度を統合
  const byKey = new Map();
  for (const r of recs) {
    const addr = String(r['市区町村・番地'] || '').trim();
    if (!addr.includes('品川区')) continue;
    const lon = Number(r['経度']);
    const lat = Number(r['緯度']);
    if (!isNearShinagawa(lat, lon)) continue;

    const facilityName = String(r['施設名'] || '').trim();
    if (!facilityName) continue;
    const key = `${facilityName}|${lon.toFixed(5)}|${lat.toFixed(5)}`;
    const hasOstomate = r['オストメイト用設備がある'] === '○';
    const hasDiaper = r['乳幼児用おむつ交換台等を備えている'] === '○';
    const hasCareBed = r['介助用ベッドを備えている'] === '○';
    const hasWheelchairTurn =
      r['車椅子が転回できる（直径150cm以上の円が内接できる）'] === '○';
    const hasEmergencyBtn =
      r['非常用呼び出しボタンを設置している'] === '○';
    const floor = String(r['設置フロア'] || '').trim();

    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        facilityName,
        address: `東京都${addr}`,
        lon,
        lat,
        count: 1,
        floors: floor ? new Set([floor]) : new Set(),
        ostomate: hasOstomate,
        diaper: hasDiaper,
        careBed: hasCareBed,
        wheelchairTurn: hasWheelchairTurn,
        emergencyBtn: hasEmergencyBtn,
        note: String(r['備考'] || '').trim(),
      });
    } else {
      prev.count += 1;
      if (floor) prev.floors.add(floor);
      prev.ostomate = prev.ostomate || hasOstomate;
      prev.diaper = prev.diaper || hasDiaper;
      prev.careBed = prev.careBed || hasCareBed;
      prev.wheelchairTurn = prev.wheelchairTurn || hasWheelchairTurn;
      prev.emergencyBtn = prev.emergencyBtn || hasEmergencyBtn;
    }
  }

  const features = Array.from(byKey.values()).map((item) => {
    const badges = [];
    if (item.wheelchairTurn) badges.push('車いす転回可');
    if (item.ostomate) badges.push('オストメイト');
    if (item.diaper) badges.push('おむつ交換台');
    if (item.careBed) badges.push('介助用ベッド');
    if (item.emergencyBtn) badges.push('非常呼出ボタン');

    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [item.lon, item.lat] },
      properties: {
        名称: item.facilityName,
        区分: 'バリアフリートイレ（車いす対応）',
        所在地: item.address,
        設置箇所数: `${item.count}カ所`,
        設置フロア: Array.from(item.floors).slice(0, 5).join('・') || '施設内',
        対応設備: badges.join(' / ') || '車いす対応',
        オストメイト: item.ostomate ? 'あり' : 'なし',
        おむつ交換台: item.diaper ? 'あり' : 'なし',
        介助用ベッド: item.careBed ? 'あり' : 'なし',
        備考: item.note || undefined,
        出典: '東京都福祉局「車椅子使用者対応トイレのバリアフリー情報（令和7年度更新版）」（CC BY 4.0）',
        _ostomate: item.ostomate,
        _diaper: item.diaper,
        _careBed: item.careBed,
        _lon: item.lon,
        _lat: item.lat,
      },
    };
  });

  const outPath = path.join(OUT_DIR, 'shinagawa_barrier_free_toilets.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle:
          '東京都福祉局「車椅子使用者対応トイレのバリアフリー情報（令和7年度更新版）」',
        sourceUrl: url,
        license: 'CC BY 4.0',
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[barrier_free_toilets] wrote ${features.length} facilities -> ${outPath}`);
}

// 20. 品川区公式 子育て・児童施設（子育てネウボラ児童センター ＋ 区立幼稚園）
async function buildChildcareFacilities() {
  const neuboraUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/kosodateneubora.csv';
  const kinderUrl =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/kindergarten.csv';

  const [neuboraRecs, kinderRecs] = await Promise.all([
    fetchCsvRecords(neuboraUrl),
    fetchCsvRecords(kinderUrl),
  ]);

  const features = [];

  for (const r of neuboraRecs) {
    const name = String(r['施設名'] || '').trim();
    const lat = Number(String(r['緯度'] || '').trim());
    const lon = Number(String(r['経度'] || '').trim());
    if (!name || !isNearShinagawa(lat, lon)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: name,
        区分: '児童センター（子育てネウボラ相談実施）',
        所在地: `東京都品川区${String(r['所在地'] || '').trim()}`,
        電話番号: String(r['電話番号'] || '').trim(),
        実施曜日: String(r['実施曜日'] || '').trim(),
        出典: '品川区公式オープンデータ「子育てネウボラ相談実施児童センター一覧」（CC BY 4.0）',
        _kind: 'children_center',
        _lon: lon,
        _lat: lat,
      },
    });
  }

  for (const r of kinderRecs) {
    const name = String(r['園名'] || '').trim();
    const lat = Number(String(r['緯度'] || '').trim());
    const lon = Number(String(r['経度'] || '').trim());
    if (!name || !isNearShinagawa(lat, lon)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: name,
        区分: `区立幼稚園（${String(r['種別'] || '').trim() || '幼稚園'}）`,
        所在地: `東京都品川区${String(r['所在地'] || '').trim()}`,
        電話番号: String(r['電話'] || '').trim(),
        最寄り駅: String(r['最寄り駅'] || '').replace(/\r?\n/g, ' ').trim(),
        出典: '品川区公式オープンデータ「区立幼稚園」（CC BY 4.0）',
        _kind: 'kindergarten',
        _lon: lon,
        _lat: lat,
      },
    });
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_childcare_facilities.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle:
          '品川区公式オープンデータ「子育てネウボラ相談実施児童センター一覧」「区立幼稚園」',
        license: 'CC BY 4.0',
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[childcare_facilities] wrote ${features.length} facilities -> ${outPath}`);
}

// 21. 東京都公式 河川監視カメラ（建設局）＋ 海面ライブカメラ（港湾局）品川区・周辺流域
async function buildWaterCameras() {
  const riverUrl =
    'https://www.opendata.metro.tokyo.lg.jp/kensetsu/R4/130001_river-monitoring-cameras.csv';
  const seaUrl =
    'https://www.opendata.metro.tokyo.lg.jp/kouwan/130001_sea-camera.csv';

  const [riverRes, seaRes] = await Promise.all([
    fetch(riverUrl),
    fetch(seaUrl),
  ]);

  const features = [];

  if (riverRes.ok) {
    const riverText = decodeCsvBuffer(await riverRes.arrayBuffer());
    const recs = toRecords(riverText);
    for (const r of recs) {
      const name = String(r['観測所名（映像監視局）'] || '').trim();
      const riverName = String(r['河川名'] || '').trim();
      const videoUrl = String(r['URL（動画）'] || '').trim();
      const lat = Number(r['緯度']);
      const lon = Number(r['経度']);
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      // 品川区周辺流域（目黒川・立会川・古川・渋谷川・呑川・多摩川下流）
      const inRange =
        (lat >= 35.55 && lat <= 35.66 && lon >= 139.67 && lon <= 139.79) ||
        riverName.includes('目黒川') ||
        riverName.includes('立会川');
      if (!inRange) continue;

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          名称: `${riverName} ${name} 監視カメラ`,
          区分: '河川監視カメラ（東京都建設局）',
          河川・水域: riverName,
          ライブ映像URL: videoUrl,
          公式水位システム:
            'https://www.kasen-suibo.metro.tokyo.lg.jp/im/uryosuii/tsim0102g.html',
          出典: '東京都建設局「河川監視カメラ位置情報データ」（CC BY 4.0）',
          _cameraType: 'river',
          _videoUrl: videoUrl,
          _lon: lon,
          _lat: lat,
        },
      });
    }
  }

  if (seaRes.ok) {
    const seaText = decodeCsvBuffer(await seaRes.arrayBuffer());
    const rows = parseCsv(seaText).slice(1);
    for (const cols of rows) {
      const name = String(cols[1] || '').trim();
      const lat = Number(cols[2]);
      const lon = Number(cols[3]);
      const videoUrl = String(cols[4] || '').trim();
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (!(lat >= 35.55 && lat <= 35.66 && lon >= 139.72 && lon <= 139.81)) {
        continue;
      }

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          名称: name,
          区分: '海面・水門ライブカメラ（東京都港湾局）',
          河川・水域: '東京湾・運河・水門',
          ライブ映像URL: videoUrl,
          公式水位システム:
            'https://www.kasen-suibo.metro.tokyo.lg.jp/im/uryosuii/tsim0102g.html',
          出典: '東京都港湾局「海面ライブカメラ位置情報データ」（CC BY 4.0）',
          _cameraType: 'sea',
          _videoUrl: videoUrl,
          _lon: lon,
          _lat: lat,
        },
      });
    }
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_water_cameras.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle:
          '東京都建設局「河川監視カメラ位置情報データ」・東京都港湾局「海面ライブカメラ位置情報データ」',
        license: 'CC BY 4.0',
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[water_cameras] wrote ${features.length} cameras -> ${outPath}`);
}

// 22. 品川区公式「応急給水槽」の位置情報（okyukyusuiso.csv）
async function buildEmergencyWaterTanks() {
  const url =
    'https://www.opendata.metro.tokyo.lg.jp/shinagawa/okyukyusuiso.csv';
  const recs = await fetchCsvRecords(url);
  const features = [];
  let idx = 1;
  for (const r of recs) {
    const cap = Number(String(r['容量'] || '').trim());
    const lat = Number(String(r['緯度'] || '').trim());
    const lon = Number(String(r['経度'] || '').trim());
    if (!isNearShinagawa(lat, lon)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: `品川区 応急給水槽 #${idx}（${Number.isFinite(cap) && cap > 0 ? `${cap.toLocaleString()}t` : '容量未記載'}）`,
        区分: '品川区 応急給水槽（災害時生活・飲料水拠点）',
        貯水容量: Number.isFinite(cap) && cap > 0 ? `${cap.toLocaleString()} トン` : '情報なし',
        出典: '品川区公式オープンデータ「応急給水槽の位置情報」（CC BY 4.0）',
        _capacityTon: Number.isFinite(cap) ? cap : 0,
        _lon: lon,
        _lat: lat,
      },
    });
    idx++;
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_emergency_water_tanks.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle: '品川区「応急給水槽の位置情報」（CC BY 4.0）',
        sourceUrl: url,
        license: 'CC BY 4.0',
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[emergency_water_tanks] wrote ${features.length} tanks -> ${outPath}`);
}

// 23. 品川区公式「ヒヤリハットマップ情報」（令和元年〜令和5年 統合）
async function buildHiyariHatto() {
  const yearSources = [
    { year: '令和5年度', url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hiyari_hatto_r5.csv' },
    { year: '令和4年度', url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hiyari_hatto_r4.csv' },
    { year: '令和3年度', url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hiyari_hatto_r3.csv' },
    { year: '令和2年度', url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hiyari_hatto_r2.csv' },
    { year: '令和元年度', url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/hiyari_hatto_r1.csv' },
  ];

  const features = [];
  for (const src of yearSources) {
    try {
      const recs = await fetchCsvRecords(src.url);
      for (const r of recs) {
        const lat = Number(String(r['緯度'] || '').trim());
        const lon = Number(String(r['経度'] || '').trim());
        if (!isNearShinagawa(lat, lon)) continue;
        const org = String(r['所属団体名'] || '').trim();
        const addr = String(r['地点住所'] || '').trim();
        const traffic = String(r['交通状況'] || '').trim();
        const summary = String(r['概要'] || '').replace(/\r?\n/g, ' ').trim();
        const timing = String(r['発生時期'] || '').trim();
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lon, lat] },
          properties: {
            名称: addr ? `ヒヤリハット（${addr}）` : `ヒヤリハット（${org || src.year}）`,
            区分: `ヒヤリハット地点（${src.year}）`,
            報告団体: org || '品川区地域団体',
            発生時期: timing || src.year,
            地点住所: addr || '品川区内',
            交通状況: traffic || '歩行者・自転車・車両等',
            危険概要: summary || '見通し・通行上の注意箇所',
            出典: `品川区公式オープンデータ「ヒヤリハットマップ情報（${src.year}）」（CC BY 4.0）`,
            _year: src.year,
            _lon: lon,
            _lat: lat,
          },
        });
      }
    } catch (e) {
      console.warn(`[hiyari_hatto] skip ${src.year}:`, e.message);
    }
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_hiyari_hatto.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle: '品川区「ヒヤリハットマップ情報（令和元〜5年度）」（CC BY 4.0）',
        license: 'CC BY 4.0',
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[hiyari_hatto] wrote ${features.length} points -> ${outPath}`);
}

// 24. 品川区公式「指定道路現況図」（要調査箇所・2号・3号・4号道路 統合GeoJSON）
async function buildDesignatedRoads() {
  const sources = [
    {
      kind: '要調査箇所（幅員・接道確認要）',
      code: 'youchosa',
      url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/youchosa.geojson',
    },
    {
      kind: '建築基準法42条1項2号道路（開発道路）',
      code: '2go',
      url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/2godoro.geojson',
    },
    {
      kind: '建築基準法42条1項3号道路（既存道路）',
      code: '3go',
      url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/3godoro.geojson',
    },
    {
      kind: '建築基準法42条1項4号道路（計画道路）',
      code: '4go',
      url: 'https://www.opendata.metro.tokyo.lg.jp/shinagawa/4godoro.geojson',
    },
  ];

  const features = [];
  for (const s of sources) {
    try {
      const res = await fetch(s.url);
      if (!res.ok) continue;
      const geo = await res.json();
      for (const f of geo.features ?? []) {
        if (!f.geometry) continue;
        features.push({
          type: 'Feature',
          geometry: f.geometry,
          properties: {
            名称: s.kind,
            区分: String(f.properties?.['種別'] || s.kind),
            出典: '品川区公式オープンデータ「指定道路現況図」（CC BY 4.0）',
            _roadCode: s.code,
          },
        });
      }
    } catch (e) {
      console.warn(`[designated_roads] skip ${s.code}:`, e.message);
    }
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_designated_roads.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle: '品川区「指定道路現況図（要調査・2号/3号/4号道路）」（CC BY 4.0）',
        license: 'CC BY 4.0',
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[designated_roads] wrote ${features.length} road polygons -> ${outPath}`);
}

// 25. 国土地理院公式「自然災害伝承碑」（品川区・周辺 5基）
async function buildDisasterLore() {
  const url = 'https://maps.gsi.go.jp/xyz/disaster_lore_all/7/113/50.geojson';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  const geo = await res.json();

  const features = [];
  for (const f of geo.features ?? []) {
    if (f.geometry?.type !== 'Point') continue;
    const [lon, lat] = f.geometry.coordinates;
    if (!(lat >= 35.55 && lat <= 35.66 && lon >= 139.67 && lon <= 139.79)) {
      continue;
    }
    const p = f.properties ?? {};
    const name = String(p.LoreName || '自然災害伝承碑').trim();
    const disasterName = String(p.DisasterName || '').replace(/<br\s*\/?>/gi, ' ').trim();
    const isShinagawa = String(p.ID || '').startsWith('13109') || String(p.Address || '').includes('品川区');

    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        名称: name,
        区分: isShinagawa
          ? '品川区 自然災害伝承碑（国土地理院）'
          : '近隣区 自然災害伝承碑（国土地理院）',
        災害名: disasterName,
        災害種別: String(p.DisasterKind || ''),
        建立年: String(p.LoreYear || '不明'),
        所在地: String(p.Address || ''),
        伝承内容: String(p.DisasterInfo || ''),
        石碑写真: p.Image ? String(p.Image) : '',
        過去浸水実績図: 'https://www.suigai-risk.metro.tokyo.lg.jp/',
        出典: '国土地理院「自然災害伝承碑」公式オープンデータ',
        _isShinagawa: isShinagawa,
        _lon: lon,
        _lat: lat,
      },
    });
  }

  const outPath = path.join(OUT_DIR, 'shinagawa_disaster_lore.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify({
      type: 'FeatureCollection',
      meta: {
        sourceTitle: '国土地理院「自然災害伝承碑」',
        sourceUrl: url,
        count: features.length,
        updatedAt: new Date().toISOString(),
      },
      features,
    })
  );
  console.log(`[disaster_lore] wrote ${features.length} monuments -> ${outPath}`);
}

async function main() {
  const onlyNew = process.argv.includes('--only-new');
  if (!onlyNew) {
    await buildShelterDetails();
    await buildSandbags();
    await buildTempStay();
    await buildWaterStations();
    await buildMedicalAid();
    await buildSecondaryShelters();
    await buildDisasterRadio();
    await buildFireStations();
    await buildPreparednessOfficial();
    await buildStayAndEvacRoutes();
    await enrichChokaiWithAssemblyAreas();
    await buildPublicWifi();
    await buildPoliceStations();
    await buildSchoolDistricts();
    await buildFirefightingAssets();
    await buildKitakuSupport();
    await buildDisasterHospitals();
    await appendSeismicSubsidiesToPreparedness();
  }
  await appendConsolationMoneyToPreparedness();
  await buildBarrierFreeToilets();
  await buildChildcareFacilities();
  await buildWaterCameras();
  await buildEmergencyWaterTanks();
  await buildHiyariHatto();
  await buildDesignatedRoads();
  await buildDisasterLore();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
