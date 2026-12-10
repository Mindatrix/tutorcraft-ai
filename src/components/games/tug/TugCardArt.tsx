'use client';

import { flatLookFor } from '../kit/hero/flatLook';
import TugStage from './TugStage';
import { soloSides } from './TugClassBoard';
import { TUG_WORDS } from './tugWords';

// Kéo co on the home page's game card (10/12/2026), like Câu cá's lake and Leo núi's mountain: the
// game's own field at rest, the rope leaning a little toward the student. `safeTop` / `safeBottom`:
// the card's icon above and its text below.

export default function TugCardArt({ safeTop = 0, safeBottom = 0 }: { safeTop?: number; safeBottom?: number }) {
  const sides = soloSides(flatLookFor({ avatar: '🧒' }));
  return <TugStage left={sides.left} right={sides.right} lean={0.3} lineLabel={TUG_WORDS.line} safeTop={safeTop} safeBottom={safeBottom} />;
}
