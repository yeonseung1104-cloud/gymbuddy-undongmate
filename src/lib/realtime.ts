import type { ChatMessage, Gym, UserProfile, WaitingUser } from '../types';
import { REGION_COORDINATES } from '../data/mockData';

export type SpaceId = 'local' | 'public';

export type ServerState = {
  gyms: Gym[];
  messagesMap: Record<string, ChatMessage[]>;
};

export type ClientToServer =
  | { type: 'hello'; userId: string; profile?: UserProfile | null }
  | { type: 'complete_onboarding'; profile: UserProfile }
  | { type: 'join_pool'; gymId: string; user: WaitingUser }
  | { type: 'leave_pool'; gymId: string; userId: string }
  | { type: 'send_message'; gymId: string; message: Omit<ChatMessage, 'id' | 'timestamp'> & { text: string } }
  | { type: 'update_profile'; profile: UserProfile }
  | { type: 'update_schedules'; userId: string; schedules: UserProfile['schedules'] };

export type ServerToClient =
  | { type: 'state'; state: ServerState; notice?: string | null; space?: SpaceId }
  | { type: 'error'; message: string }
  | { type: 'connected'; onlineCount: number; space?: SpaceId };

type RealtimeHandlers = {
  onState: (state: ServerState, notice?: string | null) => void;
  onOnlineCount?: (count: number) => void;
  onSpace?: (space: SpaceId) => void;
  onError?: (message: string) => void;
  onStatus?: (status: 'connecting' | 'connected' | 'disconnected') => void;
};

/** hostname 기준: localhost/LAN = local, Cloudflare 등 = public */
export function getClientSpace(): SpaceId {
  const host = window.location.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
    return 'local';
  }
  if (/^10\.\d+\.\d+\.\d+$/.test(host)) return 'local';
  if (/^192\.168\.\d+\.\d+$/.test(host)) return 'local';
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(host)) return 'local';
  return 'public';
}

function storageKey(base: string): string {
  return `gymbuddy_${getClientSpace()}_${base}`;
}

function wsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function connectRealtime(handlers: RealtimeHandlers) {
  let socket: WebSocket | null = null;
  let closedByUser = false;
  let retryMs = 800;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const send = (msg: ClientToServer) => {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(msg));
    }
  };

  const connect = () => {
    handlers.onStatus?.('connecting');
    socket = new WebSocket(wsUrl());

    socket.onopen = () => {
      retryMs = 800;
      handlers.onStatus?.('connected');
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as ServerToClient;
        if (data.type === 'state') {
          if (data.space) handlers.onSpace?.(data.space);
          handlers.onState(data.state, data.notice ?? null);
        } else if (data.type === 'connected') {
          if (data.space) handlers.onSpace?.(data.space);
          handlers.onOnlineCount?.(data.onlineCount);
        } else if (data.type === 'error') {
          handlers.onError?.(data.message);
        }
      } catch {
        // ignore malformed payloads
      }
    };

    socket.onclose = () => {
      handlers.onStatus?.('disconnected');
      if (closedByUser) return;
      retryTimer = setTimeout(() => {
        retryMs = Math.min(retryMs * 1.6, 8000);
        connect();
      }, retryMs);
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return {
    send,
    close: () => {
      closedByUser = true;
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    },
  };
}

export function getOrCreateUserId(): string {
  const key = storageKey('user_id');
  let id = localStorage.getItem(key);
  if (!id) {
    id = `user_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

const LEGACY_REGION_MAP: Record<string, string> = {
  '신촌/연희동 캠퍼스': '대전광역시',
  '혜화/대학로 캠퍼스': '대전광역시',
  '안암/성북 캠퍼스': '대전광역시',
  '관악/서울대입구': '대전광역시',
};

function normalizeRegion(region: string | undefined): string {
  if (!region) return '';
  if (LEGACY_REGION_MAP[region]) return LEGACY_REGION_MAP[region];
  if (REGION_COORDINATES[region]) return region;
  // 알 수 없는 옛 값은 KAIST(대전)로
  return '대전광역시';
}

export function loadLocalProfile(fallback: UserProfile): UserProfile {
  try {
    const raw = localStorage.getItem(storageKey('profile'));
    if (!raw) return { ...fallback, id: getOrCreateUserId() };
    const parsed = JSON.parse(raw) as UserProfile;
    const region = normalizeRegion(parsed.region || fallback.region);
    const merged = { ...fallback, ...parsed, region, id: getOrCreateUserId() };
    if (region !== parsed.region) {
      localStorage.setItem(storageKey('profile'), JSON.stringify(merged));
    }
    return merged;
  } catch {
    return { ...fallback, id: getOrCreateUserId() };
  }
}

export function saveLocalProfile(profile: UserProfile) {
  localStorage.setItem(storageKey('profile'), JSON.stringify(profile));
}

export function loadOnboardingDone(): boolean {
  return localStorage.getItem(storageKey('onboarding_done')) === '1';
}

export function saveOnboardingDone(done: boolean) {
  localStorage.setItem(storageKey('onboarding_done'), done ? '1' : '0');
}
