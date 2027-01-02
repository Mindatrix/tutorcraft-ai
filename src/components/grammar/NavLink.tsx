import type { AnchorHTMLAttributes } from 'react';
import { navSearch, type GrammarNav } from './grammarNav';

export type GoTo = (nav: GrammarNav, replace?: boolean) => void;

/** Link thật (mở tab mới, sao chép được) nhưng bấm thường thì đổi ngay trên trang. */
export default function NavLink({ to, go, ...rest }: { to: GrammarNav; go: GoTo } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'>) {
  return (
    <a
      {...rest}
      href={navSearch(to) || '?'}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(to);
      }}
    />
  );
}
