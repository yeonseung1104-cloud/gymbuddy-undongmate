import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { UserProfile, Gym } from '../types';
import { REGION_COORDINATES, REGION_OPTIONS } from '../data/mockData';
import { TimeRangeSelector, formatRangeString } from './TimeRangeSelector';
import { 
  Dumbbell, MapPin, ShieldCheck, Upload, CheckCircle2, 
  Sparkles, ArrowRight, ArrowLeft, Lock, FileText, Users
} from 'lucide-react';

interface OnboardingFlowProps {
  gyms: Gym[];
  initialProfile: UserProfile;
  onCompleteOnboarding: (finalProfile: UserProfile) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  gyms,
  initialProfile,
  onCompleteOnboarding
}) => {
  // Step 1: Profile, Step 2: Gym Selection, Step 3: Receipt Verification
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State — 나이/학년/성별/지역은 기본 선택 없음
  const [name, setName] = useState(initialProfile.name || '');
  const [age, setAge] = useState<string>(
    initialProfile.age && initialProfile.age > 0 ? String(initialProfile.age) : ''
  );
  const [grade, setGrade] = useState<string>(initialProfile.grade || '');
  const [gender, setGender] = useState<'남성' | '여성' | ''>('');
  const [region, setRegion] = useState(initialProfile.region || '');

  // Step 2 State — OSM 실제 헬스장
  const [selectedGym, setSelectedGym] = useState<Gym | null>(null);
  const [osmGyms, setOsmGyms] = useState<Gym[]>([]);
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmError, setOsmError] = useState<string | null>(null);

  // Leaflet Map Refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const mapReadyRef = useRef(false);

  // Step 3 State: 1-hour unit 24-hour Start and End Hour selection
  const [startHour, setStartHour] = useState<number>(18);
  const [endHour, setEndHour] = useState<number>(20);
  const [workoutGoal, setWorkoutGoal] = useState(initialProfile.workoutGoal || '3대 운동 & 오운완 습관');
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [isVerified, setIsVerified] = useState(false);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [step1Error, setStep1Error] = useState<string | null>(null);

  const regionCenter = REGION_COORDINATES[region] || { lat: 36.3721, lng: 127.3604 };

  /** 중심에서 너무 먼 점(세종에 찍힌 대전 검색 결과 등) 제외 — fitBounds 깨짐 방지 */
  const displayGyms = useMemo(() => {
    return osmGyms.filter((g) => {
      const dLat = g.lat - regionCenter.lat;
      const dLng = g.lng - regionCenter.lng;
      return Math.sqrt(dLat * dLat + dLng * dLng) < 0.18;
    });
  }, [osmGyms, regionCenter.lat, regionCenter.lng]);

  // 선택 지역의 실제 OSM 헬스장 로드
  useEffect(() => {
    if (step !== 2 || !region) return;
    let cancelled = false;
    setOsmLoading(true);
    setOsmError(null);
    setSelectedGym(null);

    fetch(`/api/gyms/osm?region=${encodeURIComponent(region)}`)
      .then(async (res) => {
        const data = (await res.json()) as { gyms?: Gym[]; error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setOsmError(data.error || '헬스장을 불러오지 못했습니다.');
          setOsmGyms([]);
          return;
        }
        setOsmGyms(data.gyms || []);
        if ((data.gyms || []).length === 0) {
          setOsmError('이 지역 OSM에 등록된 헬스장이 아직 적습니다. 다른 지역을 시도해 보세요.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOsmError('네트워크 오류로 실제 헬스장을 못 불러왔습니다.');
          setOsmGyms([]);
        }
      })
      .finally(() => {
        if (!cancelled) setOsmLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [step, region]);

  // Step2 지도: 나갈 때 파괴 → 대전 등 재진입 시 회색 화면 방지
  useEffect(() => {
    if (step !== 2) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersRef.current = {};
        mapReadyRef.current = false;
      }
      return;
    }

    const el = mapContainerRef.current;
    if (!el) return;

    const coords = REGION_COORDINATES[region] || { lat: 36.3721, lng: 127.3604 };

    if (!mapInstanceRef.current) {
      const map = L.map(el, {
        center: [coords.lat, coords.lng],
        zoom: 13,
        zoomControl: false,
        preferCanvas: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      L.control.zoom({ position: 'topright' }).addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    const sync = () => {
      map.invalidateSize({ animate: false });
      // fitBounds 대신 지역 중심 고정 — 멀리 있는 점 때문에 타일이 깨지는 것 방지
      map.setView([coords.lat, coords.lng], 13, { animate: false });
      mapReadyRef.current = true;
    };

    sync();
    const timers = [50, 150, 300, 600, 1000].map((ms) => setTimeout(sync, ms));

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => sync())
        : null;
    ro?.observe(el);

    return () => {
      timers.forEach(clearTimeout);
      ro?.disconnect();
    };
  }, [step, region]);

  // 마커 + 근처만 살짝 맞춤
  useEffect(() => {
    if (step !== 2 || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const coords = REGION_COORDINATES[region] || { lat: 36.3721, lng: 127.3604 };

    Object.values(markersRef.current).forEach((m) => (m as L.Marker).remove());
    markersRef.current = {};

    const list = displayGyms.map((g) => {
      const live = gyms.find((x) => x.id === g.id);
      return live
        ? { ...g, waitingPool: live.waitingPool, targetCount: live.targetCount }
        : g;
    });

    if (list.length === 0) {
      setSelectedGym(null);
    } else if (selectedGym && !list.some((g) => g.id === selectedGym.id)) {
      setSelectedGym(list[0]);
    } else if (!selectedGym && list[0]) {
      setSelectedGym(list[0]);
    }

    list.forEach((gym) => {
      const isSelected = selectedGym?.id === gym.id;

      const bgClass = isSelected
        ? 'bg-[#FF6C7C] text-white border-[#E84858] shadow-md'
        : 'bg-white text-slate-800 border-[#FFD2D7] shadow-2xs';

      const short =
        gym.name.length > 14 ? `${gym.name.slice(0, 13)}…` : gym.name;

      const gymIcon = L.divIcon({
        className: 'custom-onboarding-marker',
        html: `
          <div style="transform: translate(-50%, -100%); display: inline-flex; flex-direction: column; align-items: center; cursor: pointer;">
            <div class="px-2.5 py-1 rounded-2xl border flex items-center gap-1 font-extrabold text-xs whitespace-nowrap ${bgClass}">
              <span>${short}</span>
              <span class="text-[10px] px-1.5 py-0.2 rounded-full font-black ${isSelected ? 'bg-white text-[#FF6C7C]' : 'bg-[#FFEFEF] text-[#E84858]'}">${gym.waitingPool.length}명</span>
            </div>
            <div class="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[7px] -mt-0.5 ${isSelected ? 'border-t-[#FF6C7C]' : 'border-t-white'}"></div>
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

    map.invalidateSize({ animate: false });
    map.setView([coords.lat, coords.lng], 13, { animate: false });

    if (list.length >= 2) {
      try {
        const bounds = L.latLngBounds(
          list.map((g) => [g.lat, g.lng] as [number, number])
        );
        if (bounds.isValid()) {
          const ne = bounds.getNorthEast();
          const sw = bounds.getSouthWest();
          const span = Math.max(Math.abs(ne.lat - sw.lat), Math.abs(ne.lng - sw.lng));
          // 너무 넓으면(세종 섞임 등) fitBounds 하지 않음
          if (span < 0.22) {
            map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
          }
        }
      } catch {
        map.setView([coords.lat, coords.lng], 13, { animate: false });
      }
    }
  }, [step, displayGyms, selectedGym, region, gyms]);

  const nearbyCount = displayGyms.length;
  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    const ageNum = Number(age);
    if (!name.trim()) {
      setStep1Error('이름을 입력해 주세요.');
      return;
    }
    if (!age || ageNum < 13 || ageNum > 18) {
      setStep1Error('나이는 만 13~18세만 가능합니다.');
      return;
    }
    if (!grade) {
      setStep1Error('학년을 선택해 주세요.');
      return;
    }
    if (!gender) {
      setStep1Error('성별을 선택해 주세요.');
      return;
    }
    if (!region) {
      setStep1Error('활동 지역을 선택해 주세요.');
      return;
    }
    setStep1Error(null);
    setStep(2);
  };

  // Handle Step 2 Select
  const handleStep2Next = () => {
    if (!selectedGym) return;
    setStep(3);
  };

  // Simulate AI Receipt Scan
  const handleSimulateUpload = (fileName?: string) => {
    setIsScanning(true);
    setScanProgress(15);
    setReceiptFileName(fileName || 'gym_membership_receipt_2026.jpg');

    const interval = setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsScanning(false);
          setIsVerified(true);
          return 100;
        }
        return prev + 25;
      });
    }, 350);
  };

  // Final Start Matchmaking
  const handleFinishOnboarding = () => {
    if (!isVerified || !selectedGym) return;

    const formattedTime = formatRangeString(startHour, endHour);

    const ageNum = Number(age);
    if (ageNum < 13 || ageNum > 18) return;

    const finalProfile: UserProfile = {
      ...initialProfile,
      name,
      age: ageNum,
      grade,
      gender: gender as '남성' | '여성',
      region,
      selectedGymId: selectedGym.id,
      selectedGymName: selectedGym.name,
      timeSlot: formattedTime,
      workoutGoal,
      isVerified: true,
      verifiedReceiptUrl: receiptFileName
    };

    onCompleteOnboarding(finalProfile);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#FFF8F8] overflow-y-auto">
      {/* Onboarding Header Banner */}
      <div className="bg-white border-b border-[#FFD2D7] p-4 pt-11 sticky top-0 z-20 shadow-2xs">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 min-w-0 max-w-[42%]">
            <div className="w-8 h-8 shrink-0 rounded-2xl bg-[#FF6C7C] text-white flex items-center justify-center font-black shadow-2xs">
              <Dumbbell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-black text-slate-800 truncate">GymGu 짐구</h2>
              <p className="text-[10px] text-[#E84858] font-bold truncate">학생 전용 헬스장 파트너 매칭</p>
            </div>
          </div>

          <span className="shrink-0 text-[11px] font-black bg-[#FFEFEF] text-[#E84858] px-2.5 py-1 rounded-full border border-[#FFD2D7]">
            Step {step} / 3
          </span>
        </div>

        {/* Multi-step Progress Bar */}
        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex">
          <div
            className="bg-[#FF6C7C] h-full transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          ></div>
        </div>

        {/* Step Titles */}
        <div className="flex justify-between text-[10px] font-extrabold text-slate-400 mt-1.5 px-1">
          <span className={step === 1 ? 'text-[#FF6C7C] font-black' : ''}>1. 프로필 입력</span>
          <span className={step === 2 ? 'text-[#FF6C7C] font-black' : ''}>2. 헬스장 선택</span>
          <span className={step === 3 ? 'text-[#FF6C7C] font-black' : ''}>3. 시간 설정 & 인증</span>
        </div>
      </div>

      {/* STEP 1: USER PROFILE INPUT */}
      {step === 1 && (
        <div className="p-5 space-y-4 animate-in fade-in duration-300">
          <div className="bg-white p-4 rounded-3xl border border-[#FFD2D7] shadow-2xs space-y-1">
            <h3 className="text-sm font-black text-slate-800">
              학생 기본 정보 입력
            </h3>
            <p className="text-xs text-slate-500">
              운동메이트 대기열에 안전하게 표시될 기본 정보를 입력해주세요.
            </p>
          </div>

          <form onSubmit={handleStep1Next} className="space-y-4">
            {step1Error && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold p-3 rounded-2xl">
                {step1Error}
              </div>
            )}
            {/* Nickname / Name */}
            <div className="bg-white p-4 rounded-3xl border border-[#FFD2D7] shadow-2xs space-y-3">
              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">
                  이름 / 닉네임 <span className="text-[#FF6C7C]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 곽대현"
                  required
                  className="w-full px-4 py-3 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
                />
              </div>

              {/* Age & Grade */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-extrabold text-slate-700 block mb-1">
                    나이 (세) <span className="text-[#FF6C7C]">*</span>
                  </label>
                  <input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="선택"
                    min={13}
                    max={18}
                    required
                    className="w-full px-4 py-3 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
                  />
                  <span className="text-[10px] text-[#E84858] font-bold mt-0.5 block">만 13~18세</span>
                </div>

                <div>
                  <label className="text-xs font-extrabold text-slate-700 block mb-1">
                    학년 <span className="text-[#FF6C7C]">*</span>
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    required
                    className="w-full px-3 py-3 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
                  >
                    <option value="" disabled>
                      선택
                    </option>
                    <option value="중1">중1</option>
                    <option value="중2">중2</option>
                    <option value="중3">중3</option>
                    <option value="고1">고1</option>
                    <option value="고2">고2</option>
                    <option value="고3">고3</option>
                  </select>
                </div>
              </div>

              {/* Gender */}
              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">
                  성별 <span className="text-[#FF6C7C]">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: '남성' as const, label: '♂ 남성' },
                    { id: '여성' as const, label: '♀ 여성' }
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGender(g.id)}
                      className={`py-3 rounded-2xl font-black text-xs transition border ${
                        gender === g.id
                          ? 'bg-[#FF6C7C] text-white border-[#E84858] shadow-2xs'
                          : 'bg-[#FFF5F6] text-slate-600 border-[#FFD2D7] hover:bg-[#FFEFEF]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Region — 도 단위 */}
              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">
                  주요 활동 지역 <span className="text-[#FF6C7C]">*</span>
                </label>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  required
                  className="w-full px-4 py-3 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
                >
                  <option value="" disabled>
                    도/시 선택
                  </option>
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 bg-[#FF6C7C] hover:bg-[#FF5C6C] text-white font-black text-xs rounded-2xl shadow-sm active:scale-95 transition flex items-center justify-center gap-1.5"
            >
              <span>다음</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* STEP 2: INTERACTIVE REAL MAP GYM SELECTION */}
      {step === 2 && (
        <div className="p-4 space-y-3 flex-1 flex flex-col animate-in fade-in duration-300">
          <div className="bg-white p-3.5 rounded-3xl border border-[#FFD2D7] shadow-2xs flex items-center justify-between">
            <div>
              <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#FF6C7C]" />
                <span>내가 다니는 헬스장 선택</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                지도의 핀을 눌러 등록 헬스장을 선택하세요.
              </p>
            </div>
            <button
              onClick={() => setStep(1)}
              className="p-1.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 이전
            </button>
          </div>

          {/* Leaflet — 모바일에서도 높이 확보 */}
          <div className="relative w-full min-h-[45dvh] h-[45dvh] sm:flex-1 sm:min-h-[280px] sm:h-auto bg-slate-100 rounded-3xl border border-[#FFD2D7] overflow-hidden shadow-2xs">
            <div
              ref={mapContainerRef}
              className="absolute inset-0 z-0"
              style={{ width: '100%', height: '100%' }}
            />
            <div className="absolute top-2 left-2 z-10 bg-white/90 backdrop-blur-xs px-2.5 py-1 rounded-xl border border-[#FFD2D7] text-[10px] font-extrabold text-[#E84858]">
              {region || '지역'} · 실제 OpenStreetMap
            </div>
            {osmLoading && (
              <div className="absolute inset-0 z-20 bg-white/70 flex items-center justify-center text-xs font-black text-[#E84858] px-4 text-center">
                헬스장 불러오는 중… (첫 지역만 조금 걸려요)
              </div>
            )}
          </div>

          {(osmError || nearbyCount === 0) && !osmLoading && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold p-3 rounded-2xl text-center">
              {osmError || '이 지역에 표시할 헬스장이 없습니다.'}
            </div>
          )}

          {/* Selected Gym Card */}
          {selectedGym && (
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-extrabold text-sm text-slate-800">
                    {selectedGym.name}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedGym.location} ({selectedGym.distance})</p>
                </div>

                <span className="text-xs font-black bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full border border-slate-200">
                  선택됨
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-slate-600 bg-slate-50 p-2 rounded-2xl border border-slate-100">
                <Users className="w-4 h-4 text-[#FF6C7C]" />
                <span>현재 친구 {selectedGym.waitingPool.length}명 대기 중</span>
              </div>

              <button
                onClick={handleStep2Next}
                className="w-full py-3.5 bg-[#FF6C7C] hover:bg-[#FF5C6C] text-white font-black text-xs rounded-2xl shadow-sm transition active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>이 헬스장 선택 & 이용권 인증하기</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: GYM TICKET & 24H TIME SELECTION */}
      {step === 3 && (
        <div className="p-4 space-y-4 animate-in fade-in duration-300">
          <div className="bg-white p-4 rounded-3xl border border-[#FFD2D7] shadow-2xs flex items-center justify-between">
            <div>
              <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#FF6C7C]" />
                <span>24시간 운동시간 & 이용권 인증</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                실제 회원 인증을 통해 신뢰할 수 있게 매칭됩니다.
              </p>
            </div>

            <button
              onClick={() => setStep(2)}
              className="p-1.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 이전
            </button>
          </div>

          {/* Time Selector (1-hour units, 24 Hours) & Workout Goal */}
          <div className="bg-white p-4 rounded-3xl border border-[#FFD2D7] shadow-2xs space-y-4">
            <TimeRangeSelector
              startHour={startHour}
              endHour={endHour}
              onChange={(s, e) => {
                setStartHour(s);
                setEndHour(e);
              }}
            />

            <div>
              <label className="text-xs font-extrabold text-slate-700 block mb-1">
                주요 운동 목표
              </label>
              <select
                value={workoutGoal}
                onChange={(e) => setWorkoutGoal(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
              >
                <option value="3대 운동 & 오운완 습관">3대 운동 & 오운완 습관 만들기</option>
                <option value="유산소/체중감량">천국계단 & 유산소 체중감량</option>
                <option value="헬린이 기초 자세 배우기">헬린이 기초 기구 자세 배우기</option>
                <option value="바디프로필/득근">바디프로필 준비 & 고강도 득근</option>
              </select>
            </div>
          </div>

          {/* RECEIPT / MEMBERSHIP VERIFICATION BOX */}
          <div className="bg-white p-4 rounded-3xl border border-[#FFD2D7] shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#FF6C7C]" />
                <h4 className="text-xs font-black text-slate-800">
                  헬스장 이용권 / 영수증 인증
                </h4>
              </div>

              {isVerified && (
                <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> 인증 완료
                </span>
              )}
            </div>

            {/* Interactive Upload Area */}
            {!isVerified && !isScanning && (
              <div className="border-2 border-dashed border-[#FFD2D7] rounded-2xl p-4 text-center bg-[#FFF5F6] space-y-2">
                <Upload className="w-6 h-6 text-[#FF808B] mx-auto" />
                <div>
                  <p className="text-xs font-extrabold text-slate-700">
                    영수증 또는 이용권 사진 등록
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    ({selectedGym?.name} 결제 내역)
                  </p>
                </div>

                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleSimulateUpload('sparta_gym_receipt_2026.jpg')}
                    className="w-full py-2.5 bg-[#FF6C7C] hover:bg-[#FF5C6C] text-white font-extrabold text-xs rounded-xl shadow-2xs transition active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>영수증 / 회원권 사진 업로드</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSimulateUpload('sample_membership_card.png')}
                    className="w-full py-2 bg-white hover:bg-slate-50 text-slate-600 font-bold text-[11px] rounded-xl border border-slate-200 transition"
                  >
                    ⚡ 샘플 영수증으로 원클릭 인증
                  </button>
                </div>
              </div>
            )}

            {/* AI OCR SCANNING ANIMATION */}
            {isScanning && (
              <div className="bg-[#FFEFEF] border border-[#FFD2D7] p-4 rounded-2xl text-center space-y-2">
                <div className="w-8 h-8 rounded-full bg-[#FF6C7C] text-white flex items-center justify-center mx-auto shadow-sm">
                  <Sparkles className="w-4 h-4 animate-spin" />
                </div>
                <div>
                  <p className="text-xs font-black text-[#E84858]">
                    AI OCR 영수증 자동 스캔 중... ({scanProgress}%)
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    헬스장 이름[{selectedGym?.name}] 확인 중
                  </p>
                </div>

                <div className="w-full bg-[#FFD2D7] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#FF6C7C] h-full transition-all duration-300"
                    style={{ width: `${scanProgress}%` }}
                  ></div>
                </div>
              </div>
            )}

            {/* VERIFICATION SUCCESS CARD */}
            {isVerified && (
              <div className="bg-emerald-50 border border-emerald-300 p-3 rounded-2xl text-xs font-bold text-emerald-900 space-y-1">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="font-extrabold">{selectedGym?.name} 이용권 인증 완료</span>
                </div>
              </div>
            )}
          </div>

          {/* FINAL START MATCHMAKING BUTTON */}
          {isVerified ? (
            <button
              type="button"
              onClick={handleFinishOnboarding}
              className="w-full py-3.5 bg-[#FF6C7C] hover:bg-[#FF5C6C] text-white font-black text-sm rounded-2xl shadow-md active:scale-95 transition flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5 text-white" />
              <span>매칭 시작하기 (대기열 입장)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full py-3.5 bg-slate-200 text-slate-400 font-extrabold text-xs rounded-2xl cursor-not-allowed flex items-center justify-center gap-2 border border-slate-300"
            >
              <Lock className="w-4 h-4" />
              <span>영수증/이용권 인증 후 매칭 가능</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

