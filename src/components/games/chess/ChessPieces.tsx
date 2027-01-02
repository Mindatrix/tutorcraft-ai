// Cờ vua: 12 quân kiểu Staunton VẼ GỐC bằng SVG cho TutorCraft (G17). Không lấy từ bộ quân nào
// (Chess.com, Lichess, Cburnett…), không chép đường vẽ: mọi hình dưới đây dựng từ các khối hình học
// đơn giản trên viewBox 45 × 45. Viền tối 1,5 để quân trắng vẫn rõ trên ô sáng. Quân trắng nền kem,
// quân đen nền tím than; cả hai có nét sáng bên trong (vệt sáng), quân trắng thêm nét chi tiết nâu
// để đọc rõ ở 44 px. Phân biệt ở 44 px: Mã là đầu ngựa nghiêng; Tượng là mũ nhọn có rãnh chéo;
// Hậu là vương miện 5 hạt tròn; Vua là thân cao có thánh giá.

import type { JSX } from 'react';
import type { ChessPiece } from '../../../engine/chess';

export const CHESS_PIECE_CODES: readonly ChessPiece[] = [
  'K', 'Q', 'R', 'B', 'N', 'P',
  'k', 'q', 'r', 'b', 'n', 'p',
];

interface Palette {
  fill: string;
  stroke: string;
  /** Nét chi tiết bên trong. */
  detail: string;
  /** Vệt sáng bên trong. */
  shine: string;
}

const WHITE: Palette = { fill: '#F7EDD5', stroke: '#1B2233', detail: '#6B5330', shine: '#FFFFFF' };
const BLACK: Palette = { fill: '#22305C', stroke: '#0A0F1F', detail: '#C9D3F2', shine: '#8EA2E0' };

/** Đế chung: bệ dưới và cổ đế. */
function Base({ p }: { p: Palette }) {
  return (
    <>
      <path d="M10 40 H35 V37.2 Q35 35.5 33.3 35.5 H11.7 Q10 35.5 10 37.2 Z" fill={p.fill} />
      <path d="M13 35.5 H32 L30.6 32 H14.4 Z" fill={p.fill} />
      <path d="M12.2 38 H32.8" stroke={p.shine} strokeWidth={0.9} opacity={0.7} fill="none" />
    </>
  );
}

function Pawn({ p }: { p: Palette }) {
  return (
    <>
      <Base p={p} />
      <path d="M16.6 32 C17.6 27.5 19.3 24 20.2 21.6 H24.8 C25.7 24 27.4 27.5 28.4 32 Z" fill={p.fill} />
      <ellipse cx={22.5} cy={20.6} rx={6} ry={1.9} fill={p.fill} />
      <circle cx={22.5} cy={13.6} r={5.4} fill={p.fill} />
      <path d="M19.8 11.4 A3.4 3.4 0 0 1 22.4 10" stroke={p.shine} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <path d="M20.2 25.5 C19.7 27.3 19.2 29 18.9 30.6" stroke={p.shine} strokeWidth={0.9} fill="none" strokeLinecap="round" />
    </>
  );
}

function Rook({ p }: { p: Palette }) {
  return (
    <>
      <Base p={p} />
      <path d="M15.4 18.5 H29.6 L30.6 32 H14.4 Z" fill={p.fill} />
      <path d="M13 9 H17 V12 H20 V9 H25 V12 H28 V9 H32 V16.5 L29.6 18.5 H15.4 L13 16.5 Z" fill={p.fill} />
      <path d="M15.6 16.5 H29.4 M15.6 29.6 H29.4" stroke={p.detail} strokeWidth={1} fill="none" />
      <path d="M17.6 20.6 V28" stroke={p.shine} strokeWidth={1} fill="none" strokeLinecap="round" />
    </>
  );
}

function Knight({ p }: { p: Palette }) {
  return (
    <>
      <Base p={p} />
      <path
        d="M30.4 32 C31.4 25.8 31.8 19.4 29.2 14.4 C27.8 11.6 26.4 10.2 26.6 6.8 L23.8 9.6 C20.4 10.2 16.8 12.8 14.6 16.4 L11 22 C10.2 23.4 11 25.2 12.8 25.2 C14.2 25.2 15.2 24.2 16.6 23.4 L20 22.6 C18.4 26 16 28.8 15.4 32 Z"
        fill={p.fill}
      />
      <circle cx={19.6} cy={15.4} r={1.25} fill={p.stroke} stroke="none" />
      <circle cx={13.1} cy={22.4} r={0.7} fill={p.stroke} stroke="none" />
      <path d="M28 15.2 C29.4 20 29.4 25.8 28.6 30.6" stroke={p.shine} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <path d="M24.6 12 C25.8 13 26.6 14.4 27 16" stroke={p.detail} strokeWidth={1} fill="none" strokeLinecap="round" />
    </>
  );
}

function Bishop({ p }: { p: Palette }) {
  return (
    <>
      <Base p={p} />
      <path d="M16.2 32 L17.4 28 H27.6 L28.8 32 Z" fill={p.fill} />
      <path d="M22.5 10.2 C17 14.2 15.4 19.2 16.4 23 C17.2 26.2 19.8 27.6 22.5 27.6 C25.2 27.6 27.8 26.2 28.6 23 C29.6 19.2 28 14.2 22.5 10.2 Z" fill={p.fill} />
      <circle cx={22.5} cy={7.6} r={2.3} fill={p.fill} />
      <path d="M25.2 14.4 L20.4 20.4" stroke={p.detail} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <path d="M18.6 19 C18.4 21 18.8 22.8 19.8 24.2" stroke={p.shine} strokeWidth={1} fill="none" strokeLinecap="round" />
    </>
  );
}

function Queen({ p }: { p: Palette }) {
  const tips: Array<[number, number]> = [[11, 13.6], [16.6, 10.6], [22.5, 9.4], [28.4, 10.6], [34, 13.6]];
  return (
    <>
      <Base p={p} />
      <path d="M14.4 32 L15.4 28.4 H29.6 L30.6 32 Z" fill={p.fill} />
      <path
        d="M11 14 L15.4 28.4 H29.6 L34 14 L28.8 22 L28.4 11 L25.4 21.4 L22.5 9.8 L19.6 21.4 L16.6 11 L16.2 22 Z"
        fill={p.fill}
      />
      {tips.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={2} fill={p.fill} />
      ))}
      <path d="M16.6 26 H28.4" stroke={p.detail} strokeWidth={1} fill="none" />
      <path d="M17.2 24 L16 19.6" stroke={p.shine} strokeWidth={0.9} fill="none" strokeLinecap="round" />
    </>
  );
}

function King({ p }: { p: Palette }) {
  return (
    <>
      <Base p={p} />
      <path d="M14.4 32 L15.4 28.4 H29.6 L30.6 32 Z" fill={p.fill} />
      <path d="M22.5 13 C28 13 32 14.8 31 18.4 L29.6 28.4 H15.4 L14 18.4 C13 14.8 17 13 22.5 13 Z" fill={p.fill} />
      <path d="M21.2 3.4 H23.8 V6.2 H26.6 V8.8 H23.8 V13 H21.2 V8.8 H18.4 V6.2 H21.2 Z" fill={p.fill} />
      <path d="M15 19.6 H30 M15.6 25.6 H29.4" stroke={p.detail} strokeWidth={1} fill="none" />
      <path d="M17.6 21.4 L18 24" stroke={p.shine} strokeWidth={1} fill="none" strokeLinecap="round" />
    </>
  );
}

const SHAPES: Record<string, (props: { p: Palette }) => JSX.Element> = {
  p: Pawn,
  r: Rook,
  n: Knight,
  b: Bishop,
  q: Queen,
  k: King,
};

/** Một quân cờ SVG vẽ gốc. `size` là cạnh (px). */
export function ChessPieceSvg({
  piece,
  size = 44,
  title,
}: {
  piece: ChessPiece;
  size?: number;
  /** Nhãn đọc; bỏ trống thì hình chỉ để trang trí (aria-hidden). */
  title?: string;
}) {
  const p = piece === piece.toUpperCase() ? WHITE : BLACK;
  const Shape = SHAPES[piece.toLowerCase()];
  return (
    <svg
      viewBox="0 0 45 45"
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      data-piece={piece}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <g stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        <Shape p={p} />
      </g>
    </svg>
  );
}
