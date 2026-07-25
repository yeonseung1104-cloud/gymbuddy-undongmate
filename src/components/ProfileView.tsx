import React, { useMemo, useState } from 'react';
import { UserProfile, WorkoutSchedule } from '../types';
import { TimeRangeSelector, formatRangeString } from './TimeRangeSelector';
import {
  User,
  ShieldCheck,
  Save,
  CheckCircle2,
  RotateCcw,
  Dumbbell,
  Clock,
  Share2,
  Link2,
  Send,
} from 'lucide-react';
import {
  buildScheduleCard,
  encodeScheduleCard,
  stripTimeParens,
} from '../lib/scheduleShare';
import { ScheduleShareTable } from './ScheduleShareTable';

interface ProfileViewProps {
  user: UserProfile;
  onUpdateProfile: (updated: UserProfile) => void;
  onResetOnboarding: () => void;
  onShareInvite?: () => void;
  onShareToChat?: (text: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  onUpdateProfile,
  onResetOnboarding,
  onShareInvite,
  onShareToChat,
}) => {
  const GRADE_OPTIONS = ['중1', '중2', '중3', '고1', '고2', '고3'] as const;
  const [name, setName] = useState(user.name);
  const [age, setAge] = useState<number>(
    user.age >= 13 && user.age <= 18 ? user.age : 15
  );
  const [grade, setGrade] = useState(
    GRADE_OPTIONS.includes(user.grade as (typeof GRADE_OPTIONS)[number])
      ? user.grade
      : ''
  );
  const [gender, setGender] = useState<'남성' | '여성'>(user.gender);
  
  // Parse existing timeSlot or default to 18~20
  const [startHour, setStartHour] = useState<number>(18);
  const [endHour, setEndHour] = useState<number>(20);

  const [workoutGoal, setWorkoutGoal] = useState(user.workoutGoal || '3대 운동 & 오운완 습관');
  const [isSaved, setIsSaved] = useState(false);
  const [sentScheduleId, setSentScheduleId] = useState<string | null>(null);

  const todayStr = new Date().toISOString().split('T')[0];
  const schedules: WorkoutSchedule[] = useMemo(() => {
    if (user.schedules && user.schedules.length > 0) return user.schedules;
    return [
      {
        id: 'profile_default',
        date: todayStr,
        timeSlots: [stripTimeParens(user.timeSlot || formatRangeString(18, 20))],
        gymName: user.selectedGymName || '등록 헬스장',
        memo: '스쿼트 & 데드리프트 파트너 모집',
        isShared: false,
      },
    ];
  }, [user.schedules, user.timeSlot, user.selectedGymName, todayStr]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ageNum = Number(age);
    if (ageNum < 13 || ageNum > 18 || !grade) return;
    const formattedTime = formatRangeString(startHour, endHour);
    onUpdateProfile({
      ...user,
      name,
      age: ageNum,
      grade,
      gender,
      timeSlot: formattedTime,
      workoutGoal
    });
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
    }, 2500);
  };

  const handleSendSchedule = (sched: WorkoutSchedule) => {
    if (!onShareToChat) return;
    onShareToChat(encodeScheduleCard(buildScheduleCard(user, sched)));
    setSentScheduleId(sched.id);
    setTimeout(() => setSentScheduleId(null), 2500);
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-[#FFF8F8] p-4 space-y-4">
      {/* Minimal Header */}
      <div className="flex items-center justify-between pb-2 border-b border-[#FFD2D7]">
        <div>
          <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
            <User className="w-5 h-5 text-[#FF6C7C]" />
            <span>마이페이지 (학생 프로필)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            운동메이트 대기열 및 단톡방 프로필
          </p>
        </div>
      </div>

      {/* Invite friends — public site link */}
      <div className="bg-white rounded-3xl p-4 border border-[#FFD2D7] shadow-2xs space-y-2.5">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-[#FF6C7C]" />
          <h3 className="text-sm font-black text-slate-800">친구 초대 (공개 사이트)</h3>
        </div>
        <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
          이 주소를 공유하면 누구나 같은 대기열·단톡방에 들어올 수 있어요.
        </p>
        <p className="text-[10px] font-mono bg-[#FFF5F6] border border-[#FFD2D7] rounded-xl px-3 py-2 text-slate-600 break-all">
          {typeof window !== 'undefined' ? window.location.origin : ''}
        </p>
        <button
          type="button"
          onClick={onShareInvite}
          className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-2xl shadow-2xs active:scale-95 transition flex items-center justify-center gap-1.5"
        >
          <Share2 className="w-4 h-4" />
          <span>초대 링크 복사 / 공유</span>
        </button>
      </div>

      {/* Verification Status Card */}
      <div className="bg-white rounded-3xl p-5 border border-[#FFD2D7] shadow-2xs space-y-4">
        {/* Profile Avatar Header */}
        <div className="flex items-center gap-3.5 pb-3 border-b border-[#FFD2D7]">
          <div className="w-13 h-13 rounded-2xl bg-[#FF6C7C] text-white font-black text-xl flex items-center justify-center shadow-2xs ring-4 ring-[#FFEFEF]">
            {name[0] || '나'}
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-base font-black text-slate-800">{name}</h3>
              <span className="text-xs font-extrabold text-[#E84858] bg-[#FFEFEF] px-2 py-0.5 rounded-full border border-[#FFD2D7]">
                {age}세 ({grade}) • {gender}
              </span>
            </div>
            {user.isVerified ? (
              <p className="text-xs text-emerald-600 font-extrabold flex items-center gap-1 mt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> 이용권 인증 완료 친구
              </p>
            ) : (
              <p className="text-xs text-amber-600 font-bold flex items-center gap-1 mt-1">
                미인증 상태
              </p>
            )}
          </div>
        </div>

        {/* Selected Gym & Time Badge */}
        <div className="bg-[#FFF5F6] p-3 rounded-2xl border border-[#FFD2D7] space-y-1 text-xs">
          <div className="flex items-center justify-between font-extrabold text-slate-800">
            <span className="flex items-center gap-1.5 text-[#E84858]">
              <Dumbbell className="w-4 h-4" /> 등록 헬스장:
            </span>
            <span>{user.selectedGymName || '등록 헬스장'}</span>
          </div>

          <div className="flex items-center justify-between font-extrabold text-slate-800 pt-1 border-t border-[#FFD2D7]">
            <span className="flex items-center gap-1.5 text-[#E84858]">
              <Clock className="w-4 h-4" /> 내 운동 타임:
            </span>
            <span>{stripTimeParens(user.timeSlot || '오후 6시 ~ 오후 8시')}</span>
          </div>
        </div>

        {/* Editable Student Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs font-medium pt-1">
          {/* Name & Grade */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-extrabold text-slate-700 block mb-1">
                이름/닉네임
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2.5 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl font-bold text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
              />
            </div>

            <div>
              <label className="font-extrabold text-slate-700 block mb-1">
                학년
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                required
                className="w-full px-3 py-2.5 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl font-bold text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
              >
                <option value="" disabled>
                  선택
                </option>
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Age & Gender */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-extrabold text-slate-700 block mb-1">
                나이
              </label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                min={13}
                max={18}
                required
                className="w-full px-3 py-2.5 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl font-bold text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
              />
              <span className="text-[10px] text-[#E84858] font-bold mt-0.5 block">만 13~18세</span>
            </div>

            <div>
              <label className="font-extrabold text-slate-700 block mb-1">
                성별
              </label>
              <div className="grid grid-cols-2 gap-1">
                {['남성', '여성'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g as any)}
                    className={`py-2 rounded-xl font-extrabold text-xs border ${
                      gender === g
                        ? 'bg-[#FF6C7C] text-white border-[#E84858]'
                        : 'bg-[#FFF5F6] text-slate-600 border-[#FFD2D7]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 24h Time Selector */}
          <TimeRangeSelector
            startHour={startHour}
            endHour={endHour}
            onChange={(s, e) => {
              setStartHour(s);
              setEndHour(e);
            }}
          />

          {/* Save Button */}
          <button
            type="submit"
            className="w-full py-3.5 bg-[#FF6C7C] hover:bg-[#FF5C6C] text-white font-black text-xs rounded-2xl shadow-2xs active:scale-95 transition flex items-center justify-center gap-1.5 mt-2"
          >
            <Save className="w-4 h-4" />
            <span>내 프로필 수정 저장</span>
          </button>

          {/* Reset Onboarding Button */}
          <button
            type="button"
            onClick={onResetOnboarding}
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-extrabold text-xs rounded-2xl border border-slate-200 transition flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>온보딩 / 헬스장 재선택 및 이용권 재인증</span>
          </button>

          {isSaved && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-2.5 rounded-2xl text-xs font-bold text-center flex items-center justify-center gap-1 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>프로필 정보가 변경되었습니다!</span>
            </div>
          )}
        </form>
      </div>

      {/* 운동 가능 시간 → 단톡 표 공유 */}
      <div className="bg-white rounded-3xl p-4 border border-[#FFD2D7] shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <Send className="w-4 h-4 text-[#FF6C7C]" />
          <h3 className="text-sm font-black text-slate-800">운동 가능 시간 단톡 공유</h3>
        </div>
        <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
          아래 표를 단톡방에 보내면 메이트·날짜·시간이 한눈에 보입니다.
        </p>

        <div className="space-y-3">
          {schedules.map((sched) => {
            const card = buildScheduleCard(user, sched);
            return (
              <div key={sched.id} className="space-y-2">
                <ScheduleShareTable card={card} />
                <button
                  type="button"
                  onClick={() => handleSendSchedule(sched)}
                  disabled={!onShareToChat}
                  className="w-full py-3 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 disabled:opacity-40 text-white font-black text-xs rounded-2xl shadow-2xs active:scale-95 transition flex items-center justify-center gap-1.5"
                >
                  {sentScheduleId === sched.id ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>단톡방 전송 완료!</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>단톡방에 표로 보내기</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
