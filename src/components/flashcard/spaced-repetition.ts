export const INTERVAL_LADDER_DAYS = [1, 3, 7, 14] as const;

export type ReviewBox = 0 | 1 | 2 | 3 | 4;

export type FlipRating = 'again' | 'hard' | 'good' | 'easy';

export interface RatingOptionMeta {
  rating: FlipRating;
  labelVi: string;
  shortcut: '1' | '2' | '3' | '4';
  descriptionVi: string;
}

export const FLIP_RATING_OPTIONS: readonly RatingOptionMeta[] = [
  {
    rating: 'again',
    labelVi: 'Chưa nhớ',
    shortcut: '1',
    descriptionVi: 'Gặp lại ngay trong lượt',
  },
  {
    rating: 'hard',
    labelVi: 'Khó',
    shortcut: '2',
    descriptionVi: 'Đặt lại bậc 1 ngày',
  },
  {
    rating: 'good',
    labelVi: 'Được',
    shortcut: '3',
    descriptionVi: 'Lên 1 bậc',
  },
  {
    rating: 'easy',
    labelVi: 'Dễ',
    shortcut: '4',
    descriptionVi: 'Lên 2 bậc',
  },
] as const;

export interface SpacedRepetitionOutcome {
  rating: FlipRating;
  previousBox: ReviewBox;
  nextBox: ReviewBox;
  intervalDays: number;
  requeueInSession: boolean;
  isCorrect: boolean;
  nextReviewAt: string;
  scheduleLabelVi: string;
}

const MAX_BOX: ReviewBox = 4;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function intervalDaysForBox(box: ReviewBox): number {
  if (box <= 0) return 0;
  return INTERVAL_LADDER_DAYS[Math.min(box, MAX_BOX) - 1];
}

/**
 * Luật ôn lặp lại ngắt quãng thuần túy — thang 1-3-7-14 ngày (cao nhất 14 ngày):
 * - Chưa nhớ (again): gặp lại ngay trong lượt, về đầu thang (box 0, 0 ngày), isCorrect = false.
 * - Khó (hard): ôn sau 1 ngày, đặt lại ở bậc 1 ngày (box 1, 1 ngày), isCorrect = true.
 * - Được (good): lên 1 bậc (thẻ mới box 0 -> box 1 = 1 ngày), tối đa box 4 = 14 ngày.
 * - Dễ (easy): lên 2 bậc (thẻ mới box 0 -> box 2 = 3 ngày), tối đa box 4 = 14 ngày.
 */
export function computeNextReview(
  currentBox: ReviewBox,
  rating: FlipRating,
  nowMs: number = Date.now(),
): SpacedRepetitionOutcome {
  let nextBox: ReviewBox;
  let requeueInSession = false;
  let isCorrect = true;

  switch (rating) {
    case 'again':
      nextBox = 0;
      requeueInSession = true;
      isCorrect = false;
      break;
    case 'hard':
      nextBox = 1;
      break;
    case 'good':
      nextBox = Math.min(MAX_BOX, currentBox + 1) as ReviewBox;
      break;
    case 'easy':
      nextBox = Math.min(MAX_BOX, currentBox + 2) as ReviewBox;
      break;
  }

  const intervalDays = intervalDaysForBox(nextBox);
  const nextReviewAt = new Date(nowMs + intervalDays * MS_PER_DAY).toISOString();
  const scheduleLabelVi = requeueInSession
    ? 'Gặp lại trong lượt'
    : `${intervalDays} ngày`;

  return {
    rating,
    previousBox: currentBox,
    nextBox,
    intervalDays,
    requeueInSession,
    isCorrect,
    nextReviewAt,
    scheduleLabelVi,
  };
}
