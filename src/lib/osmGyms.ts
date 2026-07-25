import type { Gym } from "../types";
import { REGION_COORDINATES } from "../data/mockData";
import fs from "fs";
import path from "path";

const CACHE_DIR = path.join(process.cwd(), "data", "osm-cache");
const SEED_PATH = path.join(process.cwd(), "src", "data", "osmGymsSeed.json");
const ENDPOINTS = [
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

/** 프로세스 내 즉시 응답용 */
const memoryCache = new Map<string, Gym[]>();
/** 같은 지역 중복 Overpass 방지 */
const inflight = new Map<string, Promise<Gym[]>>();

const NAME_OK =
  /헬스|피트니스|휘트니스|짐|GYM|Gym|gym|Fitness|FITNESS|크로스핏|CrossFit|필라테스|요가|클라이밍|스포츠센터|체육센터|체력단련|헬스장/;
const NAME_NO =
  /태권도|합기도|검도|주짓수|유도|당구|볼링|수영장|골프|테니스|배드민턴|탁구/;

function acceptName(name: string | null | undefined): name is string {
  if (!name || name.length < 2) return false;
  if (name === "헬스장") return false;
  if (NAME_NO.test(name) && !/헬스|피트니스|짐|GYM|gym/i.test(name)) return false;
  return NAME_OK.test(name) || /센터|클럽|스튜디오/.test(name);
}

function pickName(tags: Record<string, string> | undefined) {
  return tags?.name || tags?.["name:ko"] || tags?.["name:en"] || null;
}

function pickAddr(tags: Record<string, string> | undefined, region: string) {
  const parts = [
    tags?.["addr:city"] || tags?.["addr:province"],
    tags?.["addr:district"] || tags?.["addr:suburb"],
    tags?.["addr:neighbourhood"],
    tags?.["addr:street"],
    tags?.["addr:housenumber"],
  ].filter(Boolean);
  if (parts.length) return parts.join(" ");
  if (tags?.["addr:full"]) return tags["addr:full"];
  return `${region} · OpenStreetMap`;
}

type OsmElement = {
  type?: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

function cachePath(region: string) {
  const safe = region.replace(/[^\w가-힣]/g, "_");
  return path.join(CACHE_DIR, `${safe}.json`);
}

function cloneGyms(gyms: Gym[]): Gym[] {
  return gyms.map((g) => ({ ...g, waitingPool: [] }));
}

function readDiskCache(region: string): Gym[] | null {
  try {
    const file = cachePath(region);
    if (!fs.existsSync(file)) return null;
    const parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as {
      at: number;
      gyms: Gym[];
    };
    // 30일 — 느린 Overpass 재조회 최소화
    if (Date.now() - parsed.at > 30 * 24 * 60 * 60 * 1000) return null;
    if (!parsed.gyms?.length) return null;
    return cloneGyms(parsed.gyms);
  } catch {
    return null;
  }
}

function writeDiskCache(region: string, gyms: Gym[]) {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      cachePath(region),
      JSON.stringify({ at: Date.now(), region, gyms }, null, 2),
      "utf-8"
    );
  } catch {
    // ignore
  }
}

/** 빌드에 포함한 시드(있으면 즉시 사용) */
function readSeed(region: string): Gym[] | null {
  try {
    if (!fs.existsSync(SEED_PATH)) return null;
    const seed = JSON.parse(fs.readFileSync(SEED_PATH, "utf-8")) as {
      byRegion?: Record<string, Gym[]>;
    };
    const list = seed.byRegion?.[region];
    if (!list?.length) return null;
    return cloneGyms(list);
  } catch {
    return null;
  }
}

function putCache(region: string, gyms: Gym[]) {
  memoryCache.set(region, cloneGyms(gyms));
  writeDiskCache(region, gyms);
}

/** 캐시만 즉시 반환 (Overpass 안 침) */
export function getCachedGyms(region: string): Gym[] | null {
  const mem = memoryCache.get(region);
  if (mem?.length) return cloneGyms(mem);
  const disk = readDiskCache(region);
  if (disk?.length) {
    memoryCache.set(region, disk);
    return cloneGyms(disk);
  }
  const seed = readSeed(region);
  if (seed?.length) {
    memoryCache.set(region, seed);
    return cloneGyms(seed);
  }
  return null;
}

/** 엔드포인트 레이스 — 먼저 오는 쪽 사용 */
async function queryOverpassFast(query: string): Promise<OsmElement[]> {
  const controllers = ENDPOINTS.map(() => new AbortController());
  const timer = setTimeout(() => controllers.forEach((c) => c.abort()), 22000);

  try {
    const result = await Promise.any(
      ENDPOINTS.map(async (endpoint, i) => {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "GymBuddy/1.0 (education)",
          },
          body: new URLSearchParams({ data: query }),
          signal: controllers[i].signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { elements?: OsmElement[] };
        // 성공한 쪽 외 abort
        controllers.forEach((c, j) => {
          if (j !== i) c.abort();
        });
        return json.elements || [];
      })
    );
    return result;
  } finally {
    clearTimeout(timer);
  }
}

function parseElements(
  region: string,
  center: { lat: number; lng: number },
  elements: OsmElement[]
): Gym[] {
  const seen = new Set<string>();
  const gyms: Gym[] = [];

  for (const e of elements) {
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
      location: pickAddr(e.tags, region),
      distance: "—",
      lat,
      lng,
      targetCount: 2,
      waitingPool: [],
      region,
      source: "openstreetmap",
    });
  }

  gyms.sort((a, b) => {
    const da = (a.lat - center.lat) ** 2 + (a.lng - center.lng) ** 2;
    const db = (b.lat - center.lat) ** 2 + (b.lng - center.lng) ** 2;
    return da - db;
  });
  return gyms.slice(0, 18);
}

  // 대전은 유성(KAIST)+둔산 두 군데를 합쳐 빈약하게 안 보이게
  const EXTRA_CENTERS: Record<string, { lat: number; lng: number }[]> = {
    대전광역시: [
      { lat: 36.3721, lng: 127.3604 },
      { lat: 36.3504, lng: 127.3848 },
    ],
  };

  async function fetchFromOverpass(region: string): Promise<Gym[]> {
    const center = REGION_COORDINATES[region];
    if (!center) return [];

    const centers = EXTRA_CENTERS[region] || [center];
    const radius = 11000;
    const parts = centers
      .map(
        (c) =>
          `node["leisure"="fitness_centre"](around:${radius},${c.lat},${c.lng});`
      )
      .join("\n");
    const q = `[out:json][timeout:20];(${parts});out body 50;`;

    const elements = await queryOverpassFast(q);
    return parseElements(region, center, elements);
  }

/**
 * 지역 헬스장.
 * - 캐시/시드 있으면 즉시
 * - 없으면 Overpass (동일 지역 동시요청은 하나로 합침)
 */
export async function fetchRealGymsForRegion(region: string): Promise<Gym[]> {
  const hit = getCachedGyms(region);
  if (hit) return hit;

  const existing = inflight.get(region);
  if (existing) return existing;

  const job = (async () => {
    try {
      const gyms = await fetchFromOverpass(region);
      if (gyms.length) putCache(region, gyms);
      return gyms;
    } finally {
      inflight.delete(region);
    }
  })();

  inflight.set(region, job);
  return job;
}

/** 캐시 즉시 + 백그라운드 갱신(선택) */
export function fetchRealGymsFast(
  region: string
): { gyms: Gym[]; pending: boolean; promise: Promise<Gym[]> } {
  const hit = getCachedGyms(region);
  if (hit) {
    return { gyms: hit, pending: false, promise: Promise.resolve(hit) };
  }
  const promise = fetchRealGymsForRegion(region);
  return { gyms: [], pending: true, promise };
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        results[idx] = await fn(items[idx]);
      }
    })
  );
  return results;
}

/** 전 지역 병렬 프리페치 — 서버 켜자마자 캐시 채움 */
export function prefetchPopularRegions() {
  const regions = Object.keys(REGION_COORDINATES);
  void (async () => {
    // 시드/디스크 먼저 메모리에
    for (const r of regions) {
      getCachedGyms(r);
    }
    const missing = regions.filter((r) => !getCachedGyms(r)?.length);
    if (!missing.length) {
      console.log(`[osm] 전 지역 캐시 준비됨 (${regions.length})`);
      return;
    }
    console.log(`[osm] ${missing.length}개 지역 Overpass 프리페치 중…`);
    await mapPool(missing, 3, async (r) => {
      try {
        const list = await fetchRealGymsForRegion(r);
        console.log(`[osm] ${r}: ${list.length}곳`);
      } catch (e) {
        console.warn(`[osm] ${r} 실패:`, (e as Error).message);
      }
    });
    console.log("[osm] 프리페치 완료");
  })();
}

/** 시드 파일 생성용 — 스크립트에서 호출 */
export async function buildSeedPayload(): Promise<Record<string, Gym[]>> {
  const byRegion: Record<string, Gym[]> = {};
  await mapPool(Object.keys(REGION_COORDINATES), 3, async (r) => {
    try {
      byRegion[r] = await fetchRealGymsForRegion(r);
      console.log(`[seed] ${r}: ${byRegion[r].length}`);
    } catch (e) {
      console.warn(`[seed] ${r}`, (e as Error).message);
      byRegion[r] = getCachedGyms(r) || [];
    }
  });
  return byRegion;
}
