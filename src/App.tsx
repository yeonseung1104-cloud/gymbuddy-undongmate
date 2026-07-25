import React, { useState, useEffect, useRef } from 'react';
import { Gym, UserProfile, ChatMessage, WorkoutSchedule, WaitingUser } from './types';
import { INITIAL_USER_PROFILE, INITIAL_GYMS } from './data/mockData';
import {
  connectRealtime,
  getOrCreateUserId,
  getClientSpace,
  loadLocalProfile,
  loadOnboardingDone,
  saveLocalProfile,
  saveOnboardingDone,
  type ServerState,
  type SpaceId,
} from './lib/realtime';

import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { OnboardingFlow } from './components/OnboardingFlow';
import { MapView } from './components/MapView';
import { CalendarView } from './components/CalendarView';
import { GroupChatView } from './components/GroupChatView';
import { ProfileView } from './components/ProfileView';
import { Sparkles, Wifi, WifiOff, Share2 } from 'lucide-react';
import { useUserGps } from './lib/useUserGps';

const VALID_GRADES = new Set(['중1', '중2', '중3', '고1', '고2', '고3']);

/** 개인정보·헬스장 인증까지 끝난 프로필만 메인(지도) 진입 */
function isReadyForMainApp(profile: UserProfile): boolean {
  return Boolean(
    profile.name?.trim() &&
      profile.age >= 13 &&
      profile.age <= 18 &&
      VALID_GRADES.has(profile.grade) &&
      profile.region &&
      profile.selectedGymId &&
      profile.isVerified
  );
}

export default function App() {
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    loadLocalProfile(INITIAL_USER_PROFILE)
  );
  const [isOnboardingComplete, setIsOnboardingComplete] = useState<boolean>(() => {
    const done = loadOnboardingDone();
    const profile = loadLocalProfile(INITIAL_USER_PROFILE);
    const ready = done && isReadyForMainApp(profile);
    if (done && !ready) {
      saveOnboardingDone(false);
    }
    return ready;
  });
  const [gyms, setGyms] = useState<Gym[]>(INITIAL_GYMS);
  const [messagesMap, setMessagesMap] = useState<Record<string, ChatMessage[]>>({});
  const [activeTab, setActiveTab] = useState<'map' | 'calendar' | 'chat' | 'profile'>('map');
  const [activeChatGymId, setActiveChatGymId] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [connStatus, setConnStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [onlineCount, setOnlineCount] = useState(0);
  const [space, setSpace] = useState<SpaceId>(() => getClientSpace());
  const gps = useUserGps();

  const sendRef = useRef<((msg: any) => void) | null>(null);
  const profileRef = useRef(userProfile);
  profileRef.current = userProfile;

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3800);
  };

  // Realtime — local/LAN vs public site are separate rooms
  useEffect(() => {
    const userId = getOrCreateUserId();
    const client = connectRealtime({
      onStatus: setConnStatus,
      onOnlineCount: setOnlineCount,
      onSpace: setSpace,
      onError: (message) => triggerToast(message),
      onState: (state: ServerState, notice) => {
        setGyms(state.gyms);
        setMessagesMap(state.messagesMap || {});
        if (notice) triggerToast(notice);
      },
    });

    sendRef.current = client.send;
    client.send({ type: 'hello', userId, profile: profileRef.current });

    return () => {
      client.close();
      sendRef.current = null;
    };
  }, []);

  const toWaitingUser = (profile: UserProfile): WaitingUser => ({
    id: profile.id,
    name: profile.name,
    age: profile.age,
    grade: profile.grade,
    gender: profile.gender,
    timeSlot: profile.timeSlot,
    workoutGoal: profile.workoutGoal,
    joinedAt: '방금 전',
    isVerified: profile.isVerified,
  });

  const handleCompleteOnboarding = (finalProfile: UserProfile) => {
    const withId = { ...finalProfile, id: getOrCreateUserId() };
    setUserProfile(withId);
    saveLocalProfile(withId);
    saveOnboardingDone(true);
    setIsOnboardingComplete(true);
    if (withId.selectedGymId) setActiveChatGymId(withId.selectedGymId);
    sendRef.current?.({ type: 'complete_onboarding', profile: withId });
  };

  const handleJoinPool = (gymId: string) => {
    sendRef.current?.({ type: 'join_pool', gymId, user: toWaitingUser(userProfile) });
    setActiveChatGymId(gymId);
  };

  const handleLeavePool = (gymId: string) => {
    sendRef.current?.({ type: 'leave_pool', gymId, userId: userProfile.id });
  };

  const handleOpenChat = (gymId: string) => {
    setActiveChatGymId(gymId);
    setActiveTab('chat');
  };

  const handleSendMessage = (gymId: string, text: string) => {
    sendRef.current?.({
      type: 'send_message',
      gymId,
      message: {
        gymId,
        senderId: userProfile.id,
        senderName: userProfile.name,
        text,
      },
    });
  };

  const handleUpdateSchedules = (newSchedules: WorkoutSchedule[]) => {
    const updatedUser = { ...userProfile, schedules: newSchedules };
    setUserProfile(updatedUser);
    saveLocalProfile(updatedUser);
    triggerToast('🗓️ 운동 스케줄이 업데이트되었습니다!');
  };

  const handleUpdateProfile = (updated: UserProfile) => {
    const withId = { ...updated, id: getOrCreateUserId() };
    setUserProfile(withId);
    saveLocalProfile(withId);
    sendRef.current?.({ type: 'update_profile', profile: withId });
  };

  const handleResetOnboarding = () => {
    saveOnboardingDone(false);
    setIsOnboardingComplete(false);
  };

  const handleShareInvite = async () => {
    if (space === 'local') {
      triggerToast('로컬/IP 공간입니다. 친구 초대는 Cloudflare 공개 URL을 사용하세요.');
      return;
    }
    const url = window.location.origin;
    const shareData = {
      title: 'GymBuddy 운동메이트',
      text: '같이 운동할 메이트 구해요! 같은 헬스장 대기열에 들어와 주세요 💪',
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(url);
      triggerToast('📋 공개 사이트 주소가 복사되었습니다!');
    } catch {
      triggerToast(`사이트 주소: ${url}`);
    }
  };

  const activeChatCount = gyms.filter(
    (g) => g.waitingPool.length >= g.targetCount || g.waitingPool.some((u) => u.id === userProfile.id)
  ).length;

  return (
    <div className="min-h-screen bg-[#FFF1F2] flex items-center justify-center p-0 sm:p-4 font-sans text-slate-800">
      <div className="w-full max-w-md mx-auto shadow-2xl rounded-none sm:rounded-[40px] overflow-hidden border-0 sm:border-8 border-slate-900 bg-[#FFF9FA] relative h-[100dvh] min-h-[100dvh] sm:min-h-[820px] sm:h-[840px] flex flex-col justify-between">
        {toastMessage && (
          <div className="absolute top-16 left-4 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-pink-400 flex items-center gap-2.5 text-xs font-bold animate-in fade-in slide-in-from-top-4 duration-300">
            <Sparkles className="w-4 h-4 text-pink-400 shrink-0" />
            <span className="flex-1">{toastMessage}</span>
          </div>
        )}

        {/* 상태 뱃지 — 상단 중앙 (좌·우 헤더와 겹치지 않음) */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex flex-col gap-1.5 items-center pointer-events-none">
          <div className="flex items-center gap-1.5 flex-wrap justify-center pointer-events-auto">
            {space === 'local' && (
              <div
                className="px-2.5 py-1 rounded-full text-[10px] font-extrabold border shadow-sm bg-slate-100 text-slate-600 border-slate-200"
                title="로컬/IP 테스트 공간"
              >
                로컬
              </div>
            )}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold border shadow-sm ${
                connStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title="이 공간의 접속자"
            >
              {connStatus === 'connected' ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              {connStatus === 'connected'
                ? `${onlineCount}명`
                : connStatus === 'connecting'
                  ? '연결 중…'
                  : '재연결 중…'}
            </div>
          </div>
          {isOnboardingComplete && space === 'public' && (
            <button
              type="button"
              onClick={handleShareInvite}
              className="pointer-events-auto flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold border shadow-sm bg-white text-slate-700 border-[#FFD2D7] hover:bg-[#FFEFEF]"
              title="친구 초대 링크 공유"
            >
              <Share2 className="w-3 h-3 text-[#FF6C7C]" />
              초대
            </button>
          )}
        </div>

        {!isOnboardingComplete ? (
          <OnboardingFlow
            gyms={gyms}
            initialProfile={userProfile}
            onCompleteOnboarding={handleCompleteOnboarding}
          />
        ) : (
          <>
            <Header
              user={userProfile}
              activeTab={activeTab}
              onOpenTab={(tab) => setActiveTab(tab)}
              activeChatCount={activeChatCount}
            />

            <div className="flex-1 flex flex-col overflow-hidden relative min-h-0">
              <div
                className={`flex-1 flex flex-col overflow-hidden min-h-0 ${
                  activeTab === 'map' ? '' : 'hidden'
                }`}
              >
                <MapView
                  gyms={gyms}
                  user={userProfile}
                  gps={gps}
                  onJoinPool={handleJoinPool}
                  onLeavePool={handleLeavePool}
                  onOpenChat={handleOpenChat}
                />
              </div>
              {activeTab === 'calendar' ? (
                <CalendarView
                  user={userProfile}
                  gyms={gyms}
                  activeGymId={activeChatGymId}
                  onUpdateSchedules={handleUpdateSchedules}
                  onShareToChat={(text) => {
                    const gymId =
                      activeChatGymId || userProfile.selectedGymId || '';
                    if (!gymId) {
                      triggerToast('먼저 헬스장 대기열에 참여해 주세요.');
                      return;
                    }
                    handleSendMessage(gymId, text);
                    setActiveChatGymId(gymId);
                    setActiveTab('chat');
                    triggerToast('단톡방에 운동 시간표를 보냈습니다!');
                  }}
                />
              ) : activeTab === 'chat' ? (
                <GroupChatView
                  gyms={gyms}
                  user={userProfile}
                  messagesMap={messagesMap}
                  activeGymId={activeChatGymId}
                  onSendMessage={handleSendMessage}
                  onBackToMap={() => setActiveTab('map')}
                />
              ) : activeTab === 'profile' ? (
                <ProfileView
                  user={userProfile}
                  onUpdateProfile={handleUpdateProfile}
                  onResetOnboarding={handleResetOnboarding}
                  onShareInvite={handleShareInvite}
                  onShareToChat={(text) => {
                    const gymId =
                      activeChatGymId || userProfile.selectedGymId || '';
                    if (!gymId) {
                      triggerToast('먼저 헬스장 대기열에 참여해 주세요.');
                      return;
                    }
                    handleSendMessage(gymId, text);
                    setActiveChatGymId(gymId);
                    setActiveTab('chat');
                    triggerToast('단톡방에 운동 시간표를 보냈습니다!');
                  }}
                />
              ) : null}
            </div>

            <BottomNav
              activeTab={activeTab}
              onChangeTab={(tab) => setActiveTab(tab)}
              activeChatCount={activeChatCount}
            />
          </>
        )}
      </div>
    </div>
  );
}
