'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '../../client/supabaseBrowser';
import TutorGate from '../auth/TutorGate';
import TutorShell from './TutorShell';
import PrintCards from './PrintCards';
import { assignLessonHref, classRoomHref, homeReportHref } from './classLinks';
import type { NewPin, PublicClass, PublicStudent } from '../../server/studentAccounts';
import type { StudentResults } from '../../server/studentLink';

// "Lớp của tôi" (step A 07/12, step B 08/12/2026): the tutor's classes and students. A PIN is in the
// server's answer once and shown here once (cards to print, or one PIN with a copy button): it is
// never stored in clear, so it cannot be shown again later. Button labels are quoted by the help
// panel (helpData.ts); a test checks they still exist here.

export default function MyClassesPage() {
  return <TutorGate>{({ email, signOut }) => <MyClasses email={email} signOut={signOut} />}</TutorGate>;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await authFetch(url, init ? { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } } : undefined);
  } catch {
    throw new Error('Mất kết nối. Kiểm tra mạng rồi thử lại.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Có lỗi, thử lại nhé.');
  return body as T;
}
const post = <T,>(url: string, body: unknown = {}) => call<T>(url, { method: 'POST', body: JSON.stringify(body) });

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const time = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dateTime = (ms: number) => `${time(ms)}, ${new Date(ms).toLocaleDateString('vi-VN')}`;

/** The status line under a student's name. */
export function studentStatus(s: PublicStudent): { text: string; locked: boolean } {
  if (s.lockedForever) return { text: 'Đang khoá: chờ thầy/cô mở khoá', locked: true };
  if (s.lockedUntil) return { text: `Đang khoá đến ${time(s.lockedUntil)}`, locked: true };
  if (!s.lastLoginAt) return { text: 'Chưa đăng nhập lần nào', locked: false };
  return { text: `Đăng nhập lần cuối ${dateTime(s.lastLoginAt)}`, locked: false };
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ok'; classes: PublicClass[] };
type Cards = { title: string; cls: PublicClass; pins: NewPin[] };

function MyClasses({ email, signOut }: { email: string; signOut: () => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [cards, setCards] = useState<Cards | null>(null);

  useEffect(() => {
    let off = false;
    call<{ classes: PublicClass[] }>('/api/classes')
      .then((b) => !off && setLoad({ state: 'ok', classes: b.classes }))
      .catch((e: Error) => !off && setLoad({ state: 'error', message: e.message }));
    return () => {
      off = true;
    };
  }, [attempt]);

  const replace = (c: PublicClass) => setLoad((l) => (l.state === 'ok' ? { state: 'ok', classes: l.classes.map((x) => (x.id === c.id ? c : x)) } : l));

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Hãy đặt tên cho lớp.');
    setBusy(true);
    setError(null);
    try {
      const b = await post<{ class: PublicClass }>('/api/classes', { name: name.trim() });
      setLoad((l) => (l.state === 'ok' ? { state: 'ok', classes: [b.class, ...l.classes] } : l));
      setOpen(b.class.id);
      setName('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const active = load.state === 'ok' ? load.classes.filter((c) => c.archivedAt === null) : [];
  const archived = load.state === 'ok' ? load.classes.filter((c) => c.archivedAt !== null) : [];

  const classItem = (c: PublicClass) => (
    <li key={c.id} className={`border-l-4 bg-slate-900/70 ${open === c.id ? 'border-amber-300' : c.archivedAt ? 'border-slate-700' : 'border-slate-600'}`}>
      <button type="button" onClick={() => setOpen((o) => (o === c.id ? null : c.id))} aria-expanded={open === c.id} className="flex w-full min-h-14 items-center justify-between gap-3 p-4 text-left sm:px-5">
        <span className="min-w-0">
          <span className="block text-lg font-extrabold text-white break-words">{c.name}</span>
          <span className="block text-sm text-slate-400">
            Mã lớp <span className="font-mono font-black tracking-[0.2em] text-amber-300">{c.code}</span>
            {c.archivedAt ? ' · đã lưu trữ' : ''}
          </span>
        </span>
        <span aria-hidden className="shrink-0 text-sm font-bold text-slate-300">{open === c.id ? 'Thu gọn ▲' : 'Mở ▼'}</span>
      </button>
      {open === c.id && <ClassPanel cls={c} onClass={replace} onCards={setCards} />}
    </li>
  );

  return (
    <TutorShell kicker="TutorCraft AI · Gia sư" title="Lớp của tôi" email={email} signOut={signOut} current="classes">
      <form onSubmit={create} className="border-l-4 border-amber-300 bg-slate-900/70 p-4 sm:p-5 space-y-2" aria-label="Tạo lớp mới">
        <label htmlFor="class-name" className="block text-sm font-bold text-amber-200">Tạo lớp mới</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="class-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value.slice(0, 60));
              setError(null);
            }}
            placeholder="VD: Tiếng Anh lớp 5A"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
          />
          <button type="submit" disabled={busy} className="tc-sticker !py-2 !px-5 text-sm disabled:opacity-60">{busy ? 'Đang tạo…' : 'Tạo lớp'}</button>
        </div>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      </form>

      {load.state === 'loading' && <p className="text-slate-400" aria-busy>Đang tải…</p>}
      {load.state === 'error' && (
        <div role="alert" className="border-l-4 border-rose-400 bg-rose-500/10 p-4 space-y-2">
          <p className="text-rose-200">{load.message}</p>
          <button type="button" onClick={() => { setLoad({ state: 'loading' }); setAttempt((a) => a + 1); }} className="tc-sticker !py-2 !px-4 text-sm">Thử lại</button>
        </div>
      )}
      {load.state === 'ok' && active.length === 0 && (
        <p className="border-l-4 border-slate-500 bg-white/[0.04] p-5 text-slate-300">Chưa có lớp nào đang dùng. Tạo một lớp, rồi thêm tên gọi của học sinh để có PIN cho các em.</p>
      )}
      {active.length > 0 && <ul className="space-y-3" aria-label="Lớp đang dùng">{active.map(classItem)}</ul>}

      {archived.length > 0 && (
        <section aria-label="Lớp đã lưu trữ" className="space-y-3">
          <button type="button" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived} className="min-h-11 text-sm font-bold text-slate-300 underline hover:text-white">
            Lớp đã lưu trữ ({archived.length}) {showArchived ? '▲' : '▼'}
          </button>
          {showArchived && <ul className="space-y-3">{archived.map(classItem)}</ul>}
        </section>
      )}

      {cards && <PrintCards title={cards.title} className={cards.cls.name} classCode={cards.cls.code} pins={cards.pins} onClose={() => setCards(null)} />}
    </TutorShell>
  );
}

/** A button that asks once more before doing something hard to undo. */
function ConfirmButton({ label, confirm, onConfirm, disabled, danger = false }: { label: string; confirm: string; onConfirm: () => void; disabled?: boolean; danger?: boolean }) {
  const [sure, setSure] = useState(false);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (!sure) return setSure(true);
        setSure(false);
        onConfirm();
      }}
      onBlur={() => setSure(false)}
      className={`min-h-11 rounded-lg px-3 text-sm font-bold disabled:opacity-60 ${sure ? 'bg-rose-400 text-slate-950' : danger ? 'border border-rose-400/60 text-rose-200 hover:border-rose-300' : 'border border-slate-500 text-slate-100 hover:border-amber-300'}`}
    >
      {sure ? confirm : label}
    </button>
  );
}

/** An on/off switch with its label (role="switch", 44px tall). */
function Switch({ label, hint, on, disabled, onChange }: { label: string; hint: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-slate-600 px-3 py-2 text-left hover:border-amber-300 disabled:opacity-60"
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold text-slate-100">{label}</span>
        <span className="block text-xs text-slate-300">{hint}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-xs font-bold text-slate-200">{on ? 'Bật' : 'Tắt'}</span>
        <span aria-hidden className={`relative h-6 w-11 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-slate-600'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </span>
      </span>
    </button>
  );
}

/** N3b: the class's links, as buttons (≥ 44 px), set apart from the actions by their amber border. */
const goLink =
  'inline-flex min-h-11 items-center rounded-lg border-2 border-amber-300 px-4 text-base font-bold text-amber-200 hover:bg-amber-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300';
const plain = 'min-h-11 rounded-lg border border-slate-500 px-3 text-sm font-bold text-slate-100 hover:border-amber-300 disabled:opacity-60';

function ClassPanel({ cls, onClass, onCards }: { cls: PublicClass; onClass: (c: PublicClass) => void; onCards: (c: Cards) => void }) {
  const [students, setStudents] = useState<PublicStudent[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [names, setNames] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [onePin, setOnePin] = useState<NewPin | null>(null);
  const archived = cls.archivedAt !== null;

  const base = `/api/classes/${encodeURIComponent(cls.id)}`;
  const reload = useCallback(async () => {
    try {
      const b = await call<{ students: PublicStudent[] }>(`${base}/students`);
      setStudents(b.students);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [base]);

  useEffect(() => {
    let off = false;
    call<{ students: PublicStudent[] }>(`${base}/students`)
      .then((b) => !off && setStudents(b.students))
      .catch((e: Error) => !off && setLoadError(e.message));
    return () => {
      off = true;
    };
  }, [base]);

  /** Runs one action: busy while it runs, its error shown, the list reloaded after. */
  const act = async (f: () => Promise<void>, reloadAfter = true) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await f();
      if (reloadAfter) await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!names.trim()) return setError('Nhập ít nhất một tên gọi, mỗi dòng một em.');
    void act(async () => {
      const b = await post<{ added: NewPin[] }>(`${base}/students`, { names });
      setNames('');
      onCards({ title: 'Thẻ đăng nhập (học sinh mới)', cls, pins: b.added });
    });
  };

  const classAction = (action: 'new-code' | 'archive' | 'restore', done: string) =>
    act(async () => {
      const b = await post<{ class: PublicClass }>(base, { action });
      onClass(b.class);
      setNote(done);
    }, false);

  /**
   * The class's two switches for students (S1): "Luyện ở nhà" and the name list at sign-in. Before
   * the server's database is updated for them, the server says it is busy: the tutor gets a plain
   * explanation instead.
   */
  const setting = (action: 'home-practice' | 'roster', on: boolean) =>
    act(async () => {
      try {
        if (action === 'home-practice') {
          const b = await post<{ homePracticeEnabled: boolean }>(base, { action, enabled: on });
          onClass({ ...cls, homePracticeEnabled: b.homePracticeEnabled });
          setNote(b.homePracticeEnabled ? 'Đã bật Luyện ở nhà cho lớp.' : 'Đã tắt Luyện ở nhà cho lớp.');
        } else {
          const b = await post<{ class: PublicClass }>(base, { action, visible: on });
          onClass(b.class);
          setNote(b.class.rosterVisible ? 'Học sinh chọn tên từ danh sách khi đăng nhập.' : 'Học sinh tự gõ tên khi đăng nhập.');
        }
      } catch (e) {
        throw new Error(`Chưa đổi được cài đặt này (${(e as Error).message}). Nếu vẫn lỗi, có thể máy chủ chưa được cập nhật cho tính năng mới.`);
      }
    }, false);

  const studentAction = (s: PublicStudent, action: 'reset-pin' | 'unlock' | 'sign-out', done?: string) =>
    act(async () => {
      const b = await post<{ pin?: NewPin }>(`${base}/students/${encodeURIComponent(s.id)}`, { action });
      if (b.pin) setOnePin(b.pin);
      if (done) setNote(done);
      setMenu(null);
    });

  return (
    <div className="space-y-4 border-t border-white/10 p-4 sm:px-5">
      {archived ? (
        <p className="border-l-4 border-slate-500 bg-white/[0.04] p-3 text-sm text-slate-300">Lớp đã lưu trữ: học sinh không đăng nhập được. Khôi phục để dùng lại.</p>
      ) : (
        <p className="text-sm text-slate-300">
          Học sinh vào <span className="font-mono text-white">/student/login</span>, nhập mã lớp <span className="font-mono font-bold text-amber-300">{cls.code}</span>, tên gọi và PIN.
        </p>
      )}

      {/* N3b: where this class's lessons, room and results are (an archived class gets no new lesson). */}
      <nav className="flex flex-wrap gap-2" aria-label={`Đi tới bài và kết quả của lớp ${cls.name}`}>
        {!archived && (
          <Link href={assignLessonHref(cls.id)} className={goLink} data-class-link="assign">
            Giao bài
          </Link>
        )}
        <Link href={classRoomHref()} className={goLink} data-class-link="room">
          Phòng của lớp
        </Link>
        <Link href={homeReportHref(cls.id)} className={goLink} data-class-link="report">
          Xem kết quả
        </Link>
      </nav>

      <div className="flex flex-wrap gap-2" aria-label="Thao tác với lớp">
        <button type="button" disabled={busy} className={plain} onClick={async () => setNote((await copy(cls.code)) ? `Đã chép mã lớp ${cls.code}.` : 'Chưa chép được, hãy chép tay.')}>
          Sao chép mã lớp
        </button>
        {!archived && <ConfirmButton disabled={busy} label="Đổi mã lớp" confirm="Bấm lần nữa: mã cũ hết dùng" onConfirm={() => classAction('new-code', 'Đã đổi mã lớp. Gửi mã mới cho học sinh.')} />}
        {!archived && (
          <ConfirmButton
            disabled={busy || !students?.length}
            label="Cấp lại PIN cả lớp"
            confirm="Bấm lần nữa: mọi PIN cũ hết dùng"
            onConfirm={() =>
              act(async () => {
                const b = await post<{ pins: NewPin[] }>(`${base}/pins`);
                onCards({ title: 'Thẻ đăng nhập (PIN mới cả lớp)', cls, pins: b.pins });
              })
            }
          />
        )}
        {archived ? (
          <button type="button" disabled={busy} className={plain} onClick={() => classAction('restore', 'Đã khôi phục lớp.')}>Khôi phục lớp</button>
        ) : (
          <ConfirmButton danger disabled={busy} label="Lưu trữ lớp" confirm="Bấm lần nữa: học sinh không vào được" onConfirm={() => classAction('archive', 'Đã lưu trữ lớp.')} />
        )}
      </div>

      {!archived && (
        <div className="space-y-2" role="group" aria-label="Cài đặt cho học sinh của lớp">
          <Switch
            label="Luyện ở nhà"
            hint="Học sinh luyện lại các bài đã học trên máy ở nhà."
            on={cls.homePracticeEnabled !== false}
            disabled={busy}
            onChange={(v) => setting('home-practice', v)}
          />
          <Switch
            label="Cho học sinh chọn tên từ danh sách"
            hint="Tắt thì học sinh tự gõ tên khi đăng nhập."
            on={cls.rosterVisible !== false}
            disabled={busy}
            onChange={(v) => setting('roster', v)}
          />
        </div>
      )}

      {note && <p role="status" className="text-sm font-bold text-emerald-300">{note}</p>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}

      {onePin && (
        <section role="status" aria-label="PIN mới" className="rounded-lg border-2 border-amber-300 bg-amber-300/10 p-4 space-y-3">
          <p className="font-bold text-amber-200">PIN mới của {onePin.nickname} chỉ hiện một lần. Ghi lại rồi đưa riêng cho em.</p>
          <p className="font-mono text-3xl font-black tracking-[0.3em] text-amber-300">{onePin.pin}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={plain} onClick={async () => setNote((await copy(onePin.pin)) ? 'Đã chép PIN. Đừng dán vào nhóm chung nhé.' : 'Chưa chép được, hãy ghi tay.')}>
              Sao chép PIN
            </button>
            <button type="button" onClick={() => setOnePin(null)} className="tc-sticker !py-2 !px-4 text-sm">Đã ghi xong</button>
          </div>
        </section>
      )}

      {loadError && <p role="alert" className="text-sm text-rose-300">{loadError}</p>}
      {students === null && !loadError && <p className="text-sm text-slate-400" aria-busy>Đang tải học sinh…</p>}
      {students && students.length === 0 && <p className="text-sm text-slate-400">Lớp chưa có học sinh.</p>}
      {students && students.length > 0 && (
        <ul className="divide-y divide-white/10" aria-label={`Học sinh lớp ${cls.name}`}>
          {students.map((s) => (
            <StudentRowView
              key={s.id}
              s={s}
              open={menu === s.id}
              busy={busy}
              onMenu={() => setMenu((m) => (m === s.id ? null : s.id))}
              onResetPin={() => studentAction(s, 'reset-pin')}
              onUnlock={() => studentAction(s, 'unlock', `Đã mở khoá cho ${s.nickname}.`)}
              onSignOut={() => studentAction(s, 'sign-out', `${s.nickname} đã được đăng xuất trên mọi thiết bị.`)}
              onRename={(n) =>
                act(async () => {
                  await post(`${base}/students/${encodeURIComponent(s.id)}`, { action: 'rename', name: n });
                  setNote(`Đã đổi tên thành “${n.trim()}”.`);
                  setMenu(null);
                })
              }
              onDelete={() =>
                act(async () => {
                  await call(`${base}/students/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
                  setNote(`Đã xoá ${s.nickname} khỏi lớp.`);
                  setMenu(null);
                })
              }
            />
          ))}
        </ul>
      )}

      {students && students.length > 0 && <ClassResults base={base} />}

      {!archived && (
        <form onSubmit={add} className="space-y-2" aria-label="Thêm học sinh">
          <label htmlFor={`names-${cls.id}`} className="block text-sm font-bold text-amber-200">Thêm học sinh</label>
          <p className="text-xs text-slate-400">Mỗi dòng một tên gọi (biệt danh). Không nhập họ tên đầy đủ hay thông tin khác của em. Hai tên giống nhau khi bỏ dấu (An, Ân) cần thêm chữ, ví dụ “An B”.</p>
          <textarea
            id={`names-${cls.id}`}
            value={names}
            onChange={(e) => {
              setNames(e.target.value.slice(0, 3000));
              setError(null);
            }}
            rows={4}
            placeholder={'Minh Anh\nBống\nTùng B'}
            className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
          />
          <button type="submit" disabled={busy} className="tc-sticker !py-2 !px-5 text-sm disabled:opacity-60">{busy ? 'Đang làm…' : 'Thêm và tạo PIN'}</button>
        </form>
      )}
    </div>
  );
}

function StudentRowView(props: {
  s: PublicStudent;
  open: boolean;
  busy: boolean;
  onMenu: () => void;
  onResetPin: () => void;
  onUnlock: () => void;
  onSignOut: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const { s, open, busy } = props;
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(s.nickname);
  const status = studentStatus(s);
  const menuId = `menu-${s.id}`;
  return (
    <li className="py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="font-bold text-white break-words">{s.nickname}</span>
          <span className={`block text-xs ${status.locked ? 'font-bold text-rose-300' : 'text-slate-400'}`}>{status.text}</span>
        </span>
        <button type="button" onClick={props.onMenu} aria-expanded={open} aria-controls={menuId} aria-label={`Thao tác với ${s.nickname}`} className="min-h-11 min-w-11 shrink-0 rounded-lg border border-slate-500 px-3 text-lg font-black text-slate-100 hover:border-amber-300">
          ⋯
        </button>
      </div>
      {open && (
        <div id={menuId} className="mt-2 flex flex-wrap gap-2 rounded-lg bg-white/[0.04] p-2">
          {renaming ? (
            <form
              className="flex w-full flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                props.onRename(newName);
                setRenaming(false);
              }}
            >
              <label htmlFor={`rename-${s.id}`} className="sr-only">Tên gọi mới</label>
              <input id={`rename-${s.id}`} value={newName} onChange={(e) => setNewName(e.target.value.slice(0, 24))} autoComplete="off" className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 text-white focus:border-amber-300 focus:outline-none" />
              <button type="submit" disabled={busy} className="tc-sticker !py-2 !px-4 text-sm">Lưu tên</button>
              <button type="button" onClick={() => setRenaming(false)} className={plain}>Huỷ</button>
            </form>
          ) : (
            <>
              <ConfirmButton disabled={busy} label="Cấp lại PIN" confirm="Bấm lần nữa: PIN cũ hết dùng" onConfirm={props.onResetPin} />
              {status.locked && <button type="button" disabled={busy} onClick={props.onUnlock} className={plain}>Mở khoá</button>}
              <ConfirmButton disabled={busy} label="Đăng xuất mọi thiết bị" confirm="Bấm lần nữa để đăng xuất" onConfirm={props.onSignOut} />
              <button type="button" disabled={busy} onClick={() => { setNewName(s.nickname); setRenaming(true); }} className={plain}>Đổi tên</button>
              <ConfirmButton danger disabled={busy} label="Xoá học sinh" confirm={`Bấm lần nữa để xoá ${s.nickname}`} onConfirm={props.onDelete} />
            </>
          )}
        </div>
      )}
    </li>
  );
}

const percent = (r: { correct: number; answered: number }) => (r.answered > 0 ? `${Math.round((100 * r.correct) / r.answered)}%` : '–');

/**
 * Kết quả trận (feat/student-match-link, 08/12/2026): each student's class-match results kept under
 * their account. Loaded when the tutor asks (one read), not with the class.
 */
function ClassResults({ base }: { base: string }) {
  const [results, setResults] = useState<StudentResults[] | null>(null);
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const b = await call<{ students: StudentResults[] }>(`${base}/results`);
      setResults(b.students);
      setShown(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-label="Kết quả trận theo học sinh" className="space-y-2 border-t border-white/10 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={loading} aria-expanded={shown} onClick={() => (shown ? setShown(false) : void load())} className={plain}>
          {loading ? 'Đang tải kết quả…' : shown ? 'Ẩn kết quả trận' : 'Xem kết quả trận'}
        </button>
        {shown && (
          <button type="button" disabled={loading} onClick={() => void load()} className={plain}>
            Tải lại
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {shown && results && (
        <>
          <p className="text-xs text-slate-400">Chỉ tính trận lớp em chơi khi đã đăng nhập bằng mã lớp, tên gọi và PIN. Trận chơi khi chưa đăng nhập không có ở đây.</p>
          <ul className="divide-y divide-white/10" aria-label="Kết quả từng học sinh">
            {results.map((r) => (
              <li key={r.studentId} className="py-2" data-student-result={r.studentId}>
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="font-bold text-white break-words">{r.nickname}</span>
                    <span className="block text-xs text-slate-400">
                      {r.played === 0
                        ? 'Chưa có trận nào khi đăng nhập'
                        : `${r.played} trận · đúng ${r.correct}/${r.answered} (${percent(r)}) · gần nhất ${dateTime(r.lastAt!)}`}
                    </span>
                  </span>
                  {r.played > 0 && (
                    <button
                      type="button"
                      onClick={() => setDetail((d) => (d === r.studentId ? null : r.studentId))}
                      aria-expanded={detail === r.studentId}
                      aria-label={`Các trận gần đây của ${r.nickname}`}
                      className="min-h-11 shrink-0 rounded-lg border border-slate-500 px-3 text-sm font-bold text-slate-100 hover:border-amber-300"
                    >
                      {detail === r.studentId ? '▲' : '▼'}
                    </button>
                  )}
                </div>
                {detail === r.studentId && (
                  <ol className="mt-2 space-y-1 rounded-lg bg-white/[0.04] p-2 text-sm text-slate-200">
                    {r.recent.map((g, i) => (
                      <li key={`${g.battleId}-${g.at}-${i}`} className="flex flex-wrap justify-between gap-x-3">
                        <span className="min-w-0 break-words">{g.topic || 'Đấu trường'}</span>
                        <span className="text-slate-400">
                          {g.correct}/{g.answered} ({percent(g)}) · {dateTime(g.at)}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
