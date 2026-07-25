import React from 'react';
import { Clock, Plus, Minus } from 'lucide-react';

interface TimeRangeSelectorProps {
  startHour: number; // 0 to 23
  endHour: number;   // 1 to 24
  onChange: (start: number, end: number) => void;
  disabled?: boolean;
}

export const formatHourLabel = (hour: number): string => {
  if (hour === 0) return '00:00 (자정)';
  if (hour === 12) return '12:00 (정오)';
  if (hour === 24) return '24:00 (자정)';
  const period = hour < 12 ? '오전' : '오후';
  const displayHour = hour > 12 ? hour - 12 : hour;
  const padHour = hour.toString().padStart(2, '0');
  return `${padHour}:00 (${period} ${displayHour}시)`;
};

export const formatRangeString = (start: number, end: number): string => {
  const padS = start.toString().padStart(2, '0');
  const padE = end.toString().padStart(2, '0');
  
  const startPeriod = start < 12 ? '오전' : '오후';
  const startDisplay = start === 0 ? '12시' : start > 12 ? `${start - 12}시` : `${start}시`;

  const endPeriod = end < 12 ? '오전' : (end === 24 ? '야간' : '오후');
  const endDisplay = end === 24 ? '24시' : (end > 12 ? `${end - 12}시` : `${end}시`);

  return `${startPeriod} ${startDisplay} (${padS}:00) ~ ${endPeriod} ${endDisplay} (${padE}:00)`;
};

export const TimeRangeSelector: React.FC<TimeRangeSelectorProps> = ({
  startHour,
  endHour,
  onChange,
  disabled = false
}) => {
  const duration = Math.max(1, endHour - startHour);

  // Stepper for Start Hour (1-hour steps)
  const handleStartDecrement = () => {
    if (disabled) return;
    const newStart = Math.max(0, startHour - 1);
    onChange(newStart, Math.min(24, newStart + duration));
  };

  const handleStartIncrement = () => {
    if (disabled) return;
    const newStart = Math.min(23, startHour + 1);
    onChange(newStart, Math.min(24, newStart + duration));
  };

  const handleStartDirectInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = parseInt(e.target.value, 10);
    if (isNaN(val)) val = 0;
    val = Math.max(0, Math.min(23, val));
    onChange(val, Math.min(24, val + duration));
  };

  // Duration handlers
  const handleDurationChange = (dur: number) => {
    if (disabled) return;
    onChange(startHour, Math.min(24, startHour + dur));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
        <Clock className="w-3.5 h-3.5 text-[#FF6C7C]" />
        <span>운동 시작 시간 설정 (1시간 단위 direct 입력)</span>
      </div>

      {/* Direct Start Hour Stepper/Input */}
      <div className="bg-[#FFF5F6] border border-[#FFD2D7] p-3 rounded-2xl space-y-2">
        <label className="text-[11px] font-bold text-slate-600 block">
          시작 시간 (0시~23시 중 1시간 단위 입력)
        </label>
        
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={disabled || startHour <= 0}
            onClick={handleStartDecrement}
            className="w-10 h-10 rounded-xl bg-white border border-[#FFD2D7] text-[#FF6C7C] font-black flex items-center justify-center hover:bg-[#FFEFEF] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="flex-1 flex items-center justify-center gap-2 bg-white px-3 py-2 rounded-xl border border-[#FFD2D7]">
            <input
              type="number"
              min={0}
              max={23}
              value={startHour}
              disabled={disabled}
              onChange={handleStartDirectInput}
              className="w-12 text-center text-base font-black text-slate-800 bg-transparent focus:outline-none"
            />
            <span className="text-xs font-extrabold text-[#E84858]">
              시 ({formatHourLabel(startHour).split('(')[1] || ''}
            </span>
          </div>

          <button
            type="button"
            disabled={disabled || startHour >= 23}
            onClick={handleStartIncrement}
            className="w-10 h-10 rounded-xl bg-white border border-[#FFD2D7] text-[#FF6C7C] font-black flex items-center justify-center hover:bg-[#FFEFEF] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Duration Preset Buttons */}
        <div className="pt-1">
          <label className="text-[10px] font-extrabold text-slate-500 block mb-1">
            운동 진행 시간
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((d) => (
              <button
                key={`dur-${d}`}
                type="button"
                disabled={disabled}
                onClick={() => handleDurationChange(d)}
                className={`py-1.5 rounded-xl text-xs font-black transition border ${
                  duration === d
                    ? 'bg-[#FF6C7C] text-white border-[#E84858] shadow-2xs'
                    : 'bg-white text-slate-600 border-[#FFD2D7] hover:bg-[#FFEFEF]'
                }`}
              >
                {d}시간
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Time Badge */}
      <div className="bg-[#FFEFEF] border border-[#FFD2D7] p-2.5 rounded-xl text-center">
        <span className="text-xs font-black text-[#E84858]">
          ⏰ {formatRangeString(startHour, endHour)}
        </span>
      </div>
    </div>
  );
};
