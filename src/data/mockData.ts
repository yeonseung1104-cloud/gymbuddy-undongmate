import { Gym, UserProfile, ChatMessage } from '../types';

/** 도/시 중심 좌표 — 대도시는 시내 중심, 도는 대표 도시 */
export const REGION_COORDINATES: Record<string, { lat: number; lng: number }> = {
  '서울특별시': { lat: 37.5665, lng: 126.978 },
  '경기도': { lat: 37.2636, lng: 127.0286 }, // 수원
  '인천광역시': { lat: 37.4563, lng: 126.7052 },
  '부산광역시': { lat: 35.1796, lng: 129.0756 },
  '대구광역시': { lat: 35.8714, lng: 128.6014 },
  '대전광역시': { lat: 36.3721, lng: 127.3604 }, // KAIST
  '광주광역시': { lat: 35.1595, lng: 126.8526 },
  '울산광역시': { lat: 35.5384, lng: 129.3114 },
  '세종특별자치시': { lat: 36.4801, lng: 127.289 },
  '강원특별자치도': { lat: 37.8813, lng: 127.7298 }, // 춘천
  '충청북도': { lat: 36.6424, lng: 127.489 }, // 청주
  '충청남도': { lat: 36.8151, lng: 127.1139 }, // 천안
  '전북특별자치도': { lat: 35.8242, lng: 127.148 }, // 전주
  '전라남도': { lat: 34.8118, lng: 126.3922 }, // 목포
  '경상북도': { lat: 36.019, lng: 129.3435 }, // 포항
  '경상남도': { lat: 35.228, lng: 128.6811 }, // 창원
  '제주특별자치도': { lat: 33.4996, lng: 126.5312 },
};

export const REGION_OPTIONS = [
  '대전광역시',
  ...Object.keys(REGION_COORDINATES).filter((k) => k !== '대전광역시'),
];

export const INITIAL_USER_PROFILE: UserProfile = {
  id: 'user_me',
  name: '',
  age: 0,
  grade: '',
  gender: '여성',
  region: '',
  selectedGymId: null,
  selectedGymName: null,
  timeSlot: '오후 6시~8시',
  workoutGoal: '3대 운동 & 오운완 습관',
  isVerified: false,
  verifiedReceiptUrl: null,
};

/**
 * 초기 목록은 비움.
 * 실제 헬스장은 OpenStreetMap에서 지역 선택 시 서버가 불러옵니다.
 */
export const INITIAL_GYMS: Gym[] = [];

export const INITIAL_CHAT_MESSAGES: Record<string, ChatMessage[]> = {};
