import React from 'react';
import type { ScheduleCardPayload } from '../lib/scheduleShare';
import { Dumbbell } from 'lucide-react';

export const ScheduleShareTable: React.FC<{
  card: ScheduleCardPayload;
  variant?: 'light' | 'dark';
}> = ({ card, variant = 'light' }) => {
  const isDark = variant === 'dark';
  const rows: [string, string][] = [
    ['메이트', `${card.mate} (${card.ageGrade})`],
    ['날짜', card.date],
    ['가능 시간', card.time],
    ['헬스장', card.gym],
    ['메모', card.memo],
  ];

  return (
    <div
      className={`rounded-2xl overflow-hidden border text-[11px] ${
        isDark ? 'border-white/25 bg-white/10' : 'border-[#FFD2D7] bg-white'
      }`}
    >
      <div
        className={`px-3 py-2 font-black flex items-center gap-1.5 ${
          isDark ? 'bg-white/15 text-white' : 'bg-[#FFEFEF] text-[#E84858]'
        }`}
      >
        <Dumbbell className="w-3.5 h-3.5 shrink-0" />
        <span>{card.title} 🏋️</span>
      </div>
      <table className="w-full border-collapse">
        <tbody>
          {rows.map(([label, value]) => (
            <tr
              key={label}
              className={isDark ? 'border-t border-white/15' : 'border-t border-[#FFEFEF]'}
            >
              <th
                className={`text-left px-3 py-1.5 font-extrabold w-[30%] align-top ${
                  isDark ? 'text-pink-100' : 'text-slate-500 bg-[#FFF8F8]'
                }`}
              >
                {label}
              </th>
              <td
                className={`px-3 py-1.5 font-bold leading-snug ${
                  isDark ? 'text-white' : 'text-slate-800'
                }`}
              >
                {value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
