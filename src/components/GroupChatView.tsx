import React, { useState, useRef, useEffect } from 'react';
import { Gym, ChatMessage, UserProfile } from '../types';
import { ArrowLeft, Send, Users, Sparkles, AlertCircle } from 'lucide-react';
import { moderateTextInput } from '../utils/moderation';
import { parseScheduleCard } from '../lib/scheduleShare';
import { ScheduleShareTable } from './ScheduleShareTable';

interface GroupChatViewProps {
  gyms: Gym[];
  user: UserProfile;
  messagesMap: Record<string, ChatMessage[]>;
  activeGymId: string;
  onSendMessage: (gymId: string, text: string) => void;
  onBackToMap: () => void;
}

export const GroupChatView: React.FC<GroupChatViewProps> = ({
  gyms,
  user,
  messagesMap,
  activeGymId,
  onSendMessage,
  onBackToMap
}) => {
  const [inputText, setInputText] = useState('');
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Active Gym Chat Room
  const activeGym = gyms.find((g) => g.id === activeGymId) || gyms[0];
  const messages = messagesMap[activeGymId] || [];

  // Auto scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    // Moderate content for profanity, politics, non-workout inappropriateness
    const modResult = moderateTextInput(inputText);
    if (!modResult.isValid) {
      setWarningMsg(modResult.errorMessage || '운동 관련 건전한 내용만 입력해주세요!');
      setTimeout(() => setWarningMsg(null), 3500);
      if (modResult.cleanText) {
        onSendMessage(activeGymId, modResult.cleanText);
      }
      setInputText('');
      return;
    }

    onSendMessage(activeGymId, modResult.cleanText);
    setInputText('');
  };

  const sendQuickChip = (chipText: string) => {
    const modResult = moderateTextInput(chipText);
    onSendMessage(activeGymId, modResult.cleanText);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#FFF8F8] overflow-hidden">
      {/* Moderation Warning Toast */}
      {warningMsg && (
        <div className="bg-amber-500 text-white p-2.5 text-xs font-bold text-center flex items-center justify-center gap-2 animate-bounce">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{warningMsg}</span>
        </div>
      )}

      {/* Clean Header */}
      <div className="bg-white border-b border-[#FFD2D7] px-4 py-3 flex items-center justify-between shrink-0 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBackToMap}
            className="p-2 rounded-2xl bg-[#FFEFEF] text-slate-700 hover:bg-[#FFD2D7]/50 transition"
            title="지도로 돌아가기"
          >
            <ArrowLeft className="w-4 h-4 text-[#FF6C7C]" />
          </button>

          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-black text-sm text-slate-800">
                {activeGym.name}
              </h3>
              <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                그룹 단톡방
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">
              참여 멤버 {activeGym.waitingPool.length}명
            </p>
          </div>
        </div>

        {/* Member Name Chips */}
        <div className="flex items-center gap-1 text-[10px] text-[#E84858] font-extrabold bg-[#FFEFEF] px-2.5 py-1 rounded-xl border border-[#FFD2D7]">
          <Users className="w-3.5 h-3.5 text-[#FF6C7C]" />
          <span className="truncate max-w-[110px]">
            {activeGym.waitingPool.map((u) => u.name).join(', ')}
          </span>
        </div>
      </div>

      {/* Quick Coordination Chips */}
      <div className="bg-[#FFF5F6] px-3 py-1.5 border-b border-[#FFD2D7] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 text-xs">
        <span className="text-[10px] font-extrabold text-[#E84858] whitespace-nowrap">추천 약속:</span>
        {[
          '내일 저녁 7시에 정문에서 만나요! 👟',
          '오늘 수업 끝나고 같이 가실 분? 🙌',
          '천국계단 오운완 가시죠! 🪜',
          '좋습니다! 저도 참여할게요 🏃🏼'
        ].map((chip, idx) => (
          <button
            key={idx}
            onClick={() => sendQuickChip(chip)}
            className="whitespace-nowrap px-2.5 py-1 bg-white hover:bg-[#FFEFEF] border border-[#FFD2D7] rounded-full text-[11px] font-semibold text-slate-700 shadow-2xs transition active:scale-95"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-xs font-medium">
            아직 주고받은 메시지가 없습니다. 내일 몇 시에 운동할지 먼저 물어보세요!
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystem) {
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <div className="bg-[#FFEFEF] text-[#E84858] border border-[#FFD2D7] text-[11px] font-bold px-3.5 py-1.5 rounded-2xl text-center max-w-[90%] shadow-2xs flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#FF6C7C] shrink-0" />
                    <span>{msg.text}</span>
                  </div>
                </div>
              );
            }

            const isMe = msg.senderId === user.id;
            const senderUser = activeGym.waitingPool.find((u) => u.id === msg.senderId);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                {!isMe && (
                  <div className="flex items-center gap-1.5 mb-0.5 px-1">
                    <span className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#FF6C7C]"></span>
                      {msg.senderName}
                    </span>
                    {senderUser?.grade && (
                      <span className="text-[9px] font-extrabold text-[#E84858] bg-[#FFEFEF] px-2 py-0.2 rounded-full border border-[#FFD2D7]">
                        {senderUser.grade}
                      </span>
                    )}
                  </div>
                )}

                <div
                  className={`p-3 rounded-2xl text-xs font-medium max-w-[85%] leading-relaxed shadow-2xs ${
                    isMe
                      ? 'bg-[#FF6C7C] text-white rounded-br-none font-semibold'
                      : 'bg-white text-slate-800 border border-[#FFD2D7] rounded-bl-none'
                  }`}
                >
                  {(() => {
                    const card = parseScheduleCard(msg.text);
                    if (card) {
                      return <ScheduleShareTable card={card} variant={isMe ? 'dark' : 'light'} />;
                    }
                    return msg.text;
                  })()}
                </div>

                <span className="text-[9px] text-slate-400 mt-0.5 px-1">
                  {msg.timestamp}
                </span>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Bar */}
      <form
        onSubmit={handleSend}
        className="p-3 bg-white border-t border-[#FFD2D7] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="메시지 입력 (운동 및 매칭 관련 건전한 대화만 가능)"
          className="flex-1 px-4 py-2.5 bg-[#FFF5F6] border border-[#FFD2D7] rounded-2xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF808B]"
        />

        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-2.5 rounded-2xl bg-[#FF6C7C] hover:bg-[#FF5C6C] disabled:opacity-40 text-white shadow-2xs active:scale-95 transition"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
