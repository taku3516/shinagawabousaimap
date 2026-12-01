import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const nestedCesium = path.join(distDir, 'shinagawabousaimap', 'cesium');
const targetCesium = path.join(distDir, 'cesium');

if (fs.existsSync(nestedCesium)) {
  fs.rmSync(targetCesium, { recursive: true, force: true });
  fs.renameSync(nestedCesium, targetCesium);
  const nestedParent = path.dirname(nestedCesium);
  if (fs.existsSync(nestedParent) && fs.readdirSync(nestedParent).length === 0) {
    fs.rmdirSync(nestedParent);
  }
  console.log('[fix-cesium-dist] Moved dist/shinagawabousaimap/cesium -> dist/cesium');
}
