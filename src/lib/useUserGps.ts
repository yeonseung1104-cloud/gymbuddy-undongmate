import { useEffect, useState, useRef, useCallback } from 'react';
import type { LatLng } from './geo';

export type GpsStatus =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable';

export type GpsState = {
  status: GpsStatus;
  coords: LatLng | null;
  accuracyM: number | null;
  errorMessage: string | null;
  source: 'gps' | 'fallback' | 'none';
  useSeoulFallback: boolean;
  refresh: () => void;
};

const CACHE_KEY = 'gymbuddy_last_gps_v5';

function readCache(): { coords: LatLng; accuracyM: number | null } | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as { lat: number; lng: number; accuracyM?: number; at: number };
    if (Date.now() - p.at > 60 * 60 * 1000) return null;
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return null;
    return { coords: { lat: p.lat, lng: p.lng }, accuracyM: p.accuracyM ?? null };
  } catch {
    return null;
  }
}

function writeCache(coords: LatLng, accuracyM: number | null) {
  try {
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ ...coords, accuracyM, at: Date.now() })
    );
  } catch {
    // ignore
  }
}

function getBrowserPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: 2, message: 'no geolocation' });
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * 기기 GPS만 사용. 실패 시 coords=null → 화면에서 선택 도/KAIST 사용.
 * (IP 대략위치는 서울로 고정되는 문제가 있어 제거)
 */
export function useUserGps(): GpsState {
  const cached = readCache();
  const [status, setStatus] = useState<GpsStatus>(cached ? 'granted' : 'idle');
  const [coords, setCoords] = useState<LatLng | null>(cached?.coords ?? null);
  const [accuracyM, setAccuracyM] = useState<number | null>(cached?.accuracyM ?? null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [source, setSource] = useState<'gps' | 'fallback' | 'none'>(cached ? 'gps' : 'none');
  const watchIdRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const clearWatch = () => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const commitGps = useCallback((lat: number, lng: number, acc: number | null) => {
    const next = { lat, lng };
    writeCache(next, acc);
    setCoords(next);
    setAccuracyM(acc);
    setSource('gps');
    setStatus('granted');
    setErrorMessage(null);
  }, []);

  const commitFallback = useCallback((msg: string, denied = false) => {
    setCoords(null);
    setAccuracyM(null);
    setSource('fallback');
    setStatus(denied ? 'denied' : 'unavailable');
    setErrorMessage(msg);
  }, []);

  const requestFix = useCallback(async () => {
    const runId = ++runIdRef.current;
    clearWatch();
    setStatus('requesting');
    setErrorMessage(null);

    let denied = false;

    if (navigator.geolocation) {
      const attempts: PositionOptions[] = [
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
        { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 },
        { enableHighAccuracy: false, timeout: 30000, maximumAge: 0 },
      ];

      for (const opts of attempts) {
        if (runId !== runIdRef.current) return;
        try {
          const pos = await getBrowserPosition(opts);
          if (runId !== runIdRef.current) return;
          commitGps(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);

          watchIdRef.current = navigator.geolocation.watchPosition(
            (p) => {
              if (runId !== runIdRef.current) return;
              commitGps(p.coords.latitude, p.coords.longitude, p.coords.accuracy);
            },
            () => undefined,
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
          );
          return;
        } catch (e) {
          const err = e as { code?: number };
          if (err?.code === 1) {
            denied = true;
            break;
          }
        }
      }
    }

    if (runId !== runIdRef.current) return;

    commitFallback(
      denied
        ? '위치 권한이 없어 선택한 지역(또는 KAIST) 기준으로 표시합니다.'
        : '기기 GPS를 못 받아 선택한 지역(또는 KAIST) 기준으로 표시합니다.',
      denied
    );
  }, [commitGps, commitFallback]);

  useEffect(() => {
    void requestFix();
    return () => {
      runIdRef.current += 1;
      clearWatch();
    };
  }, [requestFix]);

  return {
    status,
    coords,
    accuracyM,
    errorMessage,
    source: coords ? 'gps' : source === 'fallback' ? 'fallback' : source,
    useSeoulFallback: !coords && (status === 'denied' || status === 'unavailable'),
    refresh: () => {
      void requestFix();
    },
  };
}
