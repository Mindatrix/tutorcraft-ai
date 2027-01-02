'use client';

import { useMemo, type ReactNode } from 'react';
import { RAID_ROUNDS } from '../../../engine';
import { formatClock, starsFor } from '../../../engine/gameKit';
import { useSize } from '../stageKit';
import { GameFrame } from '../kit/GameFrame';
import { FIGHT_CSS } from '../kit/fight/fightCss';
import ParallaxScene from '../kit/fight/ParallaxScene';
import FightStage from '../kit/fight/FightStage';
import { CornerButtons } from '../kit/fight/FightHud';
import LobbyScreen from '../kit/fight/LobbyScreen';
import { ResultExitLink, ResultScreen } from '../kit/fight/FlowOverlays';
import { useFxLevel } from '../kit/fight/useFightKit';
import { HEROES, HeroPortrait } from '../kit/fight/heroes';
import { isHeroId, type HeroId } from '../kit/fight/heroes/heroData';
import { BOSS_FIGURE_CSS, BossPortrait, bossLook } from './bossFigure';
import { BOSS_HERO_SPREAD, BOSS_VN_SKY, BossVietnamSky, STORM_CSS, STORM_FLOOR, STORM_GROUND, STORM_LEAVES, bossNearLayers } from './stormScene';
import { KIT_RESULT, RAID_WORDS as W, raidRules } from './raidWords';

// Đại chiến Boss on the game kit (owner, 11/12/2026, step 3A): the lobby and the result card, over
// the storm hill with the student's character and Bông Sấm standing on it. BattleArena keeps
// everything that is not the picture: the session, the name, the class, the grading, the board.

/** The storm hill with the two of them on it (behind the lobby and the result card). */
export function StormBackdrop({ heroId, poses, form = 1, children }: { heroId: HeroId; poses: { me: 'idle' | 'win'; foe: 'idle' | 'win' | 'fall' }; form?: 1 | 2 | 3; children?: ReactNode }) {
  const fx = useFxLevel(false);
  const [ref, size] = useSize({ w: 375, h: 700 });
  const floorY = Math.round(size.h * 0.78);
  const layers = useMemo(() => bossNearLayers(), []);
  return (
    <div ref={ref} className="absolute inset-0" data-fx={fx.level}>
      <style>{FIGHT_CSS + BOSS_FIGURE_CSS + STORM_CSS}</style>
      <ParallaxScene
        layers={layers}
        sky={BOSS_VN_SKY}
        skyArt={<BossVietnamSky still />}
        fx={fx.level === 'full' ? 'lite' : fx.level}
        leafColors={fx.level === 'full' ? STORM_LEAVES : undefined}
        ground={{ px: floorY - 6, share: STORM_GROUND, floor: STORM_FLOOR }}
        stage={<FightStage width={size.w} height={size.h} floorY={floorY} topY={Math.round(size.h * 0.3)} me={heroId} foe={bossLook(form)} poses={poses} act={null} fx={fx.level === 'full' ? 'lite' : fx.level} heroSpread={BOSS_HERO_SPREAD} />}
      >
        {children}
      </ParallaxScene>
    </div>
  );
}

export interface BossLobbyProps {
  classMatch: boolean;
  /** Bông Sấm's HP alone (the server's formula); the class's Boss is the room's. */
  hp: number;
  questions: number;
  minutes: number;
  /** The level the tutor set ("Dễ") and its note ("A1–A2"): the student does not change it. */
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

export function BossLobby(p: BossLobbyProps) {
  const fx = useFxLevel(false);
  return (
    <GameFrame bg="bg-[#3b2f5c]" label={`${W.title}: sảnh`}>
      <StormBackdrop heroId={p.heroId} poses={{ me: 'idle', foe: 'idle' }}>
        <div className="absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-2 sm:px-6 sm:pt-4">
          <CornerButtons music={p.music} sfx={!p.muted} onMusic={p.onToggleMusic} onSfx={p.onToggleMute} onLeave={p.onLeave} />
        </div>
        <LobbyScreen
          title={W.title}
          subtitle={p.classMatch ? 'Cả lớp chung sức hạ Hổ Ba Mươi, con hổ đã cướp mất bài học.' : 'Hạ Hổ Ba Mươi để lấy lại bài học. Chọn nhân vật rồi vào trận.'}
          levels={[p.level]}
          level={p.level.id}
          onLevel={() => {}}
          heroes={HEROES.map((h) => ({ id: h.id, name: h.name, weapon: h.weapon, art: <HeroPortrait id={h.id} size={84} lite={fx.level !== 'full'} /> }))}
          hero={p.heroId}
          onHero={(id) => {
            if (isHeroId(id)) p.onHero(id);
          }}
          rules={raidRules({ classMatch: p.classMatch, hp: p.hp })}
          extra={
            <>
              <section aria-labelledby="bs-foe" className="flex items-center gap-3 rounded-2xl bg-slate-950/50 p-2.5 ring-1 ring-white/10" data-boss-card>
                <BossPortrait size={72} />
                <div className="min-w-0">
                  <h2 id="bs-foe" className="text-xs font-black uppercase tracking-wider text-slate-300">
                    Đối thủ
                  </h2>
                  <p className="text-lg font-black leading-tight">{W.boss}</p>
                  <p className="text-sm text-slate-200">
                    {p.classMatch ? `Boss của cả lớp · ${RAID_ROUNDS} hiệp` : `${p.hp} máu · ${RAID_ROUNDS} hiệp`} · {p.questions} câu · ~{p.minutes} phút
                  </p>
                </div>
              </section>
              {p.extra}
            </>
          }
          startLabel={p.startLabel}
          busy={p.busy}
          onStart={p.onStart}
          lite={fx.lite}
          onLite={fx.setLite}
        />
      </StormBackdrop>
    </GameFrame>
  );
}

export interface BossResultProps {
  heroId: HeroId;
  won: boolean;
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

export function BossResult(p: BossResultProps) {
  const stars = starsFor({ correct: p.correct, answered: p.answered, won: p.won });
  return (
    <GameFrame bg="bg-[#3b2f5c]" label={`${W.title}: kết quả, ${p.won ? KIT_RESULT.won : KIT_RESULT.escaped}, ${p.correct} trên ${p.answered} câu đúng, ${formatClock(p.timeMs)}`}>
      <StormBackdrop heroId={p.heroId} poses={p.won ? { me: 'win', foe: 'fall' } : { me: 'idle', foe: 'win' }} form={p.won ? 3 : 1}>
        <div data-boss-result={p.won ? 'win' : 'escaped'}>
          <ResultScreen
            result={p.won ? 'won' : 'lost'}
            title={p.won ? KIT_RESULT.won : KIT_RESULT.escaped}
            stars={stars}
            correct={p.correct}
            answered={p.answered}
            total={p.total}
            timeMs={p.timeMs}
            best={p.best}
            ending={p.won ? 'ko' : 'out'}
            onAgain={p.onAgain}
            againLabel={KIT_RESULT.again}
            onChangeLevel={p.onDetails}
            changeLabel={KIT_RESULT.details}
            note={
              <>
                {p.note}
                {p.onExit && <ResultExitLink onClick={p.onExit} />}
              </>
            }
          />
        </div>
      </StormBackdrop>
    </GameFrame>
  );
}
