// Moderation utility for filtering profanity, political statements, and non-workout inappropriate text

const PROFANITY_PATTERNS = [
  // Profanity / Slang
  /씨발|시발|존나|개새끼|지랄|병신|미친년|미친놈|엠창|떽|fuck|shit|bitch|bastard/i,
  // Political keywords
  /윤석열|이재명|한동훈|문재인|박근혜|노무현|국민의힘|더불어민주당|정의당|좌빨|우빨|좌파|우파|정치|빨갱이|토착왜구/i,
  // Non-fitness / Off-topic / Abuse
  /토토|바카라|카지노|코인|주식|대출|조건만남|성인|원나잇/i
];

export interface ModerationResult {
  isValid: boolean;
  cleanText: string;
  errorMessage?: string;
}

export function moderateTextInput(text: string): ModerationResult {
  if (!text || !text.trim()) {
    return { isValid: true, cleanText: '' };
  }

  const trimmed = text.trim();

  for (const pattern of PROFANITY_PATTERNS) {
    if (pattern.test(trimmed)) {
      // Clean censor replacing with ***
      const sanitized = trimmed.replace(pattern, '***');
      return {
        isValid: false,
        cleanText: sanitized,
        errorMessage: '운동 관련 건전한 내용만 입력해주세요! (비속어, 정치적 발언, 비운동성 내용 금지)'
      };
    }
  }

  return {
    isValid: true,
    cleanText: trimmed
  };
}
