export interface WorkoutSchedule {
  id: string;
  date: string; // YYYY-MM-DD
  timeSlots: string[]; // e.g. ["오후 6시~8시", "오후 8시~10시"]
  gymName?: string;
  memo?: string;
  isShared?: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  grade: string; // e.g. "중1", "고2"
  gender: '남성' | '여성';
  region: string; // e.g. "대전광역시"
  selectedGymId: string | null;
  selectedGymName: string | null;
  timeSlot: string; // e.g. "오후 6시~8시"
  workoutGoal: string; // e.g. "3대 운동 / 오운완 습관"
  isVerified: boolean;
  verifiedReceiptUrl?: string | null;
  schedules?: WorkoutSchedule[];
}

export interface WaitingUser {
  id: string;
  name: string;
  age: number;
  grade: string;
  gender: '남성' | '여성';
  timeSlot: string;
  workoutGoal: string;
  joinedAt?: string;
  isVerified?: boolean;
}

export interface Gym {
  id: string;
  name: string;
  location: string;
  distance: string;
  lat: number;
  lng: number;
  targetCount: number; // target count to trigger chat
  waitingPool: WaitingUser[];
  /** OpenStreetMap 등에서 가져온 실제 시설일 때 */
  region?: string;
  source?: string;
}

export interface ChatMessage {
  id: string;
  gymId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  isSystem?: boolean;
}
