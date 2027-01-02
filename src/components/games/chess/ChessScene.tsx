// Cờ vua: cảnh sân đình làng vẽ gốc bằng SVG (PR 3b, G17). Không ảnh ngoài, không lấy từ
// thư mục cảnh có sẵn. Trời chiều, mái ngói cong có đầu đao, hai cột gỗ, nền gạch Bát Tràng, đèn lồng
// đỏ đung đưa (tắt chuyển động khi máy chọn giảm chuyển động: .cv-sway trong CHESS_CSS).
// Cảnh nằm sau cùng (fixed, không bắt bấm); bàn cờ và các thanh nằm giữa cảnh.

const TILE_ROWS = [0, 1, 2, 3, 4];
const BRICK_ROWS = Array.from({ length: 11 }, (_, i) => i);

function Lantern({ x, delay }: { x: number; delay: number }) {
  return (
    <g className="cv-sway" style={{ transformOrigin: `${x}px 214px`, animationDelay: `${delay}s` }}>
      <line x1={x} y1={214} x2={x} y2={236} stroke="#3b2414" strokeWidth={1.5} />
      <rect x={x - 6} y={234} width={12} height={4} rx={1} fill="#d4a017" />
      <ellipse cx={x} cy={252} rx={14} ry={17} fill="#c81e1e" />
      <ellipse cx={x} cy={252} rx={7} ry={17} fill="none" stroke="#f59e0b" strokeWidth={1.2} opacity={0.8} />
      <ellipse cx={x - 4} cy={246} rx={3} ry={6} fill="#fca5a5" opacity={0.55} />
      <rect x={x - 6} y={266} width={12} height={4} rx={1} fill="#d4a017" />
      <path d={`M${x - 3} 270 V282 M${x} 270 V285 M${x + 3} 270 V282`} stroke="#f59e0b" strokeWidth={1.2} />
    </g>
  );
}

export default function ChessScene() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" data-chess-scene>
      <svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
        <defs>
          <linearGradient id="cv-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1e1b4b" />
            <stop offset="0.45" stopColor="#7c2d12" />
            <stop offset="1" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id="cv-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7c3b1e" />
            <stop offset="1" stopColor="#4a2312" />
          </linearGradient>
          <linearGradient id="cv-col" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#5b1f12" />
            <stop offset="0.45" stopColor="#9a3a1f" />
            <stop offset="1" stopColor="#4a170d" />
          </linearGradient>
        </defs>

        {/* Trời chiều và mặt trời lặn sau mái. */}
        <rect width={400} height={420} fill="url(#cv-sky)" />
        <circle cx={300} cy={300} r={46} fill="#fde68a" opacity={0.35} />

        {/* Tường hậu cung. */}
        <rect x={20} y={200} width={360} height={240} fill="#3f1d0e" />
        {[60, 140, 220, 300].map((x) => (
          <rect key={x} x={x} y={250} width={40} height={150} fill="#2a1209" stroke="#6b3a1c" strokeWidth={2} />
        ))}

        {/* Mái ngói cong, đầu đao vểnh hai bên. */}
        <path d="M-10 214 Q40 206 70 160 L330 160 Q360 206 410 214 L410 226 Q360 220 330 200 L70 200 Q40 220 -10 226 Z" fill="#6b2a17" />
        {TILE_ROWS.map((r) => (
          <path
            key={r}
            d={`M${66 - r * 6} ${166 + r * 8} L${334 + r * 6} ${166 + r * 8}`}
            stroke="#8f3b22"
            strokeWidth={3}
            strokeDasharray="6 3"
          />
        ))}
        <path d="M70 160 Q200 140 330 160" fill="none" stroke="#4a1a0c" strokeWidth={6} />
        <path d="M-10 214 Q-14 196 6 190" fill="none" stroke="#4a1a0c" strokeWidth={5} strokeLinecap="round" />
        <path d="M410 214 Q414 196 394 190" fill="none" stroke="#4a1a0c" strokeWidth={5} strokeLinecap="round" />
        {/* Đôi rồng chầu nguyệt trên nóc, vẽ giản lược thành hai đường cong và vầng tròn. */}
        <circle cx={200} cy={136} r={7} fill="#f59e0b" />
        <path d="M150 150 Q170 128 190 140 M250 150 Q230 128 210 140" fill="none" stroke="#4a1a0c" strokeWidth={4} strokeLinecap="round" />

        {/* Hai cột gỗ có chân tảng đá. */}
        {[24, 352].map((x) => (
          <g key={x}>
            <rect x={x} y={214} width={24} height={300} fill="url(#cv-col)" />
            <rect x={x - 4} y={508} width={32} height={14} rx={3} fill="#78716c" />
            <rect x={x - 2} y={226} width={28} height={6} fill="#d4a017" opacity={0.7} />
          </g>
        ))}

        <Lantern x={110} delay={0} />
        <Lantern x={290} delay={0.8} />

        {/* Nền gạch: các hàng gạch nung so le, xa nhỏ gần to. */}
        <rect y={440} width={400} height={360} fill="url(#cv-floor)" />
        {BRICK_ROWS.map((r) => {
          const y = 440 + r * r * 3 + r * 10;
          const h = 6 + r * 3;
          const w = 30 + r * 6;
          const shift = r % 2 ? w / 2 : 0;
          return (
            <g key={r}>
              {Array.from({ length: Math.ceil(400 / w) + 2 }, (_, i) => (
                <rect key={i} x={i * w - shift - w / 2} y={y} width={w - 2} height={h} fill={r % 2 ? '#8b4423' : '#7a3a1d'} stroke="#4a2312" strokeWidth={1} />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
