import type { UserProfile, WorkoutSchedule } from '../types';

export const SCHEDULE_CARD_PREFIX = '__SCHEDULE_CARD__';

export type ScheduleCardPayload = {
  title: string;
  mate: string;
  ageGrade: string;
  date: string;
  time: string;
  gym: string;
  memo: string;
};

/** 괄호 안 시각(18:00) 등 표시용 괄호 제거 */
export function stripTimeParens(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

export function buildScheduleCard(
  user: UserProfile,
  sched: Pick<WorkoutSchedule, 'date' | 'timeSlots' | 'gymName' | 'memo'>
): ScheduleCardPayload {
  return {
    title: 'GymBuddy 운동 가능 시간 공유',
    mate: user.name,
    ageGrade: `${user.age}세 ${user.grade}`,
    date: sched.date,
    time: stripTimeParens(sched.timeSlots.join(', ')),
    gym: sched.gymName || user.selectedGymName || '등록 헬스장',
    memo: sched.memo || '같이 오운완해요!',
  };
}

export function encodeScheduleCard(card: ScheduleCardPayload): string {
  return SCHEDULE_CARD_PREFIX + JSON.stringify(card);
}

export function parseScheduleCard(text: string): ScheduleCardPayload | null {
  if (!text.startsWith(SCHEDULE_CARD_PREFIX)) return null;
  try {
    return JSON.parse(text.slice(SCHEDULE_CARD_PREFIX.length)) as ScheduleCardPayload;
  } catch {
    return null;
  }
}
