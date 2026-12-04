import type { ListeningAnswerEvent, ListeningMode } from './listening-types';

const LISTENING_EVENTS_STORAGE_KEY = 'tutorcraft_listening_events_v1';
const MAX_STORED_EVENTS = 200;
const DEMO_STUDENT_ID = 'student-demo-1';

export interface RecordListeningEventInput {
  wordId: string;
  exerciseMode: ListeningMode;
  ipaIds: string[];
  targetWord: string;
  selectedWord: string;
  accentUsed: 'en-US' | 'en-GB';
  replayCount: number;
  isCorrect: boolean;
  durationMs: number;
}

export function loadListeningEvents(): ListeningAnswerEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LISTENING_EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ListeningAnswerEvent[]) : [];
  } catch {
    return [];
  }
}

export function createListeningAnswerEvent(
  input: RecordListeningEventInput,
): ListeningAnswerEvent {
  return {
    id: `lae-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    studentId: DEMO_STUDENT_ID,
    wordId: input.wordId,
    source: 'ipa_listening',
    questionType: 'listening',
    exerciseMode: input.exerciseMode,
    ipaIds: [...input.ipaIds],
    targetWord: input.targetWord,
    selectedWord: input.selectedWord,
    accentUsed: input.accentUsed,
    replayCount: Math.max(0, Math.round(input.replayCount)),
    isCorrect: input.isCorrect,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    assignmentId: null,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Lưu 1 answer_event cục bộ trong bộ nhớ trình duyệt (localStorage riêng của nhánh IPA).
 * Không sửa flashcard/types.ts và không gửi mạng ngoài.
 */
export function recordListeningAnswerEvent(
  input: RecordListeningEventInput,
): ListeningAnswerEvent {
  const event = createListeningAnswerEvent(input);
  if (typeof window !== 'undefined') {
    try {
      const current = loadListeningEvents();
      const next = [event, ...current].slice(0, MAX_STORED_EVENTS);
      window.localStorage.setItem(
        LISTENING_EVENTS_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Bỏ qua nếu bộ nhớ đầy hoặc ẩn danh chặn localStorage
    }
  }
  return event;
}
