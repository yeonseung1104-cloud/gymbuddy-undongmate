import { WaitingUser, UserProfile } from '../types';

export interface AIPersona {
  id: string;
  name: string;
  role: string;
  avatarBg: string;
  badge: string;
  personality: string;
  favoriteWorkout: string;
}

export const MEMBER_PERSONAS: Record<string, AIPersona> = {
  w1: {
    id: 'w1',
    name: '김민수',
    role: '3대 500 열정 파워리프터 🏋️‍♂️',
    avatarBg: 'from-amber-500 to-red-600',
    badge: '🔥 3대 파워리프터',
    personality: '화끈하고 열정적이며 자세 교정과 보조를 열정적으로 돕는 스타일',
    favoriteWorkout: '스쿼트, 벤치프레스, 데드리프트'
  },
  w3: {
    id: 'w3',
    name: '정지은',
    role: '친절한 헬린이 가이드 🌸',
    avatarBg: 'from-pink-400 to-rose-500',
    badge: '🌸 친절 헬린이 메이트',
    personality: '다정하고 싹싹하며 부담 없이 같이 운동하는 분위기를 만드는 스타일',
    favoriteWorkout: '덤벨 유산소, 트레드밀, 스트레칭'
  },
  w4: {
    id: 'w4',
    name: '이도현',
    role: '가동성 & 폼롤러 마스터 🧘‍♂️',
    avatarBg: 'from-emerald-400 to-teal-600',
    badge: '🧘‍♂️ 가동성 스트레칭 쿨가이',
    personality: '차분하고 섬세하며 부상 방지와 부드러운 하체 루틴을 선호하는 스타일',
    favoriteWorkout: '하체 가동성, 폼롤러, 케이블 운동'
  },
  w6: {
    id: 'w6',
    name: '강동원',
    role: '새벽 모닝런 규칙왕 🌅',
    avatarBg: 'from-blue-500 to-indigo-600',
    badge: '🏃‍♂️ 모닝런 파워러너',
    personality: '성실하고 깔끔하며 모닝 러닝과 상쾌한 오운완을 좋아하는 스타일',
    favoriteWorkout: '트레드밀 인터벌, 맨몸 리프팅'
  },
  w7: {
    id: 'w7',
    name: '윤아름',
    role: '천국계단 & 바디프로필러 🪜',
    avatarBg: 'from-purple-500 to-pink-600',
    badge: '🪜 천국계단 하비탈출러',
    personality: '밝고 쾌활하며 식단과 유산소 칼로리 소모를 강조하는 스타일',
    favoriteWorkout: '스텝밀(천국계단), 사이클, 케틀벨'
  }
};

export const getPersonaForUser = (user: WaitingUser): AIPersona => {
  if (MEMBER_PERSONAS[user.id]) {
    return MEMBER_PERSONAS[user.id];
  }

  // Fallback persona based on grade/gender/goal
  const isFemale = user.gender === '여성';
  return {
    id: user.id,
    name: user.name,
    role: `${user.grade} ${user.workoutGoal} 메이트 ✨`,
    avatarBg: isFemale ? 'from-pink-400 to-rose-500' : 'from-blue-500 to-indigo-600',
    badge: `✨ ${user.workoutGoal.slice(0, 10)}`,
    personality: '동문 학우로서 친근하고 다정하게 운동 스케줄을 맞추는 스타일',
    favoriteWorkout: user.workoutGoal
  };
};

/**
 * Generates natural, highly persona-driven Korean dialogue responses that directly analyze and answer user questions.
 */
export const generatePersonaReply = (
  userText: string,
  responder: WaitingUser,
  gymName: string,
  userProfile: UserProfile
): string => {
  const persona = getPersonaForUser(responder);
  const text = userText.toLowerCase().trim();

  // Intent Detection Helpers
  const isQuestion = text.includes('?') || text.includes('몇') || text.includes('어디') || 
                     text.includes('언제') || text.includes('무슨') || text.includes('어떻게') || 
                     text.includes('추천') || text.includes('어때') || text.includes('인가') || 
                     text.includes('나요') || text.includes('지요') || text.includes('있어') ||
                     text.includes('가능') || text.includes('치냐') || text.includes('들어');

  const isWeightQuery = text.includes('무게') || text.includes('kg') || text.includes('킬로') || 
                        text.includes('3대') || text.includes('1rm') || text.includes('얼마나') || 
                        text.includes('스쿼트') || text.includes('벤치') || text.includes('데드');

  const isLocationQuery = text.includes('어디') || text.includes('위치') || text.includes('출구') || 
                          text.includes('장소') || text.includes('입구') || text.includes('인바디') || 
                          text.includes('샤워') || text.includes('주차') || text.includes('락커');

  const isTimeQuery = text.includes('몇 시') || text.includes('몇시') || text.includes('시간') || 
                      text.includes('언제') || text.includes('오늘') || text.includes('내일') || 
                      text.includes('주말');

  const isDietQuery = text.includes('식단') || text.includes('단백질') || text.includes('먹') || 
                     text.includes('닭가슴살') || text.includes('음식') || text.includes('샐러드') || 
                     text.includes('보충제') || text.includes('커피');

  const isGreeting = text.includes('안녕') || text.includes('반갑') || text.includes('하이') || 
                     text.includes('처음') || text.includes('학번') || text.includes('과') || 
                     text.includes('전공') || text.includes('이름');

  // 1. 김민수 (w1) - 3대 파워리프터 Persona
  if (responder.id === 'w1') {
    if (isWeightQuery) {
      return `[김민수 파워리프터] 제 3대 1RM은 벤치 120kg, 스쿼트 180kg, 데드리프트 200kg로 총 500kg 딱 찍었습니다! 🔥 ${userProfile.name}님은 오늘 몇 kg 목표로 잡고 오시나요? 보조 딱 완벽하게 봐드릴게요!`;
    }
    if (isLocationQuery) {
      return `여기 ${gymName} 1층 파워랙 존이나 정문 안내데스크 앞 인바디 측정기 옆에서 만나면 제일 편합니다! 스트랩이랑 텀블러 챙겨서 거기로 오세요!`;
    }
    if (isTimeQuery) {
      return `저는 저녁 메인 피크타임(오후 6시~8시)에 주로 파워랙 잡고 훈련합니다! ${userProfile.name}님 시간 맞춰서 웜업 세트 끝내둘게요 💪`;
    }
    if (isDietQuery) {
      return `운동 1시간 전에 크레아틴이랑 BCAA 먹고, 운동 끝나자마자 프로틴 40g 털어 넣습니다! 필요하시면 단백질 음료 하나 사드릴게요!`;
    }
    if (isGreeting) {
      return `반갑습니다 ${userProfile.name} 학우님! (${userProfile.grade}, ${userProfile.workoutGoal}) 3대 운동 득근 파트너 생겨서 든든하네요! 오늘 안전하게 오운완 해봅시다! 🔥`;
    }
    if (isQuestion) {
      return `질문 답변해드릴게요! 혼자 할 때보다 저랑 파트너로 세트 교대하면서 보조 마크 해주면 실패 지점 넘어서 최소 2~3회는 더 칠 수 있습니다! 🏋️‍♂️`;
    }
    return `좋습니다! ${gymName}에서 열정적으로 오운완 가봅시다 🔥`;
  }

  // 2. 정지은 (w3) - 친절한 헬린이 Persona
  if (responder.id === 'w3') {
    if (isWeightQuery) {
      return `[정지은 헬린이] 저는 헬린이라 빈 봉으로 스쿼트 30kg, 덤벨은 4~6kg로 예쁜 자극 위주로 운동해요 🌸 무게 안 무겁게 가볍게 같이 즐겁게 해요!`;
    }
    if (isLocationQuery) {
      return `[${gymName}] 1층 정문 출입구 앞이나 인바디 기계 옆에서 만나요! 제가 조금 일찍 도착해서 기다리고 있을게요 히히 😊`;
    }
    if (isTimeQuery) {
      return `저는 ${userProfile.timeSlot || '오후 시간대'}가 제일 편해요! ${userProfile.name}님 편하신 시간에 맞춰서 트레드밀 옆자리 비워둘게요!`;
    }
    if (isDietQuery) {
      return `운동 끝나고 근처 샐러디나 서브웨이 칠리치킨 랩 먹는 거 진짜 좋아해요 🥗 시간 되시면 끝나고 같이 단백질 충전하러 가요!`;
    }
    if (isGreeting) {
      return `안녕하세요 ${userProfile.name}님! 🌸 부담 없이 서로 운동 응원해주면서 같이 성장해봐요! 반갑습니다!!`;
    }
    if (isQuestion) {
      return `아 그거요! 헬스장 처음 오셔도 머신에 붙어있는 QR코드 스캔하거나 안내데스크 선생님한테 물어보면 친절하게 알려주세요! 걱정 마세요 😊`;
    }
    return `네네 좋아요! ${gymName}에서 봬요 ✨`;
  }

  // 3. 윤아름 (w7) - 천국계단 & 바디프로필러 Persona
  if (responder.id === 'w7') {
    if (isWeightQuery) {
      return `[윤아름 바프러] 저는 중량보다는 세트 수랑 타바타 인터벌로 칼로리 소모 폭발시키는 루틴을 선호해요! 천국계단 40분 고고! 🪜`;
    }
    if (isLocationQuery) {
      return `유산소 존 천국계단(스텝밀) 앞이나 1층 정문 탈의실 입구 쪽에서 만나면 딱 좋을 것 같아요!`;
    }
    if (isDietQuery) {
      return `바프 준비 중이라 닭가슴살 100g이랑 고구마, 아몬드 5알 엄격 식단 중이에요! 운동 끝나고 제로 탄산음료 같이 마셔요 🥤`;
    }
    if (isGreeting) {
      return `안녕하세요 ${userProfile.name} 메이트님! 땀 뻘뻘 흘리고 상쾌하게 오운완 인증샷 찍어요 📸`;
    }
    return `좋아요! 오운완 목표 찍어봅시다! ✨`;
  }

  // 4. 이도현 (w4) - 가동성 & 폼롤러 마스터
  if (responder.id === 'w4') {
    if (isWeightQuery) {
      return `무게보다 무조건 관절 보호와 가동 범위가 1순위입니다! 폼롤러로 고관절이랑 어깨 가동성 10분 풀고 본 세트 들어가면 부상 제로예요 🧘‍♂️`;
    }
    if (isLocationQuery) {
      return `스트레칭 존 매트 위나 ${gymName} 안내데스크 맞은편에서 만나면 편해요!`;
    }
    if (isGreeting) {
      return `반갑습니다 ${userProfile.name}님! 무리하지 않고 안전하고 바른 자세로 운동하는 방법 같이 공유해요!`;
    }
    return `네 좋습니다! 무리하지 않고 부상 없이 차근차근 해봅시다 👍`;
  }

  // 5. Dynamic fallback responding directly to user message context
  if (isWeightQuery) {
    return `[${persona.name}] 저는 오늘 ${userProfile.workoutGoal || '기본 루틴'} 위주로 무리하지 않고 적정 무게로 진행하려고 해요! ${userProfile.name}님 목표 세트 맞춰드릴게요!`;
  }
  if (isLocationQuery) {
    return `[${gymName}] 1층 출입구 안내데스크 앞이나 엘리베이터 내리시면 바로 앞이라 거기서 만나면 길 안 잃어요!`;
  }
  if (isTimeQuery) {
    return `네! 올려주신 시간대(${userProfile.timeSlot || '약속 시간'})가 딱 좋습니다! 도착하기 10분 전에 채팅 남겨주세요!`;
  }
  if (isQuestion) {
    return `네 ${userProfile.name}님! 말씀해주신 내용 확인했습니다! 질문하신 부분 맞춰서 준비해갈테니 ${gymName}에서 반갑게 봬요! 😊`;
  }

  // Generic natural response
  return `좋습니다 ${userProfile.name}님! 준비물 잘 챙겨서 ${gymName} 정문에서 뵙겠습니다! 오늘 오운완 파이팅! 🔥`;
};
