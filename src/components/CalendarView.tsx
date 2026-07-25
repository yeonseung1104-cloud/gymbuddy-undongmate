import React, { useState } from 'react';
import { UserProfile, WorkoutSchedule, Gym } from '../types';
import { TimeRangeSelector, formatRangeString } from './TimeRangeSelector';
import { Calendar as CalendarIcon, Clock, Plus, Share2, Copy, Check, Trash2, Send, Dumbbell, Sparkles, ChevronLeft, ChevronRight, Users, AlertCircle } from 'lucide-react';
import { moderateTextInput } from '../utils/moderation';
import { buildScheduleCard, encodeScheduleCard, stripTimeParens } from '../lib/scheduleShare';

interface CalendarViewProps {
  user: UserProfile;
  gyms: Gym[];
  schedules: WorkoutSchedule[];
  onUpdateSchedules: (schedules: WorkoutSchedule[]) => void;
  onShareToChat?: (text: string) => void;
}

interface CalendarViewProps {
  user: UserProfile;
  gyms: Gym[];
  activeGymId?: string;
  onUpdateSchedules: (schedules: WorkoutSchedule[]) => void;
  onShareToChat?: (text: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  user,
  gyms,
  activeGymId,
  onUpdateSchedules,
  onShareToChat
}) => {
  const activeGym = gyms.find((g) => g.id === activeGymId) || gyms.find((g) => g.id === user.selectedGymId) || gyms[0];
  const selectedGymName = activeGym.name;

  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  
  // 24H 1-Hour Time Selector State
  const [startHour, setStartHour] = useState<number>(18);
  const [endHour, setEndHour] = useState<number>(20);

  const [memo, setMemo] = useState<string>('하체&유산소 오운완 🏋️');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sentToChatId, setSentToChatId] = useState<string | null>(null);

  const schedules = user.schedules || [
    {
      id: 's1',
      date: todayStr,
      timeSlots: ['18:00 ~ 20:00'],
      gymName: user.selectedGymName || 'KAIST 스포츠컴플렉스',
      memo: '스쿼트 & 데드리프트 파트너 모집!',
      isShared: true
    },
    {
      id: 's2',
      date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      timeSlots: ['20:00 ~ 22:00'],
      gymName: user.selectedGymName || 'KAIST 스포츠컴플렉스',
      memo: '상체 가슴&삼두 루틴',
      isShared: false
    }
  ];

  // Simulated Gym Mates' Shared Schedules for community comparison
  const mateSchedules = [
    {
      id: 'm1',
      memberName: '김민수 (고2)',
      date: selectedDate,
      timeSlot: '18:00 ~ 20:00',
      gymName: user.selectedGymName || 'KAIST 스포츠컴플렉스',
      memo: '3대 500 도전 중! 벤치프레스 보조 구합니다 🔥'
    },
    {
      id: 'm2',
      memberName: '정지은 (중3)',
      date: selectedDate,
      timeSlot: '20:00 ~ 22:00',
      gymName: user.selectedGymName || 'KAIST 스포츠컴플렉스',
      memo: '헬린이 유산소 & 스트레칭 같이해요!'
    }
  ];

  // Helper for generating calendar days
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const isPastDate = selectedDate < todayStr;

  const daysArray = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    daysArray.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const formattedDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    daysArray.push(formattedDate);
  }

  // Add new schedule
  const handleAddSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPastDate) return;

    const finalTimeStr = formatRangeString(startHour, endHour);

    const newSchedule: WorkoutSchedule = {
      id: `sched_${Date.now()}`,
      date: selectedDate,
      timeSlots: [finalTimeStr],
      gymName: selectedGymName,
      memo: memo || '운동 가능 시간',
      isShared: true
    };

    const updated = [newSchedule, ...schedules];
    onUpdateSchedules(updated);
    setMemo('');
  };

  // Delete schedule
  const handleDeleteSchedule = (id: string) => {
    const updated = schedules.filter((s) => s.id !== id);
    onUpdateSchedules(updated);
  };

  // Share payload builder (단톡에서 표로 렌더)
  const getSharePayload = (sched: WorkoutSchedule) =>
    encodeScheduleCard(buildScheduleCard(user, sched));

  const getShareTextFallback = (sched: WorkoutSchedule) => {
    const card = buildScheduleCard(user, sched);
    return [
      `[${card.title} 🏋️]`,
      `메이트: ${card.mate} (${card.ageGrade})`,
      `날짜: ${card.date}`,
      `가능 시간: ${card.time}`,
      `헬스장: ${card.gym}`,
      `메모: ${card.memo}`,
    ].join('\n');
  };

  // Copy share text
  const handleCopyShare = (sched: WorkoutSchedule) => {
    navigator.clipboard.writeText(getShareTextFallback(sched));
    setCopiedId(sched.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Share directly into group chat
  const handleSendToChat = (sched: WorkoutSchedule) => {
    if (onShareToChat) {
      onShareToChat(getSharePayload(sched));
      setSentToChatId(sched.id);
      setTimeout(() => setSentToChatId(null), 2500);
    }
  };

  // Filter schedules for selected date
  const selectedDateSchedules = schedules.filter((s) => s.date === selectedDate);

  return (
    <div className="flex-1 flex flex-col bg-[#FFF9FA] overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <div className="bg-white p-4 rounded-3xl border border-pink-100 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-pink-500" />
            <span>운동 스케줄 캘린더</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            가능한 운동 시간을 등록하고 단톡방 및 파트너에게 공유하세요!
          </p>
        </div>
        <span className="text-xs font-black bg-pink-100 text-pink-700 px-3 py-1 rounded-full border border-pink-200">
          스케줄 공유 🔥
        </span>
      </div>

      {/* Calendar Month Navigation & Grid */}
      <div className="bg-white rounded-3xl border-2 border-pink-200 p-4 shadow-md space-y-3">
        <div className="flex items-center justify-between px-1">
          <button
            onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
            className="p-2 rounded-xl bg-slate-50 text-slate-600 hover:bg-pink-50 hover:text-pink-600 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <h3 className="font-extrabold text-sm text-slate-800 flex items-center gap-1.5">
            <span>{year}년 {month + 1}월</span>
            <span className="text-[10px] font-black bg-pink-50 text-pink-600 px-2 py-0.5 rounded-full border border-pink-200">
              오늘: {todayStr}
            </span>
          </h3>

          <button
            onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
            className="p-2 rounded-xl bg-slate-50 text-slate-600 hover:bg-pink-50 hover:text-pink-600 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Days of week header */}
        <div className="grid grid-cols-7 text-center text-[11px] font-extrabold text-slate-400 border-b border-pink-100 pb-2">
          <span className="text-rose-500">일</span>
          <span>월</span>
          <span>화</span>
          <span>수</span>
          <span>목</span>
          <span>금</span>
          <span className="text-blue-500">토</span>
        </div>

        {/* Dates Grid */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {daysArray.map((dateStr, idx) => {
            if (!dateStr) {
              return <div key={`empty_${idx}`} className="h-10"></div>;
            }

            const dayNum = parseInt(dateStr.split('-')[2], 10);
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === selectedDate;
            const hasSchedules = schedules.some((s) => s.date === dateStr);

            return (
              <button
                key={dateStr}
                onClick={() => setSelectedDate(dateStr)}
                className={`h-11 rounded-2xl flex flex-col items-center justify-center relative font-bold text-xs transition ${
                  isSelected
                    ? 'bg-[#FF6C7C] text-white shadow-2xs scale-105 z-10'
                    : isToday
                    ? 'bg-[#FFEFEF] text-[#E84858] border border-[#FFD2D7] font-black'
                    : 'bg-[#FFF5F6] text-slate-700 hover:bg-[#FFEFEF]'
                }`}
              >
                <span>{dayNum}</span>
                {hasSchedules && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                      isSelected ? 'bg-white' : 'bg-[#FF6C7C]'
                    }`}
                  ></span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Date Schedule Registration Form */}
      <div className="bg-white rounded-3xl border border-pink-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-pink-100">
          <h3 className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-pink-500" />
            <span>[{selectedDate}] 가능 시간 등록하기</span>
          </h3>
          <span className="text-[10px] text-pink-600 font-extrabold bg-pink-50 px-2 py-0.5 rounded-md">
            만 13~18세 파트너 매칭
          </span>
        </div>

        <form onSubmit={handleAddSchedule} className="space-y-3 text-xs">
          {/* Past Date Warning Banner */}
          {isPastDate && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-2xl text-xs font-bold flex items-center gap-2">
              <span className="text-sm">⚠️</span>
              <span>지나간 날짜({selectedDate})에는 새로운 운동 일정을 작성할 수 없습니다. 오늘({todayStr}) 이후 날짜를 선택해주세요!</span>
            </div>
          )}

          {/* Gym Location Badge (Fixed to joined group chat gym) */}
          <div>
            <label className="font-extrabold text-slate-700 block mb-1">운동 장소 (단톡방 연동)</label>
            <div className="w-full px-3.5 py-2.5 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl font-black text-slate-800 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-[#FF6C7C] shrink-0" />
                <span>{selectedGymName}</span>
              </div>
              <span className="text-[10px] bg-white px-2.5 py-0.5 rounded-full text-[#E84858] font-extrabold border border-[#FFD2D7] shrink-0 flex items-center gap-1">
                단톡방 고정 🔒
              </span>
            </div>
          </div>

          {/* 24-Hour 1-Hour Unit Time Selector */}
          <TimeRangeSelector
            startHour={startHour}
            endHour={endHour}
            disabled={isPastDate}
            onChange={(s, e) => {
              setStartHour(s);
              setEndHour(e);
            }}
          />

          {/* Memo & Workout Routine Goal */}
          <div>
            <label className="font-extrabold text-slate-700 block mb-1">운동 목표 및 한줄 메모</label>
            <input
              type="text"
              value={memo}
              disabled={isPastDate}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="예: 가슴&삼두 데이, 3대 운동 파트너 구함!"
              className="w-full px-3 py-2 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF808B] disabled:opacity-50 disabled:bg-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={isPastDate}
            className={`w-full py-3 font-black rounded-2xl transition flex items-center justify-center gap-1.5 ${
              isPastDate
                ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                : 'bg-[#FF6C7C] hover:bg-[#FF5C6C] text-white shadow-2xs active:scale-95'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{isPastDate ? '지난 날짜 - 등록 불가 🚫' : '이 날짜에 내 운동 가능 시간 등록'}</span>
          </button>
        </form>
      </div>

      {/* Registered Schedules for Selected Date */}
      <div className="space-y-2">
        <h3 className="font-extrabold text-xs text-slate-800 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-pink-500" />
            <span>[{selectedDate}] 내가 등록한 가능 시간 목록</span>
          </span>
          <span className="text-[10px] text-pink-600 font-black bg-pink-100 px-2 py-0.5 rounded-full">
            총 {selectedDateSchedules.length}개
          </span>
        </h3>

        {selectedDateSchedules.length === 0 ? (
          <div className="bg-white p-5 rounded-3xl border border-dashed border-pink-200 text-center text-xs text-slate-400 space-y-1">
            <p className="font-bold text-slate-600">등록된 시간 스케줄이 없습니다.</p>
            <p className="text-[11px]">위의 폼에서 가능한 시간을 등록하고 단톡방에 공유해보세요!</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedDateSchedules.map((sched) => (
              <div
                key={sched.id}
                className="bg-white rounded-3xl border-2 border-pink-200 p-4 shadow-sm space-y-2.5 animate-in fade-in"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="bg-pink-100 text-pink-700 font-extrabold text-[11px] px-2.5 py-0.5 rounded-full border border-pink-200">
                        📍 {sched.gymName}
                      </span>
                      <span className="text-xs font-black text-slate-800 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-pink-500" />
                        {sched.timeSlots.map(stripTimeParens).join(', ')}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 mt-1.5 font-bold bg-pink-50/60 p-2 rounded-xl border border-pink-100">
                      💬 "{sched.memo}"
                    </p>
                  </div>

                  <button
                    onClick={() => handleDeleteSchedule(sched.id)}
                    className="p-1.5 rounded-full text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Sharing Action Buttons */}
                <div className="pt-2 border-t border-pink-100 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleCopyShare(sched)}
                    className="py-2 px-3 bg-slate-50 hover:bg-pink-50 text-slate-700 hover:text-pink-600 font-extrabold text-[11px] rounded-xl border border-pink-200 transition flex items-center justify-center gap-1"
                  >
                    {copiedId === sched.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="text-emerald-600">클립보드 복사됨!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-pink-500" />
                        <span>클립보드 텍스트 복사</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleSendToChat(sched)}
                    className="py-2 px-3 bg-gradient-to-r from-pink-500 to-rose-500 text-white font-extrabold text-[11px] rounded-xl shadow-xs transition active:scale-95 flex items-center justify-center gap-1"
                  >
                    {sentToChatId === sched.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>단톡방 전송 완료!</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>단톡방에 직접 전송</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gym Mates' Shared Schedules Feed */}
      <div className="bg-white rounded-3xl border border-[#FFD2D7] p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between border-b border-[#FFD2D7] pb-2">
          <h3 className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#FF6C7C]" />
            <span>[{selectedDate}] 다른 메이트들의 가능 시간</span>
          </h3>
          <span className="text-[10px] text-[#E84858] font-extrabold bg-[#FFEFEF] px-2 py-0.5 rounded-md border border-[#FFD2D7]">
            실시간 연동 ⚡
          </span>
        </div>

        <div className="space-y-2">
          {mateSchedules.map((mate) => (
            <div
              key={mate.id}
              className="p-3 bg-[#FFF5F6] rounded-2xl border border-[#FFD2D7] flex items-center justify-between text-xs"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-slate-800">{mate.memberName}</span>
                  <span className="text-[10px] font-bold text-[#E84858] bg-[#FFEFEF] px-2 py-0.5 rounded-full border border-[#FFD2D7]">
                    ⏰ {mate.timeSlot}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 font-medium">{mate.memo}</p>
              </div>

              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200 shrink-0">
                시간 맞춤
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
