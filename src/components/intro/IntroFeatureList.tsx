export interface IntroFeatureItem {
  readonly title: string;
  readonly text: string;
}

export interface IntroTutorStep {
  readonly n: string;
  readonly title: string;
  readonly text: string;
}

/** Danh sách khối tính năng dạng thẻ lớn (không emoji, không bóng đổ). */
export function IntroFeatureList({
  items,
  ariaLabel,
}: {
  items: readonly IntroFeatureItem[];
  ariaLabel: string;
}) {
  return (
    <ul aria-label={ariaLabel} className="grid gap-5 sm:grid-cols-2">
      {items.map((item) => (
        <li
          key={item.title}
          className="min-w-0 space-y-2 rounded-tc-card border border-tc-line bg-tc-card p-6"
        >
          <h3 className="text-xl font-semibold text-tc-ink">{item.title}</h3>
          <p className="text-base leading-relaxed text-tc-ash">{item.text}</p>
        </li>
      ))}
    </ul>
  );
}

/** Danh sách 3 mục đánh số 01-03 cho gia sư, cùng nhịp với trang bìa. */
export function IntroTutorList({
  steps,
}: {
  steps: readonly IntroTutorStep[];
}) {
  return (
    <ol className="grid gap-8 md:grid-cols-3">
      {steps.map((s) => (
        <li
          key={s.n}
          className="min-w-0 space-y-2 border-t border-tc-line-strong pt-4"
        >
          <p className="font-mono text-base font-semibold text-tc-sea-text">
            {s.n}
          </p>
          <h3 className="text-xl font-semibold text-tc-ink">{s.title}</h3>
          <p className="text-base leading-relaxed text-tc-ash">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}
