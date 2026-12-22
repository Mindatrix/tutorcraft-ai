'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CODE_LENGTH, normalizeBattleCode } from '../engine/code';
import { tcButtonClasses } from './ui/TcButton';

/**
 * The match code box, on the theme tokens everywhere (Góc học sinh 22/12, trang bìa 23/12, and
 * /student/play since the old paper ticket and dark variants went, 23/12/2026). `themed` is kept
 * so the call sites read as before. `attached` joins the box and the button into one control;
 * `secondary` draws the button as an outline one (one straw button per block).
 */
export default function JoinForm({ attached = false, secondary = false }: { themed?: boolean; attached?: boolean; secondary?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeBattleCode(value);
    if (!code) {
      setError(`Mã gồm ${CODE_LENGTH} ký tự chữ và số.`);
      return;
    }
    router.push(`/student/play?code=${code}`);
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="join-code" className="sr-only">Mã Đấu trường</label>
      <div className={attached ? 'flex' : 'flex gap-2'}>
        <input
          id="join-code"
          value={value}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase().slice(0, CODE_LENGTH + 2));
            setError(null);
          }}
          placeholder="VD: K7Q2XM"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          className={`flex-1 min-w-0 px-4 py-3.5 text-center text-xl font-mono font-black tracking-[0.3em] placeholder:tracking-normal placeholder:font-sans placeholder:text-base focus:outline-none min-h-12 ${attached ? 'rounded-l-tc-input rounded-r-none' : 'rounded-tc-input'} border border-tc-line-strong bg-tc-card text-tc-ink placeholder:text-tc-ash focus-visible:outline-2 focus-visible:outline-tc-focus`}
        />
        <button type="submit" className={tcButtonClasses({ size: 'student', variant: secondary ? 'secondary' : 'primary', className: attached ? 'rounded-l-none -ml-px' : undefined })}>Vào trận</button>
      </div>
      {error && <p role="alert" className="text-base font-semibold text-tc-danger">{error}</p>}
    </form>
  );
}
