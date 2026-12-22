'use client';

import { useState } from 'react';
import { ArrowLeft, Loader2, Plus, Rocket, AlertTriangle, BookOpen, RefreshCw, FileText } from 'lucide-react';
import { TcButton } from '../ui/TcButton';
import {
  BOSS_AVATARS,
  MAP_SETTINGS,
  QUESTION_TYPES,
  QUESTION_TYPE_IDS,
  bossHpForQuestions,
  convertQuestion,
  levelLabel,
  questionProblem,
  questionType,
  type BattleEvent,
  type BossProfile,
  type Question,
  type QuestionType,
  type StoryBeat,
} from '../../engine';
import BattleCanvas from '../BattleCanvas';
import GameScenePreview from '../games/GameScenePreview';
import { choiceOf, playChoice } from '../../config/playChoices';
import QuestionEditor from './QuestionEditor';
import { field, label, type PublishedBattle, type StudioDraft } from './types';
import { authFetch } from '../../client/supabaseBrowser';

export default function PreviewStep({ draft, onBack, onPublished }: { draft: StudioDraft; onBack: () => void; onPublished: (p: PublishedBattle) => void }) {
  const [boss, setBoss] = useState<BossProfile>(draft.boss);
  // What the students play (05/12/2026): the Boss, its arena and its HP only for Đấu Boss.
  const choice = choiceOf(draft.settings).choice;
  const bossGame = choice === 'boss';
  const [questions, setQuestions] = useState<Question[]>(draft.questions);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newType, setNewType] = useState<QuestionType>(draft.settings.questionTypes?.[0] ?? 'mcq');
  const [refilling, setRefilling] = useState(false);
  const [refillMsg, setRefillMsg] = useState<string | null>(null);

  // Questions the AI did not write (topped up from the general bank) — the tutor must know.
  const bankIdx = questions.flatMap((q, i) => (q.from_bank ? [i] : []));
  /** Ask the AI again for exactly the bank questions (same formats), and swap them in. */
  const refill = async () => {
    if (!draft.request || !bankIdx.length) return;
    setRefilling(true);
    setRefillMsg(null);
    try {
      const counts: Partial<Record<QuestionType, number>> = {};
      for (const i of bankIdx) counts[questionType(questions[i])] = (counts[questionType(questions[i])] ?? 0) + 1;
      const res = await authFetch('/api/generate-battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft.request, refill: true, questionCount: bankIdx.length, typeCounts: counts, questionTypes: Object.keys(counts) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI chưa trả lời được');
      const fresh = ((data.questions ?? []) as Question[]).filter((q) => !q.from_bank);
      if (!fresh.length) throw new Error('AI vẫn chưa tạo được câu mới — thử lại sau ít phút, hoặc tự sửa các câu này.');
      // Matched by question id (not position) and only while still untouched, so edits the
      // tutor made during the ~10 s wait are kept.
      const assign = new Map<number, Question>();
      for (const i of bankIdx) {
        const j = fresh.findIndex((f) => questionType(f) === questionType(questions[i])); // same format first
        const pick = j >= 0 ? fresh.splice(j, 1)[0] : fresh.shift();
        if (pick) assign.set(questions[i].id, pick);
      }
      setQuestions((qs) => qs.map((q) => (q.from_bank && assign.has(q.id) ? { ...assign.get(q.id)!, id: q.id, from_bank: undefined } : q)));
      setRefillMsg(assign.size === bankIdx.length ? `✓ AI đã viết lại cả ${assign.size} câu.` : `AI viết lại được ${assign.size}/${bankIdx.length} câu — các câu còn lại vẫn từ ngân hàng.`);
    } catch (e) {
      setRefillMsg((e as Error).message);
    } finally {
      setRefilling(false);
    }
  };

  // Boss HP weighted by format: essay ×3, reading ×2.5, matching ×2 … (mcq stays 100).
  const weightedHp = bossHpForQuestions(questions);
  // Preview scene state — buttons fire the same events the real battle uses.
  const bossMax = Math.max(100, weightedHp);
  type SimEvent = { kind: BattleEvent; n: number; amount?: number; beats?: StoryBeat[] };
  const [sim, setSim] = useState<{ bossHp: number; hp: number; phase: 1 | 2; event: SimEvent | null }>({ bossHp: bossMax, hp: 100, phase: 1, event: null });
  const fire = (kind: BattleEvent, bossDelta: number, hpDelta: number, amount?: number, beats?: StoryBeat[]) =>
    setSim((p) => {
      const bossHp = Math.max(0, p.bossHp - bossDelta);
      return {
        bossHp,
        hp: Math.max(0, p.hp - hpDelta),
        phase: p.phase === 2 || (bossHp > 0 && bossHp <= bossMax / 2) ? 2 : 1,
        event: { kind, n: (p.event?.n ?? 0) + 1, amount, beats },
      };
    });

  const setB = <K extends keyof BossProfile>(k: K, v: BossProfile[K]) => setBoss((b) => ({ ...b, [k]: v }));
  const replaceQ = (i: number, q: Question) => setQuestions((qs) => qs.map((x, j) => (j === i ? q : x)));
  const removeQ = (i: number) => setQuestions((qs) => qs.filter((_, j) => j !== i));
  const addQ = () =>
    setQuestions((qs) => {
      const blank: Question = { id: Math.max(0, ...qs.map((q) => q.id)) + 1, question: '', options: ['', '', '', ''], correct_idx: 0, difficulty: 'medium', topic: draft.lessonTitle.slice(0, 60) || 'general', skill_tag: 'other' };
      return [...qs, newType === 'mcq' ? blank : convertQuestion(blank, newType)];
    });
  const typeCounts = QUESTION_TYPE_IDS.map((t) => [t, questions.filter((q) => questionType(q) === t).length] as const).filter(([, n]) => n);

  const problems = questions.map(questionProblem);
  const problemCount = problems.filter(Boolean).length;
  // The AI's boss is still saved for every choice (same data); only Đấu Boss shows and edits it.
  const canPublish = questions.length >= 2 && problemCount === 0 && (!bossGame || boss.boss_name.trim().length > 0);

  const publish = async () => {
    if (!canPublish) return;
    setPublishing(true);
    setError(null);
    try {
      const s = draft.settings;
      const res = await authFetch('/api/battles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: draft.lessonTitle,
          boss,
          teaching_notes: draft.teaching_notes,
          questions: questions.map((q) => ({ ...q, question: q.question.trim(), options: q.options.map((o) => o.trim()) })),
          config: {
            scenario: s.scenario,
            mode: s.mode,
            themes: ['rpg_classic'],
            durationMinutes: s.durationMinutes,
            studentCount: s.studentCount,
            teamSize: 1,
            classCode: s.classCode || undefined,
            questionTypes: Array.from(new Set(questions.map(questionType))),
            tutorName: s.tutorName || undefined,
            cefrLevel: s.cefrLevel || undefined,
            level: s.level,
            gameMode: s.gameMode ?? undefined,
            scenarioKey: s.scenarioKey,
            examType: 'individual',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không xuất bản được đấu trường');
      onPublished({ ...data, lessonTitle: draft.lessonTitle, level: draft.settings.level });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2 px-4 py-3 bg-tc-sea-surface border border-tc-sea-line rounded-tc-card text-tc-sea-text text-base">
        <div>
          <div>{draft.provider} · {draft.questions.length} câu · Mức {levelLabel(draft.settings.level)} · {draft.execution_time}</div>
          <div className="text-xs text-tc-sea-text">{draft.attempts.map((a) => `${a.model}: ${a.ok ? 'OK' : a.error} (${a.ms}ms)`).join(' → ')}</div>
          {draft.review_topics.length > 0 && <div className="text-xs text-tc-sea-text">🔁 Ôn tập lặp lại: {draft.review_topics.join(', ')}</div>}
        </div>
      </div>

      {draft.document_info && (draft.document_info.truncated || draft.document_info.chunks > 1) && (
        <div className="flex items-start gap-2 px-4 py-3 border border-tc-line-strong bg-tc-sea-surface rounded-xl text-tc-sea-text text-sm">
          <FileText className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            Tài liệu “{draft.document_info.name}” dài {draft.document_info.chars.toLocaleString('en-US')} ký tự
            {draft.document_info.source === 'docx' ? ' (đọc từ Word)' : ''} — đã chia thành {draft.document_info.chunks} đoạn
            {draft.document_info.truncated
              ? `, AI dùng ${draft.document_info.usedChunks} đoạn liên quan nhất tới chủ đề và rải đều khắp tài liệu (≈${draft.document_info.usedChars.toLocaleString('en-US')} ký tự). Muốn tập trung một phần cụ thể, hãy ghi rõ trong ô Chủ đề (vd: “Unit 3 — Passive”).`
              : ', AI đọc toàn bộ và rải câu hỏi đều qua các đoạn.'}
          </div>
        </div>
      )}

      {(draft.fill || bankIdx.length > 0) && (
        <div role="alert" className="px-4 py-3 border border-tc-line-strong bg-tc-paper rounded-tc-card text-tc-ink text-base space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-tc-ink" />
            <div>
              {draft.fill?.reason === 'ai_failed'
                ? <><b>AI không phản hồi được</b> — toàn bộ {draft.fill.fromBank} câu đang lấy từ <b>ngân hàng câu hỏi chung</b> (tiếng Anh tổng quát, không theo bài học của bạn).</>
                : draft.fill
                  ? <><b>AI chỉ tạo được {draft.fill.fromAi}/{draft.fill.requested} câu hợp lệ.</b> {draft.fill.fromBank} câu còn lại được bù từ <b>ngân hàng câu hỏi chung</b>, không theo bài học của bạn.</>
                  : <>Còn câu lấy từ ngân hàng câu hỏi chung.</>}
              {' '}Các câu này có viền vàng và nhãn “⚠ ngân hàng dự phòng”{bankIdx.length ? ` (câu ${bankIdx.map((i) => i + 1).join(', ')})` : ''}. Hãy sửa, xoá, hoặc nhờ AI viết lại trước khi xuất bản.
            </div>
          </div>
          {bankIdx.length > 0 && draft.request && (
            <button type="button" onClick={refill} disabled={refilling} className="text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-tc-line-strong hover:bg-tc-paper disabled:opacity-50">
              {refilling ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Nhờ AI viết lại {bankIdx.length} câu này
            </button>
          )}
          {refillMsg && <p role="status" className="text-xs">{refillMsg}</p>}
        </div>
      )}

      {/* Đua thuyền / Câu cá / Leo núi / Kéo co / Đại chiến Boss: the game's own scene, nothing to edit */}
      {(choice === 'kayak' || choice === 'fishing' || choice === 'climb' || choice === 'tug' || choice === 'raid') && (
        <section className="rounded-tc-card border border-tc-line bg-tc-paper p-5 space-y-3" data-preview-game={choice}>
          <h2 className="text-lg font-bold text-tc-sea-text">{playChoice(choice).icon} {playChoice(choice).name}</h2>
          <GameScenePreview game={choice === 'kayak' ? 'kayak_rush' : choice === 'climb' ? 'mountain_climb' : choice === 'tug' ? 'tug_of_war' : choice === 'raid' ? 'boss_raid' : 'river_fishing'} hero={{ avatar: '🦊' }} legs={questions.length} className="border-2 border-tc-line" />
          <p className="text-sm text-tc-ash">{playChoice(choice).blurb}</p>
        </section>
      )}
      {choice === 'standard' && (
        <p className="rounded-tc-card border border-tc-line bg-tc-paper px-5 py-3 text-sm text-tc-ash">Làm bài thường: học sinh chỉ thấy câu hỏi, không có game.</p>
      )}

      {/* Đấu Boss: the Boss + arena */}
      {bossGame && (
      <section className="rounded-tc-card border border-tc-line bg-tc-paper p-5 space-y-4">
        <h2 className="text-lg font-bold text-tc-ink">👹 Boss & Bản đồ</h2>
          <>
            <BattleCanvas boss={boss} heroAvatar="🦊" heroName="Học sinh" bossHp={sim.bossHp} bossMax={bossMax} hp={sim.hp} hpMax={100} shield={false} event={sim.event} bossPhase={sim.phase} />
            <div className="flex flex-wrap gap-2">
              <PreviewBtn onClick={() => fire('correct', 100, 0, 100)}>⚔️ Đòn đúng</PreviewBtn>
              <PreviewBtn onClick={() => fire('critical', 150, 0, 150)}>💥 Chí mạng</PreviewBtn>
              <PreviewBtn onClick={() => fire('wrong', 0, 25, 25)}>👹 Boss phản công</PreviewBtn>
              <PreviewBtn onClick={() => fire('critical', Math.max(0, sim.bossHp - Math.floor(bossMax / 2)), 0, 150, [{ kind: 'phase', text: boss.phase2_dialogue }])}>⚡ Biến hình</PreviewBtn>
              <PreviewBtn onClick={() => fire('critical', bossMax, 0, bossMax)}>🏆 Hạ Boss</PreviewBtn>
              <PreviewBtn onClick={() => setSim({ bossHp: bossMax, hp: 100, phase: 1, event: null })}>↺ Đặt lại</PreviewBtn>
            </div>
          </>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="boss-name">Tên Boss</label>
            <input id="boss-name" value={boss.boss_name} onChange={(e) => setB('boss_name', e.target.value.slice(0, 60))} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="map-name">Tên đấu trường</label>
            <input id="map-name" value={boss.map_name} onChange={(e) => setB('map_name', e.target.value.slice(0, 60))} className={field} />
          </div>
        </div>
        <div>
          <span className={label}>Tạo hình Boss</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BOSS_AVATARS.map((a) => (
              <button key={a.id} type="button" onClick={() => setB('boss_avatar', a.id)} aria-pressed={boss.boss_avatar === a.id} className={`min-h-11 p-3 rounded-tc-card border text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${boss.boss_avatar === a.id ? 'border-tc-straw bg-tc-straw text-tc-on-straw' : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'}`}>
                {a.emoji} {a.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className={label}>Bối cảnh bản đồ</span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {MAP_SETTINGS.map((m) => (
              <button key={m.id} type="button" onClick={() => setB('map_setting', m.id)} aria-pressed={boss.map_setting === m.id} className={`min-h-11 p-2.5 rounded-tc-card border text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${boss.map_setting === m.id ? 'border-tc-straw bg-tc-straw text-tc-on-straw' : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'}`}>
                {m.name}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="p2name">Tên hình thái 2 (còn 50% HP)</label>
            <input id="p2name" value={boss.phase2_name} onChange={(e) => setB('phase2_name', e.target.value.slice(0, 60))} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="p2line">Lời thoại khi biến hình</label>
            <input id="p2line" value={boss.phase2_dialogue} onChange={(e) => setB('phase2_dialogue', e.target.value.slice(0, 200))} className={field} />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="enrage">Lời thoại cuồng nộ + gợi ý (khi sai 3 câu liên tiếp)</label>
          <input id="enrage" value={boss.enrage_dialogue} onChange={(e) => setB('enrage_dialogue', e.target.value.slice(0, 200))} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="dialogue">Lời thoại khi học sinh trả lời sai</label>
          <textarea id="dialogue" rows={2} value={boss.boss_dialogue_on_attack} onChange={(e) => setB('boss_dialogue_on_attack', e.target.value.slice(0, 160))} className={field} />
        </div>
        <div>
          <span className={label}>Kỹ năng Boss</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <input key={i} aria-label={`Kỹ năng ${i + 1}`} value={boss.boss_skills[i] ?? ''} onChange={(e) => {
                const skills = [0, 1, 2].map((j) => boss.boss_skills[j] ?? '');
                skills[i] = e.target.value.slice(0, 60);
                setB('boss_skills', skills);
              }} className={field} />
            ))}
          </div>
        </div>
      </section>
      )}

      {/* Teaching notes */}
      {draft.teaching_notes.length > 0 && (
        <section className="rounded-tc-card border border-tc-line bg-tc-paper p-5">
          <h2 className="text-lg font-bold text-tc-ink mb-3 flex items-center gap-2"><BookOpen className="w-5 h-5" /> Gợi ý giáo án</h2>
          <ol className="space-y-2 list-decimal list-inside text-sm text-tc-ash">
            {draft.teaching_notes.map((n, i) => <li key={i}>{n}</li>)}
          </ol>
          {draft.knowledge_matrix && draft.knowledge_matrix.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {draft.knowledge_matrix.map((k) => <span key={k.topic} title={k.summary} className="text-xs px-2 py-1 rounded-lg bg-tc-paper border border-tc-line">{k.topic}</span>)}
            </div>
          )}
        </section>
      )}

      {/* Questions */}
      <section className="rounded-tc-card border border-tc-line bg-tc-paper p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-tc-ink">Câu hỏi ({questions.length}){bossGame ? ` · Boss HP ${weightedHp.toLocaleString('en-US')}` : ''}</h2>
            <p className="text-xs text-tc-ash">
              {typeCounts.map(([t, n]) => `${QUESTION_TYPES[t].icon} ${QUESTION_TYPES[t].nameVi} ×${n}`).join(' · ')}{bossGame ? ' — HP tính theo dạng bài và độ khó (tự luận ×3, đọc hiểu ×2.5, nối cặp ×2…)' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Dạng câu mới" value={newType} onChange={(e) => setNewType(e.target.value as QuestionType)} className="min-h-11 text-base text-tc-ink bg-tc-card border border-tc-line-strong rounded-tc-input px-2 py-1.5">
              {QUESTION_TYPE_IDS.map((t) => <option key={t} value={t}>{QUESTION_TYPES[t].icon} {QUESTION_TYPES[t].nameVi}</option>)}
            </select>
            <button type="button" onClick={addQ} className="text-sm flex items-center gap-1 px-3 py-1.5 rounded-lg border border-tc-line hover:bg-tc-card"><Plus className="w-4 h-4" /> Thêm câu</button>
          </div>
        </div>
        {questions.map((q, i) => (
          <QuestionEditor key={q.id} q={q} index={i} level={draft.settings.level} problem={problems[i]} onChange={(nq) => replaceQ(i, nq)} onRemove={() => removeQ(i)} showHp={bossGame} />
        ))}
      </section>

      <div className="sticky bottom-3 rounded-tc-card border border-tc-line bg-tc-card p-3 flex flex-col sm:flex-row gap-2">
        <TcButton variant="secondary" onClick={onBack}><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Quay lại</TcButton>
        <TcButton onClick={publish} disabled={!canPublish} loading={publishing} loadingLabel="Đang xuất bản…" className="flex-1">
          <Rocket className="w-5 h-5" aria-hidden="true" /> Xuất bản Đấu trường
        </TcButton>
      </div>
      {(problemCount > 0 || questions.length < 2) && (
        <p className="text-sm text-tc-ink flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {questions.length < 2 ? 'Cần ít nhất 2 câu hỏi.' : `${problemCount} câu cần sửa trước khi xuất bản.`}</p>
      )}
      {error && <p role="alert" className="text-sm text-tc-ink flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {error}</p>}
    </div>
  );
}

function PreviewBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 px-3 py-1.5 rounded-tc-button border border-tc-line-strong text-base text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus">
      {children}
    </button>
  );
}
