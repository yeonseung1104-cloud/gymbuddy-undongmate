import React from 'react';
import { MapPin, Calendar, MessageCircle, User } from 'lucide-react';

interface BottomNavProps {
  activeTab: 'map' | 'calendar' | 'chat' | 'profile';
  onChangeTab: (tab: 'map' | 'calendar' | 'chat' | 'profile') => void;
  activeChatCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  activeChatCount
}) => {
  const tabs = [
    { id: 'map', icon: MapPin },
    { id: 'calendar', icon: Calendar },
    { id: 'chat', icon: MessageCircle, badge: activeChatCount },
    { id: 'profile', icon: User }
  ];

  return (
    <nav className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#FFD2D7] px-6 py-3 shadow-sm">
      <div className="flex items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id as any)}
              className={`relative p-3 rounded-2xl transition-all duration-200 ${
                isActive
                  ? 'bg-[#FF6C7C] text-white shadow-sm scale-105'
                  : 'text-slate-400 hover:text-[#FF6C7C] hover:bg-[#FFEFEF]'
              }`}
            >
              <Icon className="w-5 h-5" />
              {tab.badge && tab.badge > 0 ? (
                <span className="absolute -top-1 -right-1 bg-[#E84858] text-white text-[9px] font-black px-1.5 py-0.2 rounded-full ring-2 ring-white">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
