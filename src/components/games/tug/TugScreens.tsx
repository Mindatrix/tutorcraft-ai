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
import { heroById, isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import TugField, { TUG_PULLER_CSS, type TugPose } from './tugPullers';
import { TUG_FLOOR, TUG_GROUND, TUG_LEAVES, TUG_SCENE_CSS, TUG_SKY, TugVietnamSky, tugNearLayers } from './tugScene';
import { TUG_RESULT, TUG_WORDS as W, tugRules } from './tugWords';

// Kéo co on the game kit (owner, 11/12/2026, step 3B): the lobby and the result card, over the river
// flat with the two pullers on it. BattleArena keeps everything that is not the picture: the session,
// the name, the class, the grading, the board.

/** The river flat with the two of them holding the rope (behind the lobby and the result card). */
export function TugBackdrop({ heroId, foeId, poses, lean = 0, children }: { heroId: HeroId; foeId: HeroId; poses: Record<'me' | 'foe', TugPose>; lean?: number; children?: ReactNode }) {
  const fx = useFxLevel(false);
  const [ref, size] = useSize({ w: 375, h: 700 });
  const floorY = Math.round(size.h * 0.78);
  const layers = useMemo(() => tugNearLayers(), []);
  const level = fx.level === 'full' ? 'lite' : fx.level;
  return (
    <div ref={ref} className="absolute inset-0" data-fx={fx.level}>
      <style>{FIGHT_CSS + TUG_SCENE_CSS + TUG_PULLER_CSS}</style>
      <ParallaxScene
        layers={layers}
        sky={TUG_SKY}
        skyArt={<TugVietnamSky still />}
        fx={level}
        leafColors={fx.level === 'full' ? TUG_LEAVES : undefined}
        ground={{ px: floorY - 6, share: TUG_GROUND, floor: TUG_FLOOR }}
        stage={<TugField width={size.w} height={size.h} floorY={floorY} topY={Math.round(size.h * 0.3)} me={heroId} foe={foeId} lean={lean} poses={poses} fx={level} />}
      >
        {children}
      </ParallaxScene>
    </div>
  );
}

export interface TugLobbyProps {
  classMatch: boolean;
  /** The win line alone (the server's tugSoloLine); the class's line is the room's. */
  line: number;
  questions: number;
  minutes: number;
  /** The level the tutor set ("Dễ") and its note: the student does not change it. */
  level: { id: number; label: string; note?: string };
  heroId: HeroId;
  foeId: HeroId;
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

export function TugLobby(p: TugLobbyProps) {
  const fx = useFxLevel(false);
  const foe = heroById(p.foeId);
  const foeName = foe ? `${foe.name} (máy)` : W.bot;
  return (
    <GameFrame bg="bg-[#4f8a33]" label={`${W.title}: sảnh`}>
      <TugBackdrop heroId={p.heroId} foeId={p.foeId} poses={{ me: 'idle', foe: 'idle' }}>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <LobbyScreen
          title={W.title}
          subtitle={p.classMatch ? 'Cả lớp chia hai đội kéo một sợi dây trong ngày hội bên sông.' : 'Ngày hội bên sông: kéo dây qua vạch bên em để thắng. Chọn nhân vật rồi vào trận.'}
          levels={[p.level]}
          level={p.level.id}
          onLevel={() => {}}
          heroes={HEROES.map((h) => ({ id: h.id, name: h.name, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
          hero={p.heroId}
          onHero={(id) => {
            if (isHeroId(id)) p.onHero(id);
          }}
          rules={tugRules({ classMatch: p.classMatch, line: p.line, foe: foe?.name ?? W.bot, level: p.level.label })}
          extra={
            <>
              {!p.classMatch && (
                <section aria-labelledby="tg-foe" className="flex items-center gap-3 rounded-2xl bg-slate-950/50 p-2.5 ring-1 ring-white/10" data-tug-foe={p.foeId}>
                  <HeroPortrait id={p.foeId} size={72} lite={fx.level !== 'full'} />
                  <div className="min-w-0">
                    <h2 id="tg-foe" className="text-xs font-black uppercase tracking-wider text-slate-300">
                      Đối thủ
                    </h2>
                    <p className="text-lg font-black leading-tight">{foeName}</p>
                    <p className="text-sm text-slate-200">
                      Vạch thắng {p.line} nấc · {p.questions} câu · ~{p.minutes} phút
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
      </TugBackdrop>
    </GameFrame>
  );
}

export interface TugResultProps {
  heroId: HeroId;
  foeId: HeroId;
  result: 'win' | 'lose' | 'draw';
  /** Where the rope ended (−1..1, toward the student > 0). */
  lean: number;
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

export function TugResult(p: TugResultProps) {
  const won = p.result === 'win';
  const stars = starsFor({ correct: p.correct, answered: p.answered, won });
  const title = TUG_RESULT[p.result];
  const poses: Record<'me' | 'foe', TugPose> = won ? { me: 'win', foe: 'lose' } : p.result === 'lose' ? { me: 'lose', foe: 'win' } : { me: 'idle', foe: 'idle' };
  return (
    <GameFrame bg="bg-[#4f8a33]" label={`${W.title}: kết quả, ${title}, ${p.correct} trên ${p.answered} câu đúng, ${formatClock(p.timeMs)}`}>
      <TugBackdrop heroId={p.heroId} foeId={p.foeId} poses={poses} lean={p.lean}>
        <div data-tug-result-card={p.result}>
          <ResultScreen
            result={won ? 'won' : p.result === 'lose' ? 'lost' : 'draw'}
            title={title}
            stars={stars}
            correct={p.correct}
            answered={p.answered}
            total={p.total}
            timeMs={p.timeMs}
            best={p.best}
            ending="out"
            earlyNote="Dây qua vạch"
            onAgain={p.onAgain}
            againLabel={TUG_RESULT.again}
            onChangeLevel={p.onDetails}
            changeLabel={TUG_RESULT.details}
            note={
              <>
                {p.note}
                {p.onExit && <ResultExitLink onClick={p.onExit} />}
              </>
            }
          />
        </div>
      </TugBackdrop>
    </GameFrame>
  );
}
