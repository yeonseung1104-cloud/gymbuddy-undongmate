import React from 'react';
import { Dumbbell, MapPin, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types';

interface HeaderProps {
  user: UserProfile;
  activeTab: 'map' | 'calendar' | 'chat' | 'profile';
  onOpenTab: (tab: 'map' | 'calendar' | 'chat' | 'profile') => void;
  activeChatCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  onOpenTab
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md px-4 pt-11 pb-2.5 border-b border-[#FFD2D7] flex items-center justify-between">
      <div
        className="flex items-center gap-2 cursor-pointer min-w-0 max-w-[48%]"
        onClick={() => onOpenTab('map')}
      >
        <div className="w-8 h-8 rounded-2xl bg-[#FF6C7C] flex items-center justify-center text-white shadow-2xs">
          <Dumbbell className="w-4 h-4" />
        </div>
        <div>
          <h1 className="font-black text-sm text-slate-800 tracking-tight flex items-center gap-1">
            GYM구
            <span className="text-[9px] font-extrabold text-[#E84858] bg-[#FFEFEF] px-1.5 py-0.2 rounded-full border border-[#FFD2D7]">
              운동메이트
            </span>
          </h1>
          <p className="text-[10px] text-slate-400 flex items-center gap-0.5 font-medium">
            <MapPin className="w-2.5 h-2.5 text-[#FF6C7C]" />{' '}
            {user.selectedGymName ? user.selectedGymName.split(' ')[0] : '캠퍼스 매칭'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {user.isVerified && (
          <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-600" />
            인증완료
          </span>
        )}
      </div>
    </header>
  );
};
