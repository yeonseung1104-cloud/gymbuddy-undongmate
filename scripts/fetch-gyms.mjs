/**
 * OpenStreetMap(Overpass)에서 실제 fitness_centre를 가져와
 * src/data/realGyms.json 으로 저장합니다.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "../src/data/realGyms.json");
const ENDPOINT = "https://overpass.kumi.systems/api/interpreter";

const REGIONS = [
  { id: "서울특별시", lat: 37.5665, lng: 126.978, radius: 14000 },
  { id: "경기도", lat: 37.2636, lng: 127.0286, radius: 14000 },
  { id: "인천광역시", lat: 37.4563, lng: 126.7052, radius: 12000 },
  { id: "부산광역시", lat: 35.1796, lng: 129.0756, radius: 14000 },
  { id: "대구광역시", lat: 35.8714, lng: 128.6014, radius: 12000 },
  { id: "대전광역시", lat: 36.3721, lng: 127.3604, radius: 12000 },
  { id: "광주광역시", lat: 35.1595, lng: 126.8526, radius: 12000 },
  { id: "울산광역시", lat: 35.5384, lng: 129.3114, radius: 12000 },
  { id: "세종특별자치시", lat: 36.4801, lng: 127.289, radius: 10000 },
  { id: "강원특별자치도", lat: 37.8813, lng: 127.7298, radius: 12000 },
  { id: "충청북도", lat: 36.6424, lng: 127.489, radius: 12000 },
  { id: "충청남도", lat: 36.8151, lng: 127.1139, radius: 12000 },
  { id: "전북특별자치도", lat: 35.8242, lng: 127.148, radius: 12000 },
  { id: "전라남도", lat: 34.8118, lng: 126.3922, radius: 12000 },
  { id: "경상북도", lat: 36.019, lng: 129.3435, radius: 12000 },
  { id: "경상남도", lat: 35.228, lng: 128.6811, radius: 14000 },
  { id: "제주특별자치도", lat: 33.4996, lng: 126.5312, radius: 12000 },
];

const NAME_OK =
  /헬스|피트니스|휘트니스|짐|GYM|Gym|gym|Fitness|FITNESS|크로스핏|CrossFit|필라테스|요가|클라이밍|스포츠센터|체육센터|체력단련/;
const NAME_NO =
  /태권도|합기도|검도|주짓수|유도|복싱(?!.*짐)|당구|볼링|수영장|골프|테니스|배드민턴|탁구/;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function overpass(query) {
  const body = new URLSearchParams({ data: query });
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "GymBuddy/1.0 (education project)",
    },
    body,
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return res.json();
}

function pickName(tags) {
  return tags?.name || tags?.["name:ko"] || tags?.["name:en"] || null;
}

function pickAddr(tags, region) {
  const parts = [
    tags?.["addr:city"] || tags?.["addr:province"],
    tags?.["addr:district"] || tags?.["addr:suburb"],
    tags?.["addr:neighbourhood"] || tags?.["addr:quarter"],
    tags?.["addr:street"],
    tags?.["addr:housenumber"],
  ].filter(Boolean);
  if (parts.length) return parts.join(" ");
  if (tags?.["addr:full"]) return tags["addr:full"];
  return `${region} (OpenStreetMap)`;
}

function acceptName(name) {
  if (!name || name === "헬스장" || name.length < 2) return false;
  if (NAME_NO.test(name) && !NAME_OK.test(name)) return false;
  return NAME_OK.test(name) || /센터|클럽|스튜디오/.test(name);
}

async function fetchRegion(region) {
  const q = `
[out:json][timeout:90];
(
  node["leisure"="fitness_centre"](around:${region.radius},${region.lat},${region.lng});
  way["leisure"="fitness_centre"](around:${region.radius},${region.lat},${region.lng});
  node["amenity"="gym"](around:${region.radius},${region.lat},${region.lng});
  way["amenity"="gym"](around:${region.radius},${region.lat},${region.lng});
  node["leisure"="sports_centre"]["sport"~"fitness|multi"](around:${region.radius},${region.lat},${region.lng});
);
out center 60;
`;
  const json = await overpass(q);
  const seen = new Set();
  const gyms = [];
  for (const e of json.elements || []) {
    const name = pickName(e.tags);
    if (!acceptName(name)) continue;
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (typeof lat !== "number" || typeof lng !== "number") continue;
    const key = `${name}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    gyms.push({
      id: `osm-${e.type?.[0] || "n"}${e.id}`,
      name,
      location: pickAddr(e.tags, region.id),
      distance: "—",
      lat,
      lng,
      targetCount: 2,
      waitingPool: [],
      region: region.id,
      source: "openstreetmap",
    });
  }
  // 가까운 순 정렬 후 지역당 최대 18곳
  gyms.sort((a, b) => {
    const da = (a.lat - region.lat) ** 2 + (a.lng - region.lng) ** 2;
    const db = (b.lat - region.lat) ** 2 + (b.lng - region.lng) ** 2;
    return da - db;
  });
  return gyms.slice(0, 18);
}

async function main() {
  const all = [];
  for (const region of REGIONS) {
    process.stdout.write(`fetch ${region.id}… `);
    let tries = 0;
    for (;;) {
      try {
        const list = await fetchRegion(region);
        console.log(`${list.length}곳`);
        all.push(...list);
        break;
      } catch (err) {
        tries += 1;
        console.log(`fail(${tries}) ${err.message}`);
        if (tries >= 3) break;
        await sleep(4000 * tries);
      }
    }
    await sleep(2500);
  }

  // id 중복 제거
  const byId = new Map();
  for (const g of all) byId.set(g.id, g);
  const gyms = [...byId.values()];

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString(),
        source: "OpenStreetMap Overpass (leisure=fitness_centre / amenity=gym)",
        count: gyms.length,
        gyms,
      },
      null,
      2
    ),
    "utf-8"
  );
  console.log(`\nSaved ${gyms.length} gyms → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
