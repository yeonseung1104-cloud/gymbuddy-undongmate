import express from "express";
import path from "path";
import fs from "fs";
import http from "http";
import dotenv from "dotenv";
import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "http";
import { INITIAL_GYMS, REGION_COORDINATES } from "./src/data/mockData";
import type { ChatMessage, Gym, UserProfile, WaitingUser } from "./src/types";
import {
  fetchRealGymsForRegion,
  fetchRealGymsFast,
  getCachedGyms,
  prefetchPopularRegions,
} from "./src/lib/osmGyms";

dotenv.config();

const isProd = process.env.NODE_ENV === "production";

type SpaceId = "local" | "public";

type ServerState = {
  gyms: Gym[];
  messagesMap: Record<string, ChatMessage[]>;
};

type ClientMessage =
  | { type: "hello"; userId: string; profile?: UserProfile | null }
  | { type: "complete_onboarding"; profile: UserProfile }
  | { type: "join_pool"; gymId: string; user: WaitingUser }
  | { type: "leave_pool"; gymId: string; userId: string }
  | {
      type: "send_message";
      gymId: string;
      message: {
        gymId: string;
        senderId: string;
        senderName: string;
        text: string;
        isSystem?: boolean;
      };
    }
  | { type: "update_profile"; profile: UserProfile }
  | { type: "update_schedules"; userId: string; schedules: UserProfile["schedules"] }
  | { type: "reset_pools" };

const DATA_DIR = path.join(process.cwd(), "data");

function formatTimestamp(): string {
  const d = new Date();
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const period = h < 12 ? "오전" : "오후";
  const hour12 = h % 12 || 12;
  return `${period} ${hour12}:${m}`;
}

function emptyGymCatalog(): Gym[] {
  return INITIAL_GYMS.map((g) => ({
    ...g,
    waitingPool: [],
  }));
}

/** localhost / LAN IP → local · Cloudflare 등 공개 도메인 → public */
function resolveSpace(req: IncomingMessage): SpaceId {
  const forwarded = String(req.headers["x-forwarded-host"] || "")
    .split(",")[0]
    .trim();
  const raw = forwarded || String(req.headers.host || "");
  const host = raw.split(":")[0].toLowerCase();

  if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return "local";
  }
  if (/^10\.\d+\.\d+\.\d+$/.test(host)) return "local";
  if (/^192\.168\.\d+\.\d+$/.test(host)) return "local";
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(host)) return "local";

  return "public";
}

function storePathFor(space: SpaceId): string {
  return path.join(DATA_DIR, `store-${space}.json`);
}

function loadState(space: SpaceId): ServerState {
  const file = storePathFor(space);
  // One-time migrate old single store → local
  const legacy = path.join(DATA_DIR, "store.json");
  try {
    const target = fs.existsSync(file)
      ? file
      : space === "local" && fs.existsSync(legacy)
        ? legacy
        : null;

    if (target) {
      const parsed = JSON.parse(fs.readFileSync(target, "utf-8")) as ServerState;
      if (parsed?.gyms?.length) {
        const byId = new Map(parsed.gyms.map((g) => [g.id, g]));
        const gyms = emptyGymCatalog().map((base) => {
          const saved = byId.get(base.id);
          return saved
            ? {
                ...base,
                waitingPool: saved.waitingPool || [],
                targetCount: saved.targetCount || base.targetCount,
              }
            : base;
        });
        return { gyms, messagesMap: parsed.messagesMap || {} };
      }
    }
  } catch (err) {
    console.warn(`[${space}] Failed to load store:`, err);
  }
  return { gyms: emptyGymCatalog(), messagesMap: {} };
}

function saveState(space: SpaceId, state: ServerState) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(storePathFor(space), JSON.stringify(state, null, 2), "utf-8");
  } catch (err) {
    console.warn(`[${space}] Failed to persist store:`, err);
  }
}

function toWaitingUser(profile: UserProfile): WaitingUser {
  return {
    id: profile.id,
    name: profile.name,
    age: profile.age,
    grade: profile.grade,
    gender: profile.gender,
    timeSlot: profile.timeSlot,
    workoutGoal: profile.workoutGoal,
    joinedAt: "방금 전",
    isVerified: profile.isVerified,
  };
}

function pushSystemMessage(state: ServerState, gymId: string, text: string) {
  const msg: ChatMessage = {
    id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    gymId,
    senderId: "system",
    senderName: "시스템",
    text,
    timestamp: formatTimestamp(),
    isSystem: true,
  };
  state.messagesMap[gymId] = [...(state.messagesMap[gymId] || []), msg];
}

type Workspace = {
  space: SpaceId;
  state: ServerState;
  clients: Set<WebSocket>;
  userSockets: Map<string, Set<WebSocket>>;
};

function createWorkspace(space: SpaceId): Workspace {
  return {
    space,
    state: loadState(space),
    clients: new Set(),
    userSockets: new Map(),
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const workspaces: Record<SpaceId, Workspace> = {
    local: createWorkspace("local"),
    public: createWorkspace("public"),
  };

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "2mb" }));

  // 브라우저 Geolocation 허용 (Cloudflare 터널 포함)
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "geolocation=(self)");
    next();
  });

  app.get("/api/health", (req, res) => {
    const space = resolveSpace(req);
    const ws = workspaces[space];
    res.json({
      status: "ok",
      mode: "realtime",
      space,
      online: ws.clients.size,
      gyms: ws.state.gyms.length,
      spaces: {
        local: { online: workspaces.local.clients.size },
        public: { online: workspaces.public.clients.size },
      },
    });
  });

  app.get("/api/state", (req, res) => {
    const space = resolveSpace(req);
    res.json({ space, ...workspaces[space].state });
  });

  /** OpenStreetMap 실제 헬스장 — 캐시 우선(즉시), 없으면 Overpass */
  const mergeGymList = (wsSpace: Workspace, osm: Gym[]) => {
    if (!osm.length) return;
    const byId = new Map(wsSpace.state.gyms.map((g) => [g.id, g]));
    for (const g of osm) {
      const prev = byId.get(g.id);
      byId.set(
        g.id,
        prev
          ? {
              ...g,
              waitingPool: prev.waitingPool || [],
              targetCount: prev.targetCount || g.targetCount,
            }
          : g
      );
    }
    wsSpace.state.gyms = [...byId.values()];
    saveState(wsSpace.space, wsSpace.state);
  };

  const mergeOsmForRegion = async (wsSpace: Workspace, region: string) => {
    if (!region || !REGION_COORDINATES[region]) {
      return [] as Gym[];
    }
    const osm = await fetchRealGymsForRegion(region);
    mergeGymList(wsSpace, osm);
    return osm;
  };

  app.get("/api/gyms/osm", async (req, res) => {
    const region = String(req.query.region || "");
    if (!region) {
      res.status(400).json({ error: "region required", gyms: [] });
      return;
    }
    if (!REGION_COORDINATES[region]) {
      res.status(400).json({ error: "unknown region", gyms: [] });
      return;
    }
    const space = resolveSpace(req);
    const wsSpace = workspaces[space];

    try {
      const fast = fetchRealGymsFast(region);

      // 캐시/시드 있으면 바로 응답 (경기·인천도 1초 안)
      if (!fast.pending && fast.gyms.length) {
        mergeGymList(wsSpace, fast.gyms);
        broadcastState(wsSpace, null);
        res.json({
          region,
          source: "cache",
          count: fast.gyms.length,
          gyms: fast.gyms,
          pending: false,
        });
        return;
      }

      const cached = getCachedGyms(region);
      if (cached?.length) {
        mergeGymList(wsSpace, cached);
        broadcastState(wsSpace, null);
        res.json({
          region,
          source: "cache",
          count: cached.length,
          gyms: cached,
          pending: false,
        });
        return;
      }

      // 첫 로드만 Overpass 대기
      const gyms = await fast.promise;
      mergeGymList(wsSpace, gyms);
      broadcastState(wsSpace, null);
      res.json({
        region,
        source: "openstreetmap",
        count: gyms.length,
        gyms,
        pending: false,
      });
    } catch (err) {
      console.warn(`[${space}] OSM fetch failed:`, err);
      res.status(502).json({
        error: "실제 헬스장 지도를 불러오지 못했습니다. 잠시 후 다시 시도하세요.",
        region,
        gyms: [],
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true as const,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { maxAge: "1h", index: false }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path === "/ws") return next();
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });

  const broadcastState = (wsSpace: Workspace, notice?: string | null) => {
    saveState(wsSpace.space, wsSpace.state);
    const payload = JSON.stringify({
      type: "state",
      state: wsSpace.state,
      notice: notice ?? null,
      space: wsSpace.space,
    });
    for (const client of wsSpace.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
  };

  const broadcastOnline = (wsSpace: Workspace) => {
    const payload = JSON.stringify({
      type: "connected",
      onlineCount: wsSpace.clients.size,
      space: wsSpace.space,
    });
    for (const client of wsSpace.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
  };

  const joinPool = (wsSpace: Workspace, gymId: string, user: WaitingUser): string | null => {
    const gym = wsSpace.state.gyms.find((g) => g.id === gymId);
    if (!gym) return "체육관을 찾을 수 없습니다.";
    if (gym.waitingPool.some((u) => u.id === user.id)) return null;

    wsSpace.state.gyms = wsSpace.state.gyms.map((g) => ({
      ...g,
      waitingPool: g.waitingPool.filter((u) => u.id !== user.id),
    }));

    const target = wsSpace.state.gyms.find((g) => g.id === gymId)!;
    const updatedPool = [...target.waitingPool, { ...user, joinedAt: "방금 전" }];
    wsSpace.state.gyms = wsSpace.state.gyms.map((g) =>
      g.id === gymId ? { ...g, waitingPool: updatedPool } : g
    );

    let notice = `👋 ${user.name}님이 ${target.name} 대기열에 입장했습니다 (${updatedPool.length}/${target.targetCount}명)`;

    if (updatedPool.length === target.targetCount) {
      pushSystemMessage(
        wsSpace.state,
        gymId,
        `🎉 정원 ${target.targetCount}명이 모여 ${target.name} 그룹 단톡방이 열렸습니다! 실제 학우들과 약속을 잡아보세요.`
      );
      notice = `🎉 [매칭 성공] ${target.name} 단톡방이 열렸습니다!`;
    } else if (updatedPool.length > target.targetCount) {
      notice = `✨ ${user.name}님이 ${target.name} 단톡방에 합류했습니다.`;
    }

    return notice;
  };

  const leavePool = (wsSpace: Workspace, gymId: string, userId: string): string | null => {
    const gym = wsSpace.state.gyms.find((g) => g.id === gymId);
    if (!gym) return "체육관을 찾을 수 없습니다.";
    const leaving = gym.waitingPool.find((u) => u.id === userId);
    wsSpace.state.gyms = wsSpace.state.gyms.map((g) =>
      g.id === gymId
        ? { ...g, waitingPool: g.waitingPool.filter((u) => u.id !== userId) }
        : g
    );
    return leaving ? `${leaving.name}님이 대기열에서 나갔습니다.` : null;
  };

  const updateProfileInPools = (wsSpace: Workspace, profile: UserProfile) => {
    wsSpace.state.gyms = wsSpace.state.gyms.map((gym) => ({
      ...gym,
      waitingPool: gym.waitingPool.map((u) =>
        u.id === profile.id
          ? {
              ...u,
              name: profile.name,
              age: profile.age,
              grade: profile.grade,
              gender: profile.gender,
              timeSlot: profile.timeSlot,
              workoutGoal: profile.workoutGoal,
              isVerified: profile.isVerified,
            }
          : u
      ),
    }));
  };

  wss.on("connection", (ws, req) => {
    const space = resolveSpace(req);
    const wsSpace = workspaces[space];
    wsSpace.clients.add(ws);
    let boundUserId: string | null = null;

    ws.send(
      JSON.stringify({
        type: "connected",
        onlineCount: wsSpace.clients.size,
        space,
      })
    );
    ws.send(
      JSON.stringify({
        type: "state",
        state: wsSpace.state,
        notice: null,
        space,
      })
    );
    broadcastOnline(wsSpace);

    ws.on("message", (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        ws.send(JSON.stringify({ type: "error", message: "잘못된 요청입니다." }));
        return;
      }

      try {
        switch (msg.type) {
          case "hello": {
            boundUserId = msg.userId;
            if (!wsSpace.userSockets.has(msg.userId)) {
              wsSpace.userSockets.set(msg.userId, new Set());
            }
            wsSpace.userSockets.get(msg.userId)!.add(ws);
            const region = msg.profile?.region;
            void (async () => {
              if (region) {
                try {
                  await mergeOsmForRegion(wsSpace, region);
                } catch {
                  /* ignore */
                }
              }
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: "state",
                    state: wsSpace.state,
                    notice: null,
                    space,
                  })
                );
              }
              broadcastOnline(wsSpace);
            })();
            break;
          }
          case "complete_onboarding": {
            const profile = msg.profile;
            boundUserId = profile.id;
            void (async () => {
              if (profile.region) {
                try {
                  await mergeOsmForRegion(wsSpace, profile.region);
                } catch {
                  /* ignore */
                }
              }
              updateProfileInPools(wsSpace, profile);
              let notice: string | null = `🎉 ${profile.name}님, 인증 완료!`;
              if (profile.selectedGymId) {
                notice =
                  joinPool(wsSpace, profile.selectedGymId, toWaitingUser(profile)) ||
                  notice;
              }
              broadcastState(wsSpace, notice);
            })();
            break;
          }
          case "join_pool": {
            broadcastState(wsSpace, joinPool(wsSpace, msg.gymId, msg.user));
            break;
          }
          case "leave_pool": {
            broadcastState(wsSpace, leavePool(wsSpace, msg.gymId, msg.userId));
            break;
          }
          case "send_message": {
            const text = (msg.message.text || "").trim();
            if (!text) break;
            const chatMsg: ChatMessage = {
              id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              gymId: msg.gymId,
              senderId: msg.message.senderId,
              senderName: msg.message.senderName,
              text,
              timestamp: formatTimestamp(),
              isSystem: !!msg.message.isSystem,
            };
            wsSpace.state.messagesMap[msg.gymId] = [
              ...(wsSpace.state.messagesMap[msg.gymId] || []),
              chatMsg,
            ];
            broadcastState(wsSpace, null);
            break;
          }
          case "update_profile": {
            updateProfileInPools(wsSpace, msg.profile);
            broadcastState(wsSpace, null);
            break;
          }
          case "update_schedules": {
            broadcastState(wsSpace, null);
            break;
          }
          case "reset_pools": {
            wsSpace.state = { gyms: emptyGymCatalog(), messagesMap: {} };
            broadcastState(wsSpace, "대기열과 채팅이 초기화되었습니다.");
            break;
          }
          default:
            break;
        }
      } catch (err) {
        console.error(`[${space}] WS handler error:`, err);
        ws.send(
          JSON.stringify({ type: "error", message: "서버 처리 중 오류가 발생했습니다." })
        );
      }
    });

    ws.on("close", () => {
      wsSpace.clients.delete(ws);
      if (boundUserId && wsSpace.userSockets.has(boundUserId)) {
        wsSpace.userSockets.get(boundUserId)!.delete(ws);
        if (wsSpace.userSockets.get(boundUserId)!.size === 0) {
          wsSpace.userSockets.delete(boundUserId);
        }
      }
      broadcastOnline(wsSpace);
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`\n🏋️  GymBuddy 서버 (${isProd ? "production" : "development"})`);
    console.log(`   → 로컬 공간:  http://localhost:${PORT}`);
    console.log(`   → 공개 공간:  Cloudflare 터널 URL (대기열/채팅 완전 분리)`);
    if (!isProd) console.log(`   → 코드 저장 시 HMR 반영`);
    console.log(`   → 헬스장: OpenStreetMap 실제 시설 (지역 선택 시 로드)`);
    console.log("");
    prefetchPopularRegions();
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
