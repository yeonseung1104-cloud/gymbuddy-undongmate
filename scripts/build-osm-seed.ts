/**
 * 전 지역 OSM 헬스장을 한 번 받아 src/data/osmGymsSeed.json 에 저장.
 * 이후 앱은 Overpass 없이 즉시 표시합니다.
 *
 *   npx tsx scripts/build-osm-seed.ts
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { buildSeedPayload } from "../src/lib/osmGyms";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "../src/data/osmGymsSeed.json");

const byRegion = await buildSeedPayload();
const count = Object.values(byRegion).reduce((n, g) => n + g.length, 0);

fs.writeFileSync(
  OUT,
  JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      source: "OpenStreetMap Overpass",
      count,
      byRegion,
    },
    null,
    2
  ),
  "utf-8"
);

console.log(`\nSaved ${count} gyms → ${OUT}`);
