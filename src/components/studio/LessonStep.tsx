'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import ParticleThinking from '../ParticleThinking';
import { Sparkles, Loader2, Upload, AlertTriangle, X } from 'lucide-react';
import { TcButton } from '../ui/TcButton';
import {
  MAX_DURATION,
  MIN_DURATION,
  LEVELS,
  LEVEL_IDS,
  computeScaling,
  timeLimitFor,
  variantCodes,
  QUESTION_TYPES,
  QUESTION_TYPE_IDS,
  plannedQuestionCount,
  clampQuestionCount,
  MIN_QUESTIONS,
  MAX_QUESTIONS,
  DOC_MAX_CHARS,
  DOCX_MIME,
  extractDocxText,
  isDocx,
  type QuestionType,
} from '../../engine';
import { field, label, type StudioDraft, type StudioSettings } from './types';
import { authFetch } from '../../client/supabaseBrowser';
import PlayPicker from './PlayPicker';
import ScenarioPicker from './ScenarioPicker';
import { choiceOf, defaultPlayChoice, settingsFor, type PlayChoiceId, type PlayPlace } from '../../config/playChoices';
import { canInflateInBrowser, inflateRawBrowser } from '../../client/inflate';

const TEXT_TYPES = ['text/plain', 'text/markdown'];
const INLINE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** Word files are unzipped in the browser and only their text is sent, so they may be bigger. */
const MAX_DOCX_BYTES = 25 * 1024 * 1024;

interface UploadedDoc {
  name: string;
  mimeType: string;
  data?: string;
  text?: string;
  source?: 'docx';
  /** Characters of text read from the file (shown to the tutor). */
  chars?: number;
}

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('Không đọc được tệp.'));
    r.readAsDataURL(file);
  });

async function readFile(file: File): Promise<UploadedDoc> {
  const mimeType = file.type || (file.name.endsWith('.md') ? 'text/markdown' : file.name.endsWith('.txt') ? 'text/plain' : '');
  if (TEXT_TYPES.includes(mimeType)) {
    const text = (await file.text()).slice(0, DOC_MAX_CHARS);
    return { name: file.name, mimeType, text, chars: text.length };
  }
  if (isDocx(file.name, mimeType)) {
    if (canInflateInBrowser()) {
      if (file.size > MAX_DOCX_BYTES) throw new Error('Tệp Word tối đa 25MB.');
      const text = (await extractDocxText(new Uint8Array(await file.arrayBuffer()), inflateRawBrowser)).slice(0, DOC_MAX_CHARS);
      return { name: file.name, mimeType: 'text/plain', text, source: 'docx', chars: text.length };
    }
    // Older browser: let the server unzip it.
    if (file.size > MAX_FILE_BYTES) throw new Error('Trình duyệt này chỉ gửi được tệp Word tối đa 4MB — hãy cập nhật trình duyệt hoặc lưu thành PDF.');
    return { name: file.name, mimeType: DOCX_MIME, data: await toBase64(file) };
  }
  if (/\.doc$/i.test(file.name) || mimeType === 'application/msword') {
    throw new Error('Tệp .doc đời cũ chưa đọc được — mở bằng Word và “Lưu thành” .docx hoặc PDF.');
  }
  if (!INLINE_TYPES.includes(mimeType)) throw new Error('Chỉ hỗ trợ PDF, Word (.docx), ảnh (PNG/JPG/WEBP) hoặc TXT/MD.');
  if (file.size > MAX_FILE_BYTES) throw new Error('Tệp PDF/ảnh tối đa 4MB.');
  return { name: file.name, mimeType, data: await toBase64(file) };
}

export const DEFAULT_SETTINGS: StudioSettings = {
  topic: '',
  tutorName: '',
  classCode: '',
  cefrLevel: '',
  level: 3,
  themes: ['rpg_classic'],
  durationMinutes: 10,
  studentCount: 1,
  teamSize: 1,
  questionTypes: ['mcq'],
  questionCount: 0,
  // Đấu Boss is no longer offered (01/01/2027): a new battle starts on the default game, ở nhà.
  ...settingsFor(defaultPlayChoice(), 'homework'),
};

/** Settings as one of the four choices (an old or switched-off combination is read as what it plays). */
function asChoice(s: StudioSettings, choice: PlayChoiceId, place: PlayPlace): StudioSettings {
  const next = settingsFor(choice, place);
  return { ...s, ...next, themes: ['rpg_classic'], teamSize: 1, scenarioKey: choice === 'fishing' ? s.scenarioKey : undefined };
}

export default function LessonStep({ initial, onGenerated }: { initial: StudioSettings; onGenerated: (d: StudioDraft) => void }) {
  // What the students play (one choice, 05/12/2026); a draft saved with a game that is now hidden,
  // or with Đấu Boss (no longer offered, 01/01/2027), starts on the default game. "Ở nhà / Trên lớp" is kept while switching choices.
  const [picked, setPicked] = useState(() => choiceOf(initial));
  const [s, setS] = useState<StudioSettings>(() => asChoice(initial, picked.choice, picked.place));
  const pick = (choice: PlayChoiceId, place: PlayPlace) => {
    setPicked({ choice, place });
    setS((prev) => asChoice(prev, choice, place));
  };
  const [doc, setDoc] = useState<UploadedDoc | null>(null);
  const [lessonText, setLessonText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const set = <K extends keyof StudioSettings>(k: K, v: StudioSettings[K]) => setS((prev) => ({ ...prev, [k]: v }));
  const plannedCount = s.questionCount ? clampQuestionCount(s.questionCount) : plannedQuestionCount(s.durationMinutes, s.questionTypes);
  // Estimate only: the real Boss HP is weighted by each question's format in step 2.
  const scaling = useMemo(() => computeScaling({ durationMinutes: s.durationMinutes, level: s.level }, plannedCount), [s.durationMinutes, s.level, plannedCount]);
  const avgWeight = s.questionTypes.reduce((n, t) => n + QUESTION_TYPES[t].weight, 0) / Math.max(1, s.questionTypes.length);
  const toggleType = (t: QuestionType) =>
    set('questionTypes', s.questionTypes.includes(t) ? (s.questionTypes.length > 1 ? s.questionTypes.filter((x) => x !== t) : s.questionTypes) : [...s.questionTypes, t]);
  const variants = variantCodes(s.studentCount);
  const canGenerate = !!(s.topic.trim() || doc || lessonText.trim());
  const working = picked.choice === 'boss' ? `AI đang thiết kế Boss & ${scaling.totalQuestions} câu hỏi` : `AI đang soạn ${scaling.totalQuestions} câu hỏi`;

  const onFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    setReading(true);
    try {
      setDoc(await readFile(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGenerate) return;
    setLoading(true);
    setError(null);
    // Pasted lesson text is sent as a text document; an uploaded file takes priority.
    const document = doc ?? (lessonText.trim() ? { name: 'Bài học', mimeType: 'text/plain', text: lessonText } : undefined);
    try {
      const request = {
        draft: true,
        topic: s.topic,
        scenario: s.scenario,
        mode: s.mode,
        themes: s.themes,
        durationMinutes: s.durationMinutes,
        studentCount: s.studentCount,
        teamSize: s.teamSize,
        classCode: s.classCode || undefined,
        cefrLevel: s.cefrLevel || undefined,
        level: s.level,
        questionTypes: s.questionTypes,
        questionCount: s.questionCount || undefined,
        gameMode: s.gameMode ?? undefined,
        scenarioKey: s.scenarioKey,
        examType: 'individual',
        document,
      };
      const res = await authFetch('/api/generate-battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo đấu trường');
      onGenerated({
        settings: s,
        lessonTitle: data.raw_input,
        boss: data.boss,
        teaching_notes: data.teaching_notes ?? [],
        knowledge_matrix: data.knowledge_matrix,
        questions: data.questions,
        provider: data.provider,
        execution_time: data.execution_time,
        attempts: data.attempts ?? [],
        review_topics: data.review_topics ?? [],
        fill: data.fill ?? null,
        document_info: data.document_info ?? null,
        request,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const lockedReason = 'Nhập chủ đề, dán văn bản hoặc tải tệp bài học trước.';
  const boss = picked.choice === 'boss';
  const bossHp = Math.round((scaling.bossHp * avgWeight) / 50) * 50;

  return (
    <form onSubmit={generate} className="space-y-8 px-1 py-2">
      <Section n={1} title="Bài học của bạn" hint="Gõ chủ đề, dán văn bản hoặc tải tệp. Chỉ cần một trong ba.">
        <div className="space-y-5">
          <div>
            <label className={label} htmlFor="topic">Chủ đề bài học</label>
            <input id="topic" value={s.topic} onChange={(e) => set('topic', e.target.value)} placeholder="Ví dụ: Past Simple, Passive Voice, IELTS Writing Task 1…" className={field} />
          </div>
          <div>
            <label className={label} htmlFor="lesson">Dán văn bản bài học (tuỳ chọn)</label>
            <textarea id="lesson" value={lessonText} onChange={(e) => setLessonText(e.target.value.slice(0, DOC_MAX_CHARS))} rows={4} disabled={!!doc} placeholder="Dán nội dung giáo án, đoạn văn, danh sách từ vựng… AI sẽ chỉ ra đề từ nội dung này." className={field} />
          </div>
          <div>
            <span className={label}>Hoặc tải tệp bài giảng</span>
            {doc ? (
              <div className="flex items-center justify-between gap-2 rounded-tc-input border border-tc-line-strong bg-tc-card px-4 py-2 text-base text-tc-ink">
                <span className="min-w-0 truncate">{doc.name}{doc.chars ? <span className="text-tc-ash"> · {doc.chars.toLocaleString('en-US')} ký tự{doc.chars > 32000 ? ' — tài liệu dài, sẽ được chia đoạn' : ''}</span> : null}</span>
                <button type="button" onClick={() => setDoc(null)} aria-label="Bỏ tệp" className="grid min-h-11 min-w-11 place-items-center rounded-tc-button text-tc-ash hover:bg-tc-paper hover:text-tc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-tc-focus"><X className="w-4 h-4" /></button>
              </div>
            ) : (
              <label className="flex min-h-[48px] cursor-pointer flex-wrap items-center justify-center gap-2 rounded-tc-input border border-tc-line-strong bg-tc-card px-4 py-3 text-center text-base text-tc-ash hover:bg-tc-paper hover:text-tc-ink focus-within:outline focus-within:outline-2 focus-within:outline-tc-focus">
                {reading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} PDF · Word (.docx) · Ảnh giáo án (PNG/JPG) · TXT/MD
                <input type="file" accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className={label} htmlFor="tutor">Tên gia sư</label>
              <input id="tutor" value={s.tutorName} onChange={(e) => set('tutorName', e.target.value.slice(0, 60))} placeholder="Hiện trong watermark" className={field} />
            </div>
            <div>
              <label className={label} htmlFor="class">Mã lớp</label>
              <input id="class" value={s.classCode} onChange={(e) => set('classCode', e.target.value)} placeholder="vd: IELTS-K12" className={field} />
            </div>
            <div>
              <label className={label} htmlFor="cefr">Trình độ CEFR</label>
              <select id="cefr" value={s.cefrLevel} onChange={(e) => set('cefrLevel', e.target.value)} className={field}>
                <option value="">Tự động</option>
                {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
          </div>
        </div>
      </Section>

      <Section n={2} title="Trò chơi" hint="Học sinh sẽ chơi gì? Chọn một.">
        <PlayPicker choice={picked.choice} place={picked.place} onChange={pick} />
        {/* Câu cá keeps its story scenarios (stages, characters, subtitles). */}
        <ScenarioPicker game={picked.choice === 'fishing' ? s.gameMode ?? null : null} value={s.scenarioKey} onChange={(id) => set('scenarioKey', id)} />
      </Section>

      <Section n={3} title="Mức độ khó" hint="Dành cho học viên từ 5 tuổi. Càng lên cao câu càng khó, thời gian mỗi câu càng ngắn, bot đua thuyền càng mạnh.">
        {/* One sea hue that climbs (no rainbow); the chosen step is straw with a check mark.
            A phone (< sm) has room for 3 steps a row: two rows of 3; wider, one row of 6. */}
        <div className="grid grid-cols-3 items-end gap-1.5 sm:flex sm:gap-1" role="group" aria-label="Mức độ khó">
          {LEVEL_IDS.map((lv, i) => {
            const on = s.level === lv;
            const stair = { '--stair': `${78 + i * 24}px`, '--stair-sm': `${60 + i * 12}px` } as CSSProperties;
            return (
              <button type="button" key={lv} onClick={() => set('level', lv)} aria-pressed={on} style={stair}
                className={`relative flex h-[var(--stair-sm)] min-h-11 min-w-0 flex-col justify-end rounded-tc-button border px-1.5 py-2 text-left sm:h-[var(--stair)] sm:flex-1 sm:p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${on ? 'border-tc-straw bg-tc-straw text-tc-on-straw' : 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text hover:border-tc-line-strong'}`}>
                <span className="text-sm font-semibold">{LEVELS[lv].cefr}</span>
                <span className="text-sm sm:text-base font-bold leading-tight">{LEVELS[lv].nameVi}</span>
                {on && <span aria-hidden className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-tc-ink text-xs text-tc-paper">✓</span>}
              </button>
            );
          })}
        </div>
        <p className="text-base text-tc-ash mt-3">{s.cefrLevel ? `CEFR bạn chọn: ${s.cefrLevel}.` : `CEFR tự động: ${LEVELS[s.level].cefr}.`}</p>
      </Section>

      <Section n={4} title="Dạng bài">
        <p className={label}>Chọn 1 hoặc trộn nhiều ({s.questionTypes.length} đã chọn)</p>
        <div className="flex flex-wrap gap-2">
          {QUESTION_TYPE_IDS.map((t) => {
            const def = QUESTION_TYPES[t];
            const on = s.questionTypes.includes(t);
            return (
              <button type="button" key={t} onClick={() => toggleType(t)} aria-pressed={on} title={def.blurb} className={`flex min-h-11 items-center gap-2 rounded-tc-chip border px-3 py-2 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${on ? 'border-tc-straw bg-tc-straw text-tc-on-straw' : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'}`}>
                <span aria-hidden>{on ? '✓' : def.icon}</span> {def.nameVi} <span className="font-mono text-sm">×{def.weight}</span>
              </button>
            );
          })}
        </div>
        <p className="text-base text-tc-ash mt-3">Tự luận và Đọc hiểu được AI chấm theo Rubric (gia sư chỉnh ở bước sau). Bài dài hơn nên cùng thời lượng sẽ có ít câu hơn.</p>
      </Section>

      <Section n={5} title="Thời lượng và lớp học">
        <label className={label} htmlFor="duration">Thời lượng: <span className="font-bold">{s.durationMinutes} phút</span></label>
        <input id="duration" type="range" min={MIN_DURATION} max={MAX_DURATION} value={s.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))} className="w-full min-h-11 accent-tc-straw" />
        <label className={`${label} mt-5 block`} htmlFor="qcount">Số câu (để trống = tự tính theo thời lượng)</label>
        <input id="qcount" type="number" inputMode="numeric" min={MIN_QUESTIONS} max={MAX_QUESTIONS} placeholder={`Tự động: ${plannedQuestionCount(s.durationMinutes, s.questionTypes)} câu`} value={s.questionCount || ''} onChange={(e) => set('questionCount', e.target.value === '' ? 0 : Math.min(MAX_QUESTIONS, Math.max(0, Math.round(Number(e.target.value)))))} className={field} />
        <p className="mt-1 text-base text-tc-ash">Mẹo: gõ “20 câu” hoặc “5 trắc nghiệm, 3 điền từ” ngay ở ô chủ đề, hệ thống sẽ tự hiểu.</p>
        {/* One summary line in place of the three number rings. */}
        <p data-studio-summary className="mt-5 rounded-tc-card border border-tc-sea-line bg-tc-sea-surface px-4 py-3 text-base text-tc-sea-text">
          <strong className="font-semibold">{scaling.totalQuestions} câu hỏi</strong>
          {boss && <> · Boss khoảng <strong className="font-semibold">{bossHp} HP</strong></>}
          {' '}· mỗi câu <strong className="font-semibold">{timeLimitFor('easy', s.level)}–{timeLimitFor('hard', s.level)} giây</strong>
        </p>
        <div className="mt-6 grid grid-cols-2 gap-5">
          <div>
            <label className={label} htmlFor="students">Số học sinh</label>
            <input id="students" type="number" min={1} max={200} value={s.studentCount} onChange={(e) => set('studentCount', Math.max(1, Number(e.target.value) || 1))} className={field} />
          </div>
        </div>
        {variants.length > 0 && (
          <p className="mt-4 text-base text-tc-ash">Chống gian lận bật: {variants.length} mã đề ({variants[0]}–{variants[variants.length - 1]}), xáo trộn thứ tự câu hỏi và đáp án.</p>
        )}
      </Section>

      <div className="space-y-3">
        {loading && <ParticleThinking text="Đang soạn bài…" hint={working} />}
        {/* A fixed name (no game name): "AI Generate", "AI Generating" while it runs. */}
        <TcButton type="submit" size="student" className="w-full" loading={loading} loadingLabel="AI Generating" disabled={!canGenerate} aria-describedby={!canGenerate && !loading ? 'generate-locked' : undefined}>
          <Sparkles className="w-5 h-5" aria-hidden="true" /> AI Generate
        </TcButton>
        {!canGenerate && !loading && <p id="generate-locked" className="text-base text-tc-ash">{lockedReason}</p>}
        {error && <p role="alert" className="text-base font-semibold text-tc-ink flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" /> {error}</p>}
      </div>
    </form>
  );
}

/** One step of the form: a small number and the title, a 1px line above (no dashed rail, no big circles). */
function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-tc-line pt-6 first:border-t-0 first:pt-0">
      <h2 className="flex items-center gap-2 text-xl font-bold leading-tight text-tc-ink">
        <span aria-hidden className="inline-grid h-7 min-w-7 place-items-center rounded-tc-chip border border-tc-line-strong px-1.5 text-sm font-semibold text-tc-ash">{n}</span>
        {title}
      </h2>
      {hint && <p className="mt-1 text-base text-tc-ash">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
