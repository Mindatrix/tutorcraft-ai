'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowLeft, Bot, Info, Swords, User } from 'lucide-react';
import { FIXTURE_CLASS_CODE } from './fixtures';
import { FIXTURE_CLASS_ROOMS } from './room-data-source';
import { getDuelGameLabel, type RoomStatus } from './room-types';

type FilterTab = 'all' | 'open' | 'finished';

function formatTimeVi(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Chưa rõ';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}

function getStatusMeta(status: RoomStatus): { label: string; cls: string } {
  switch (status) {
    case 'playing':
      return {
        label: 'Đang chơi',
        cls: 'border-[#1B7A43]/40 bg-[#EAF6EE] text-[#14532D]',
      };
    case 'waiting':
    case 'ready':
      return {
        label: 'Chờ sẵn sàng',
        cls: 'border-[#005BB5]/35 bg-[#EEF5FF] text-[#004A94]',
      };
    case 'finished':
      return {
        label: 'Vừa xong',
        cls: 'border-black/20 bg-[#F5F5F7] text-[#3A3A3C]',
      };
    case 'cancelled':
    case 'expired':
      return {
        label: 'Đã hủy',
        cls: 'border-[#B42318]/35 bg-[#FEF2F2] text-[#991B1B]',
      };
  }
}

export default function ClassRoomsView() {
  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredRooms = useMemo(() => {
    if (filter === 'open') {
      return FIXTURE_CLASS_ROOMS.filter(
        (r) =>
          r.status === 'waiting' ||
          r.status === 'ready' ||
          r.status === 'playing',
      );
    }
    if (filter === 'finished') {
      return FIXTURE_CLASS_ROOMS.filter((r) => r.status === 'finished');
    }
    return FIXTURE_CLASS_ROOMS;
  }, [filter]);

  const openCount = FIXTURE_CLASS_ROOMS.filter(
    (r) =>
      r.status === 'waiting' || r.status === 'ready' || r.status === 'playing',
  ).length;
  const finishedCount = FIXTURE_CLASS_ROOMS.filter(
    (r) => r.status === 'finished',
  ).length;

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#1D1D1F] antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white">
        <div className="mx-auto flex min-h-[56px] max-w-[1040px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-black/20 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Thư viện</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-[#005BB5]">
                Gia sư · Phòng 1-1
              </p>
              <p className="truncate text-sm font-bold text-[#1D1D1F]">
                Phòng của lớp {FIXTURE_CLASS_CODE}
              </p>
            </div>
          </div>

          <Link
            href="/flashcard-demo/dau-voi-ban"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#005BB5] px-3.5 text-xs font-bold text-white hover:bg-[#004A94]"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Thử màn Đấu với bạn</span>
            <span className="sm:hidden">Đấu 1-1</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu */}
        <div
          role="status"
          className="flex items-start gap-2.5 border border-[#B45309]/45 bg-[#FFF7E0] px-4 py-3 text-xs font-semibold text-[#1D1D1F] sm:text-sm"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]"
            aria-hidden="true"
          />
          <p className="break-words">
            <strong className="text-[#92400E]">
              Dữ liệu mẫu — chưa nối máy chủ.
            </strong>{' '}
            Bảng hiển thị các phòng 1-1 đang mở và vừa xong của lớp; phòng đấu
            với máy luôn ghi rõ <strong>Bạn Máy (Bot)</strong>.
          </p>
        </div>

        <section className="space-y-4 border border-black/15 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-base font-bold text-[#1D1D1F] sm:text-lg">
              Danh sách phòng 1-1 của lớp ({filteredRooms.length})
            </h1>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', `Tất cả (${FIXTURE_CLASS_ROOMS.length})`],
                  ['open', `Đang mở (${openCount})`],
                  ['finished', `Vừa xong (${finishedCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={`min-h-[44px] rounded-full border px-3.5 text-xs font-bold ${
                    filter === key
                      ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                      : 'border-black/20 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto border border-black/10">
            <table className="w-full min-w-[580px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 bg-[#F5F5F7] text-[#3A3A3C]">
                  <th className="px-3 py-2.5 font-bold">Bài học & Chủ đề</th>
                  <th className="px-3 py-2.5 font-bold">Trò chơi</th>
                  <th className="px-3 py-2.5 font-bold">Hai người chơi</th>
                  <th className="px-3 py-2.5 font-bold">Tỷ số</th>
                  <th className="px-3 py-2.5 font-bold">Trạng thái</th>
                  <th className="px-3 py-2.5 font-bold">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {filteredRooms.map((r) => {
                  const statusMeta = getStatusMeta(r.status);
                  const [p1, p2] = r.players;
                  return (
                    <tr key={r.id} className="bg-white">
                      <td className="px-3 py-3">
                        <span className="block font-bold text-[#1D1D1F]">
                          {r.lessonTitle}
                        </span>
                        <span className="block text-[11px] text-[#515154]">
                          {r.topicName} · {r.questionCount} câu
                        </span>
                      </td>
                      <td className="px-3 py-3 font-semibold text-[#1D1D1F]">
                        {getDuelGameLabel(r.game)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-bold text-[#1D1D1F]">
                            <User className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{p1?.nickname}</span>
                          </span>
                          <span className="text-[#515154]">vs</span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#1D1D1F]">
                            {p2?.isBot ? (
                              <Bot
                                className="h-4 w-4 text-[#005BB5]"
                                aria-hidden="true"
                              />
                            ) : (
                              <User
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {p2?.nickname}
                              {p2?.isBot ? ' (Máy)' : ''}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-bold tabular-nums text-[#1D1D1F]">
                        {p1?.correct ?? 0} – {p2?.correct ?? 0}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-[#515154]">
                        {formatTimeVi(r.finishedAt ?? r.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
