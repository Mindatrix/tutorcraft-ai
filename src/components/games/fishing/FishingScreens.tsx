'use client';

import { useMemo, type ReactNode } from 'react';
import { formatClock, starsFor } from '../../../engine/gameKit';
import { useSize } from '../stageKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { ResultExitLink, ResultScreen } from '../kit/fight/FlowOverlays';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import FishingField, { BigFishArt, FISHING_FIELD_CSS, type AnglerPose, type BigFishPose } from './anglerFigures';
import { FishingVietnamSky, POND_GROUND, POND_SCENE_CSS, POND_SKY, TRANGAN_FLOOR, TRANGAN_LEAVES, fishingLayers } from './pondScene';
import type { FishEnd } from './fishLayout';
import { FISH_RESULT, FISH_WORDS as W, fishRules } from './fishWords';

// Câu cá on the game kit (owner, 13/12/2026, step 3D): the lobby and the result card, over the lotus
// pond with the angler on the dock and Cá khủng in the water. BattleArena keeps everything that is not
// the picture: the session, the name, the class, the grading, the board.

/** The pond with the angler and Cá khủng (behind the lobby and the result card). */
export function FishingBackdrop({ heroId, pose = 'idle', fish = 'lurk', reeled = 0, inNet = false, snapped = false, children }: { heroId: HeroId; pose?: AnglerPose; fish?: BigFishPose; reeled?: number; inNet?: boolean; snapped?: boolean; children?: ReactNode }) {
  const fx = useFxLevel(false);
  const [ref, size] = useSize({ w: 375, h: 700 });
  const waterY = Math.round(size.h * 0.78);
  const topY = Math.round(size.h * 0.36);
  const layers = useMemo(() => fishingLayers('trangan'), []);
  const level = fx.level === 'full' ? 'lite' : fx.level;
  return (
    <div ref={ref} className="absolute inset-0" data-fx={fx.level}>
      <style>{FIGHT_CSS + POND_SCENE_CSS + FISHING_FIELD_CSS}</style>
      <ParallaxScene
        layers={layers}
        sky={POND_SKY}
        skyArt={<FishingVietnamSky still />}
        fx={level}
        leafColors={fx.level === 'full' ? TRANGAN_LEAVES : undefined}
        ground={{ px: waterY, share: POND_GROUND, floor: TRANGAN_FLOOR }}
        stage={<FishingField width={size.w} height={size.h} waterY={waterY} topY={topY} heroId={heroId} pose={pose} fish={fish} reeled={reeled} mad={false} inNet={inNet} snapped={snapped} fx={level} />}
      >
        {children}
      </ParallaxScene>
    </div>
  );
}

/** The poses of the result's picture, from how the match ended (null: not graded yet). */
export function endPoses(end: FishEnd | null): { pose: AnglerPose; fish: BigFishPose; snapped: boolean } {
  if (end === 'landed') return { pose: 'win', fish: 'landed', snapped: false };
  if (end === 'snapped') return { pose: 'lose', fish: 'gone', snapped: true };
  if (end === 'escaped') return { pose: 'pulled', fish: 'gone', snapped: false };
  return { pose: 'idle', fish: 'lurk', snapped: false };
}

export interface FishingLobbyProps {
  classMatch: boolean;
  questions: number;
  minutes: number;
  /** The level the tutor set ("Dễ") and its note: the student does not change it. */
  level: { id: number; label: string; note?: string };
  heroId: HeroId;
  onHero: (id: HeroId) => void;
  /** The student's name, the class notes, the errors (BattleArena's). */
  extra: ReactNode;
  startLabel: string;
  busy: boolean;
  onStart: () => void;
  onLeave: () => void;
  music: boolean;
  onToggleMusic: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function FishingLobby(p: FishingLobbyProps) {
  const fx = useFxLevel(false);
  return (
    <GameFrame bg="bg-[#285966]" label={`${W.title}: sảnh`}>
      <FishingBackdrop heroId={p.heroId}>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <LobbyScreen
          title={W.title}
          subtitle={p.classMatch ? 'Cả lớp chia hai đội, câu chung một khúc sông Tràng An lúc hoàng hôn.' : 'Sông Tràng An lúc hoàng hôn: làm Cá khủng hết sức để câu được nó. Chọn nhân vật rồi ra sàn tre.'}
          levels={[p.level]}
          level={p.level.id}
          onLevel={() => {}}
          heroes={HEROES.map((h) => ({ id: h.id, name: h.name, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
          hero={p.heroId}
          onHero={(id) => {
            if (isHeroId(id)) p.onHero(id);
          }}
          rules={fishRules({ classMatch: p.classMatch, questions: p.questions, level: p.level.label })}
          extra={
            <>
              {!p.classMatch && (
                <section aria-labelledby="fl-foe" className="flex items-center gap-3 rounded-2xl bg-slate-950/50 p-2.5 ring-1 ring-white/10" data-fish-foe>
                  <svg viewBox="-60 -40 120 80" width={84} height={56} aria-hidden className="shrink-0 rounded-xl bg-[#3f8696]">
                    <BigFishArt len={34} pose="lurk" lite={fx.level !== 'full'} />
                  </svg>
                  <div className="min-w-0">
                    <h2 id="fl-foe" className="text-xs font-black uppercase tracking-wider text-slate-300">
                      Đối thủ
                    </h2>
                    <p className="text-lg font-black leading-tight">Cá khủng</p>
                    <p className="text-sm text-slate-200">
                      {p.questions} câu · ~{p.minutes} phút
                    </p>
                  </div>
                </section>
              )}
              {p.extra}
            </>
          }
          startLabel={p.startLabel}
          busy={p.busy}
          onStart={p.onStart}
          lite={fx.lite}
          onLite={fx.setLite}
        />
      </FishingBackdrop>
    </GameFrame>
  );
}

export interface FishingResultProps {
  heroId: HeroId;
  /** How the match ended (the server's grading); null until it has graded (or could not). */
  end: FishEnd | null;
  correct: number;
  answered: number;
  total: number;
  timeMs: number;
  best: number;
  /** null: no other match here (the tutor did not allow it). */
  onAgain: (() => void) | null;
  /** The full result (the server's grading, the board, the review list) under this card. */
  onDetails: () => void;
  /** Nút quay về (02/01/2027): the way out when not played alone ("Về Góc học sinh", a text button). */
  onExit?: () => void;
  /** The server has not graded yet, or could not. */
  note?: ReactNode;
}

export function FishingResult(p: FishingResultProps) {
  const won = p.end === 'landed';
  const stars = starsFor({ correct: p.correct, answered: p.answered, won });
  const title = p.end ? FISH_RESULT[p.end] : FISH_RESULT.pending;
  const look = endPoses(p.end);
  return (
    <GameFrame bg="bg-[#285966]" label={`${W.title}: kết quả, ${title}, ${p.correct} trên ${p.answered} câu đúng, ${formatClock(p.timeMs)}`}>
      <FishingBackdrop heroId={p.heroId} pose={look.pose} fish={look.fish} reeled={won ? 1 : 0.4} snapped={look.snapped}>
        <div data-fish-result-card={p.end ?? 'pending'}>
          <ResultScreen
            result={won ? 'won' : p.end ? 'lost' : 'draw'}
            title={title}
            stars={stars}
            correct={p.correct}
            answered={p.answered}
            total={p.total}
            timeMs={p.timeMs}
            best={p.best}
            ending="out"
            earlyNote={p.end === 'snapped' ? 'Dây đứt' : undefined}
            onAgain={p.onAgain}
            againLabel={FISH_RESULT.again}
            onChangeLevel={p.onDetails}
            changeLabel={FISH_RESULT.details}
            note={
              <>
                {p.note}
                {p.onExit && <ResultExitLink onClick={p.onExit} />}
              </>
            }
          />
        </div>
      </FishingBackdrop>
    </GameFrame>
  );
}
