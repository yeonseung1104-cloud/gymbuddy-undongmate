import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Gym, UserProfile } from '../types';
import {
  KAIST_CENTER,
  SERVICE_RADIUS_KM,
  distanceKm,
  formatDistanceKm,
  isWithinRadius,
  type LatLng,
} from '../lib/geo';
import { REGION_COORDINATES } from '../data/mockData';
import type { GpsState } from '../lib/useUserGps';
import {
  Users,
  Compass,
  MessageCircle,
  X,
  UserPlus,
  UserMinus,
  Sparkles,
  ShieldCheck,
  Clock,
  Maximize2,
  Navigation,
  AlertCircle,
} from 'lucide-react';

interface MapViewProps {
  gyms: Gym[];
  user: UserProfile;
  gps: GpsState;
  onJoinPool: (gymId: string) => void;
  onLeavePool: (gymId: string) => void;
  onOpenChat: (gymId: string) => void;
}

function flyToAnchor(map: L.Map, circle: L.Circle | null, target: LatLng, zoom = 14) {
  map.invalidateSize();
  if (circle) {
    circle.setLatLng([target.lat, target.lng]);
  }
  // fitBounds 대신 setView — 내 좌표로 확실히 이동
  map.setView([target.lat, target.lng], zoom, { animate: true });
}

export const MapView: React.FC<MapViewProps> = ({
  gyms,
  user,
  gps,
  onJoinPool,
  onLeavePool,
  onOpenChat,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const userMarkerRef = useRef<L.Marker | null>(null);
  const radiusCircleRef = useRef<L.Circle | null>(null);
  const lastFlownKeyRef = useRef<string>('');
  const [mapReady, setMapReady] = useState(false);

  // 지도 중심: 선택한 도 → 없으면 KAIST (신촌/서울 GPS가 지도를 가로채지 않음)
  // GPS는 선택 지역(또는 KAIST) 근처(40km)일 때만 “나” 핀·거리 계산에 사용
  const regionCenter: LatLng =
    (user.region && REGION_COORDINATES[user.region]) || KAIST_CENTER;

  const gpsNearRegion =
    gps.source === 'gps' &&
    gps.coords != null &&
    distanceKm(gps.coords, regionCenter) <= 40;

  const usingGps = gpsNearRegion;
  /** 지도 카메라·원 = 선택 도/KAIST */
  const anchor: LatLng = regionCenter;
  /** 헬스장 필터·거리: GPS가 지역 근처면 GPS, 아니면 지역 중심 */
  const filterCenter: LatLng =
    gpsNearRegion && gps.coords ? gps.coords : regionCenter;
  /** “나” 핀 */
  const mePin: LatLng = filterCenter;
  const cameraReady = true;

  const visibleGyms = useMemo(() => {
    return gyms
      .filter((g) => isWithinRadius({ lat: g.lat, lng: g.lng }, filterCenter))
      .map((g) => {
        const d = distanceKm(filterCenter, { lat: g.lat, lng: g.lng });
        return { ...g, distance: formatDistanceKm(d) };
      })
      .sort(
        (a, b) =>
          distanceKm(filterCenter, { lat: a.lat, lng: a.lng }) -
          distanceKm(filterCenter, { lat: b.lat, lng: b.lng })
      );
  }, [gyms, filterCenter.lat, filterCenter.lng]);

  const userRegisteredGym =
    visibleGyms.find((g) => g.id === user.selectedGymId) || visibleGyms[0] || null;
  const [selectedGym, setSelectedGym] = useState<Gym | null>(userRegisteredGym);

  const handleFitRadius = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    flyToAnchor(map, radiusCircleRef.current, anchor, usingGps ? 12 : 11);
  };

  const handleFlyToMe = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (usingGps && gps.coords) {
      flyToAnchor(map, radiusCircleRef.current, gps.coords, 13);
      return;
    }
    gps.refresh();
  };

  // Init map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [KAIST_CENTER.lat, KAIST_CENTER.lng],
      zoom: 13,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);
    mapInstanceRef.current = map;

    radiusCircleRef.current = L.circle([KAIST_CENTER.lat, KAIST_CENTER.lng], {
      radius: SERVICE_RADIUS_KM * 1000,
      color: '#FF6C7C',
      weight: 2,
      fillColor: '#FF6C7C',
      fillOpacity: 0.06,
      dashArray: '6 8',
    }).addTo(map);

    const syncSize = () => map.invalidateSize({ animate: false });
    const t1 = setTimeout(syncSize, 50);
    const t2 = setTimeout(syncSize, 200);
    const t3 = setTimeout(syncSize, 500);
    const t4 = setTimeout(syncSize, 1200);
    window.addEventListener('resize', syncSize);
    window.addEventListener('orientationchange', syncSize);
    document.addEventListener('visibilitychange', syncSize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      ro = new ResizeObserver(() => syncSize());
      ro.observe(mapContainerRef.current);
      const parent = mapContainerRef.current.parentElement;
      if (parent) ro.observe(parent);
    }

    setMapReady(true);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', syncSize);
      document.removeEventListener('visibilitychange', syncSize);
      ro?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      radiusCircleRef.current = null;
      userMarkerRef.current = null;
      markersRef.current = {};
      lastFlownKeyRef.current = '';
      setMapReady(false);
    };
  }, []);

  // 선택 도 / KAIST 로 지도 강제 이동 (서울 GPS로 카메라 안 훔침)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady || !cameraReady) return;

    const target = anchor;
    const zoom = 13;
    const key = `region:${user.region || 'kaist'}:${anchor.lat.toFixed(4)},${anchor.lng.toFixed(4)}`;

    const go = () => {
      const m = mapInstanceRef.current;
      if (!m) return;
      flyToAnchor(m, radiusCircleRef.current, target, zoom);
    };

    const force = lastFlownKeyRef.current !== key;
    lastFlownKeyRef.current = key;

    go();
    const delays = force ? [80, 250, 600, 1200] : [80, 400];
    const timers = delays.map((ms) => setTimeout(go, ms));
    return () => timers.forEach(clearTimeout);
  }, [
    mapReady,
    cameraReady,
    anchor.lat,
    anchor.lng,
    user.region,
  ]);

  // 원은 지도 중심(선택 도) 기준 — GPS만 가까운 경우 핀만 이동
  useEffect(() => {
    radiusCircleRef.current?.setLatLng([filterCenter.lat, filterCenter.lng]);
    radiusCircleRef.current?.setStyle({
      color: usingGps ? '#FF6C7C' : '#64748b',
    });
  }, [filterCenter.lat, filterCenter.lng, usingGps]);

  // Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    Object.values(markersRef.current).forEach((m: L.Marker) => m.remove());
    markersRef.current = {};

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    // 항상 "나"/지역 핀 표시
    const pinLat = mePin.lat;
    const pinLng = mePin.lng;
    const pinLabel = usingGps
      ? `📍 나 (${user.name || '나'})`
      : user.region
        ? `📍 ${user.region}`
        : `📍 KAIST (기본)`;
    const pinColor = usingGps ? '#FF6C7C' : '#64748b';

    const userIcon = L.divIcon({
      className: 'user-location-marker',
      html: `
        <div style="transform: translate(-50%, -100%); display:flex; flex-direction:column; align-items:center; pointer-events:none;">
          <div style="
            width:44px;height:44px;border-radius:9999px;
            background:${pinColor};border:4px solid #fff;
            box-shadow:0 4px 14px rgba(0,0,0,.35);
            display:flex;align-items:center;justify-content:center;
            position:relative;
          ">
            <div style="position:absolute;inset:-8px;border-radius:9999px;background:${pinColor};opacity:.35;animation:ping 1.2s cubic-bezier(0,0,.2,1) infinite;"></div>
            <span style="color:#fff;font-size:18px;font-weight:900;line-height:1;position:relative;z-index:1;">나</span>
          </div>
          <div style="
            width:0;height:0;border-left:10px solid transparent;border-right:10px solid transparent;
            border-top:12px solid ${pinColor};margin-top:-3px;
            filter:drop-shadow(0 2px 2px rgba(0,0,0,.2));
          "></div>
          <span style="
            margin-top:6px;background:#0f172a;color:#fff;font-size:11px;font-weight:800;
            padding:4px 10px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25);
          ">${pinLabel}</span>
        </div>
        <style>@keyframes ping{75%,100%{transform:scale(1.6);opacity:0}}</style>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    userMarkerRef.current = L.marker([pinLat, pinLng], {
      icon: userIcon,
      zIndexOffset: 2000,
      interactive: false,
    }).addTo(map);

    visibleGyms.forEach((gym) => {
      const isSelected = selectedGym?.id === gym.id;
      const isMyRegisteredGym = user.selectedGymId === gym.id;
      const isThresholdMet = gym.waitingPool.length >= gym.targetCount;

      const bgClass = isSelected
        ? 'bg-pink-500 text-white border-pink-600 shadow-xl scale-110'
        : isMyRegisteredGym
          ? 'bg-rose-600 text-white border-rose-700 shadow-md'
          : isThresholdMet
            ? 'bg-emerald-600 text-white border-emerald-700 shadow-md'
            : 'bg-white text-slate-800 border-slate-200 shadow-sm hover:border-pink-400';

      const tailBorderClass = isSelected
        ? 'border-t-pink-500'
        : isMyRegisteredGym
          ? 'border-t-rose-600'
          : isThresholdMet
            ? 'border-t-emerald-600'
            : 'border-t-white';

      const shortName = gym.name
        .replace(' (신촌점)', '')
        .replace(' (이대점)', '')
        .replace(' (대학로점)', '')
        .replace(' (안암점)', '')
        .replace(' (서울대입구점)', '')
        .replace(' (서울대입구역점)', '')
        .replace(' (서강대점)', '')
        .replace(' (홍대범선점)', '')
        .replace(' (홍대점)', '')
        .replace(' (혜화점)', '');

      const gymIcon = L.divIcon({
        className: 'custom-leaflet-gym-marker',
        html: `
          <div style="transform: translate(-50%, -100%); display: inline-flex; flex-direction: column; align-items: center; cursor: pointer;">
            <div class="px-2.5 py-1 rounded-2xl border flex items-center gap-1 font-extrabold text-[11px] whitespace-nowrap ${bgClass} transition-transform">
              <span>${shortName}</span>
              <span class="text-[9px] px-1.5 py-0.2 rounded-full font-black ${
                isSelected || isMyRegisteredGym || isThresholdMet
                  ? 'bg-white text-pink-600'
                  : 'bg-pink-100 text-pink-700'
              }">${gym.waitingPool.length}/${gym.targetCount}</span>
            </div>
            <div class="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[7px] -mt-0.5 ${tailBorderClass}"></div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([gym.lat, gym.lng], { icon: gymIcon }).addTo(map);
      marker.on('click', () => {
        setSelectedGym(gym);
        map.panTo([gym.lat, gym.lng], { animate: true, duration: 0.5 });
      });
      markersRef.current[gym.id] = marker;
    });
  }, [visibleGyms, selectedGym, user.selectedGymId, user.name, usingGps, mePin.lat, mePin.lng, mapReady]);

  useEffect(() => {
    if (!selectedGym) {
      if (visibleGyms[0]) setSelectedGym(visibleGyms[0]);
      return;
    }
    const updated = visibleGyms.find((g) => g.id === selectedGym.id);
    if (updated) setSelectedGym(updated);
    else if (visibleGyms[0]) setSelectedGym(visibleGyms[0]);
    else setSelectedGym(null);
  }, [visibleGyms]);

  const statusBanner = (() => {
    if (gps.status === 'requesting' || gps.status === 'idle') {
      return { tone: 'amber' as const, text: '위치를 확인하는 중… 브라우저에서 위치 허용을 눌러주세요.' };
    }
    if (gps.source === 'gps' && gps.coords && !usingGps) {
      return {
        tone: 'amber' as const,
        text: `GPS가 ${user.region || 'KAIST'}에서 멀어 ${user.region || 'KAIST'} 지도로 표시 · ${visibleGyms.length}곳`,
      };
    }
    if (usingGps && gps.coords) {
      return {
        tone: 'emerald' as const,
        text: `GPS ${gps.coords.lat.toFixed(5)}, ${gps.coords.lng.toFixed(5)} · ${user.region || 'KAIST'} 근처 · 반경 ${SERVICE_RADIUS_KM}km · ${visibleGyms.length}곳`,
      };
    }
    if (user.region) {
      return {
        tone: 'amber' as const,
        text: `${user.region} 기준 · 반경 ${SERVICE_RADIUS_KM}km · ${visibleGyms.length}곳`,
      };
    }
    return {
      tone: 'slate' as const,
      text: gps.errorMessage || `KAIST 기본 지도 · 반경 ${SERVICE_RADIUS_KM}km`,
    };
  })();

  const toneClass =
    statusBanner.tone === 'emerald'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : statusBanner.tone === 'amber'
        ? 'bg-amber-50 border-amber-200 text-amber-800'
        : 'bg-slate-50 border-slate-200 text-slate-700';

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full bg-[#FFF9FA] relative overflow-hidden">
      {/* absolute inset-0: 모바일에서 flex h-full=0 되어 지도 안 보이는 문제 방지 */}
      <div className="relative flex-1 min-h-0 overflow-hidden border-b border-pink-100">
        <div
          ref={mapContainerRef}
          className="absolute inset-0 z-0 bg-slate-200"
          style={{ width: '100%', height: '100%' }}
        />

        <div className="absolute top-3 left-3 right-3 z-10 flex flex-col gap-2 pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md px-3 py-2 rounded-2xl border border-pink-200 shadow-md flex items-center justify-between pointer-events-auto mt-10">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  usingGps ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'
                }`}
              />
              <span className="text-xs font-black text-slate-800 truncate">
                {usingGps
                  ? `내 위치 ±${SERVICE_RADIUS_KM}km`
                  : `${user.region || 'KAIST'} ±${SERVICE_RADIUS_KM}km`}
              </span>
              <span className="text-[10px] text-pink-600 bg-pink-50 px-2 py-0.5 rounded-full font-bold shrink-0">
                {visibleGyms.length}곳
              </span>
            </div>

            <button
              onClick={handleFitRadius}
              className="text-[10px] font-extrabold text-slate-700 bg-slate-100 hover:bg-pink-50 hover:text-pink-600 px-2.5 py-1 rounded-xl flex items-center gap-1 transition shrink-0"
            >
              <Maximize2 className="w-3 h-3 text-pink-500" />
              반경
            </button>
          </div>

          <div
            className={`pointer-events-auto px-3 py-2 rounded-2xl border shadow-sm text-[11px] font-bold flex items-start gap-2 ${toneClass}`}
          >
            {gps.coords ? (
              <Navigation className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{statusBanner.text}</span>
          </div>
        </div>

        {/* 크게 보이는 내 위치 버튼 */}
        <button
          type="button"
          onClick={() => {
            lastFlownKeyRef.current = '';
            const map = mapInstanceRef.current;
            // 이미 좌표 있으면 즉시 그쪽으로, 없으면 GPS 재요청
            if (gps.coords && map) {
              flyToAnchor(map, radiusCircleRef.current, gps.coords, 15);
            } else if (map) {
              flyToAnchor(map, radiusCircleRef.current, anchor, 13);
            }
            gps.refresh();
          }}
          className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[60] pointer-events-auto flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-[#FF6C7C] hover:bg-[#E84858] text-white font-black text-sm shadow-2xl border-2 border-white active:scale-95 transition whitespace-nowrap"
        >
          <Compass className="w-5 h-5" />
          내 위치 핀으로 이동
        </button>
      </div>

      {selectedGym && (
        <div className="bg-white rounded-t-[32px] border-t border-slate-200 shadow-2xl p-4 space-y-3 z-30 shrink-0 max-h-[50vh] overflow-y-auto animate-in slide-in-from-bottom-6 duration-300">
          <div className="flex items-start justify-between pb-2 border-b border-pink-100">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base text-slate-800">{selectedGym.name}</h3>
                {user.selectedGymId === selectedGym.id && (
                  <span className="text-[10px] font-black bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full border border-rose-300">
                    내 인증 헬스장
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedGym.location} ·{' '}
                <span className="font-bold text-pink-600">
                  {usingGps ? `나로부터 ${selectedGym.distance}` : `${user.region || 'KAIST'} ${selectedGym.distance}`}
                </span>
              </p>
            </div>
            <button
              onClick={() => setSelectedGym(null)}
              className="p-1.5 rounded-full bg-slate-100 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedGym.waitingPool.length >= selectedGym.targetCount ? (
            <div className="bg-gradient-to-r from-pink-500 to-rose-600 text-white p-3.5 rounded-2xl shadow-md flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-pink-200" />
                  <span className="text-xs font-black">정원 {selectedGym.targetCount}명 달성!</span>
                </div>
                <p className="text-[11px] text-pink-100 mt-0.5 font-medium">
                  단톡방이 열렸습니다. 오운완 약속을 정해보세요!
                </p>
              </div>
              <button
                onClick={() => onOpenChat(selectedGym.id)}
                className="shrink-0 bg-white text-pink-600 hover:bg-pink-50 text-xs font-black px-3.5 py-2 rounded-xl shadow transition active:scale-95 flex items-center gap-1"
              >
                <MessageCircle className="w-4 h-4" />
                <span>단톡방 입장</span>
              </button>
            </div>
          ) : (
            <div className="bg-pink-50 border border-pink-200 p-3 rounded-2xl text-xs space-y-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-pink-500" />
                  <span className="font-bold text-slate-700">
                    대기 인원:{' '}
                    <span className="text-pink-600 font-extrabold">
                      {selectedGym.waitingPool.length}명
                    </span>{' '}
                    / {selectedGym.targetCount}명
                  </span>
                </div>
                <span className="text-[10px] text-pink-700 font-extrabold bg-pink-100 px-2 py-0.5 rounded-md">
                  {selectedGym.targetCount - selectedGym.waitingPool.length}명 더 모이면 단톡방
                </span>
              </div>
              {selectedGym.waitingPool.some((u) => u.id === user.id) && (
                <p className="text-[11px] text-pink-600 font-extrabold flex items-center gap-1 pt-1 border-t border-pink-200/60">
                  <Clock className="w-3.5 h-3.5 text-pink-500" />
                  대기 중 · 다른 친구가 들어오면 단톡방이 열립니다.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-pink-500" />
                <span>매칭 가능한 동문 메이트</span>
              </h4>
              <span className="text-[10px] text-pink-600 font-bold flex items-center gap-1">
                <Clock className="w-3 h-3" /> {user.timeSlot} 매칭 우선
              </span>
            </div>

            {selectedGym.waitingPool.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-2xl">
                아직 대기 중인 친구가 없습니다. 친구에게 링크를 공유하고 같이 참여하세요!
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {selectedGym.waitingPool.map((waitingUser) => {
                  const isTimeMatched = waitingUser.timeSlot === user.timeSlot;
                  return (
                    <div
                      key={waitingUser.id}
                      className={`p-2.5 rounded-2xl border flex items-center justify-between transition ${
                        isTimeMatched
                          ? 'bg-rose-50/80 border-pink-200 shadow-2xs'
                          : 'bg-slate-50/60 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-pink-500 to-rose-500 text-white font-black text-xs flex items-center justify-center border-2 border-white shadow-xs">
                          {waitingUser.name[0]}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-xs text-slate-800">
                              {waitingUser.name}
                            </span>
                            <span className="text-[11px] font-bold text-pink-700 bg-pink-100 px-2 py-0.2 rounded-full">
                              {waitingUser.age}세 ({waitingUser.grade}) • {waitingUser.gender}
                            </span>
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          </div>
                          <div className="text-[10px] text-slate-500 font-semibold flex items-center gap-2 mt-0.5">
                            <span>⏰ {waitingUser.timeSlot}</span>
                            <span>🎯 {waitingUser.workoutGoal}</span>
                          </div>
                        </div>
                      </div>
                      {waitingUser.id === user.id ? (
                        <span className="text-[10px] font-extrabold text-pink-700 bg-pink-100 px-2 py-0.5 rounded-md">
                          나
                        </span>
                      ) : isTimeMatched ? (
                        <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-300">
                          시간대 일치
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedGym.waitingPool.some((u) => u.id === user.id) ? (
            <button
              onClick={() => onLeavePool(selectedGym.id)}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-extrabold text-xs rounded-2xl border border-slate-200 transition active:scale-95 flex items-center justify-center gap-1.5"
            >
              <UserMinus className="w-4 h-4 text-slate-500" />
              <span>대기 취소하기</span>
            </button>
          ) : (
            <button
              onClick={() => onJoinPool(selectedGym.id)}
              className="w-full py-3.5 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-black text-xs rounded-2xl shadow-md shadow-pink-500/25 transition active:scale-95 flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              <span>대기열 참여하기 ({user.timeSlot})</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
