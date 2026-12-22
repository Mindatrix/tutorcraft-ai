import type { ReactNode } from 'react';
import { TcButton } from './TcButton';
import { tcJoin } from './tcClasses';

// The three states every list must handle besides showing its rows: loading, an error with
// "Thử lại", and empty with a next step. Each has Vietnamese text by default and takes its own.

export type TcListStateKind = 'loading' | 'error' | 'empty';

export const TC_LIST_STATE_TEXT = {
  loading: 'Đang tải…',
  errorTitle: 'Chưa tải được danh sách.',
  errorDetail: 'Có thể mạng đang chập chờn. Bạn thử lại nhé.',
  retry: 'Thử lại',
  emptyTitle: 'Chưa có gì ở đây.',
  emptyDetail: 'Khi có mục mới, chúng sẽ hiện ở đây.',
} as const;

export type TcListStateProps =
  | { kind: 'loading'; message?: ReactNode; className?: string }
  | {
      kind: 'error';
      title?: ReactNode;
      message?: ReactNode;
      /** Required: an error state always offers "Thử lại". */
      onRetry: () => void;
      retryLabel?: string;
      /** True while the retry runs: the button shows it is busy. */
      retrying?: boolean;
      className?: string;
    }
  | {
      kind: 'empty';
      title?: ReactNode;
      message?: ReactNode;
      /** The next step, e.g. a TcButton linking to where the first item is made. */
      action?: ReactNode;
      className?: string;
    };

/** Hướng 1 (data-tc-h1 pages only): "Thử lại" is 48px high. */
export const TC_LIST_RETRY_H1 = 'tc-h1:h-12 tc-h1:min-h-12';

const BOX = 'flex min-w-0 max-w-full flex-col items-start gap-3 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-5 font-tc-body text-base text-tc-ink';

export function TcListState(props: TcListStateProps) {
  if (props.kind === 'loading') {
    return (
      <div role="status" aria-live="polite" data-state="loading" className={tcJoin(BOX, 'flex-row items-center tc-h1:flex-wrap', props.className)}>
        <svg aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin motion-reduce:animate-none" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
          <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span>{props.message ?? TC_LIST_STATE_TEXT.loading}</span>
        {/* Hướng 1 (data-tc-h1 pages only): a still skeleton of three rows under the line. */}
        <span aria-hidden="true" data-skeleton className="hidden tc-h1:flex w-full basis-full flex-col gap-2">
          <span className="h-4 w-full max-w-full rounded-full bg-tc-air" />
          <span className="h-4 w-5/6 max-w-full rounded-full bg-tc-air" />
          <span className="h-4 w-2/3 max-w-full rounded-full bg-tc-air" />
        </span>
      </div>
    );
  }

  if (props.kind === 'error') {
    return (
      <div role="alert" data-state="error" className={tcJoin(BOX, props.className)}>
        <p className="font-tc-semibold text-tc-danger">{props.title ?? TC_LIST_STATE_TEXT.errorTitle}</p>
        <p className="text-tc-ash">{props.message ?? TC_LIST_STATE_TEXT.errorDetail}</p>
        <TcButton variant="secondary" onClick={props.onRetry} loading={props.retrying} loadingLabel="Đang thử lại…" className={TC_LIST_RETRY_H1}>
          {props.retryLabel ?? TC_LIST_STATE_TEXT.retry}
        </TcButton>
      </div>
    );
  }

  return (
    <div data-state="empty" className={tcJoin(BOX, props.className)}>
      <p className="font-tc-semibold">{props.title ?? TC_LIST_STATE_TEXT.emptyTitle}</p>
      <p className="text-tc-ash">{props.message ?? TC_LIST_STATE_TEXT.emptyDetail}</p>
      {props.action}
    </div>
  );
}
