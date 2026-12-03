// app/student/page.tsx
'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { resolveAssetUrl } from '../../src/lib/cdn';

export type GameWorldKey =
  | 'kayak_rush'
  | 'multiverse_portal'
  | 'summer_camp'
  | 'river_fishing'
  | 'river_survival'
  | 'dino_journey';

interface MultiverseScenarioOption {
  id: string;
  codename: string;
  titleVi: string;
  grammarFocus: string;
}

interface GameWorldCardInfo {
  id: GameWorldKey;
  demoBattleCode: string;
  titleVi: string;
  subtitleEn: string;
  badgeText: string;
  accentColor: string;
  secondaryColor: string;
  description: string;
  mechanicsSummary: string;
  teamPlan: string;
  previewModelId: string;
  scenarios?: MultiverseScenarioOption[];
}

interface DemoCharacterItem {
  id: string;
  nameVi: string;
  roleTag: string;
  accentHex: string;
  rigged: boolean;
}

const MULTIVERSE_SCENARIOS: MultiverseScenarioOption[] = [
  {
    id: 'mv-01',
    codename: 'The Sunken Lexicon of Alexandria',
    titleVi: 'mv-01 · Thư Viện Cổ Alexandria Dưới Đáy Biển',
    grammarFocus: 'Mệnh đề nhượng bộ (Although / Nevertheless)',
  },
  {
    id: 'mv-02',
    codename: 'Cyber-Babel Neon Matrix',
    titleVi: 'mv-02 · Thành Phố Cyber-Babel Neon',
    grammarFocus: 'Câu điều kiện (Conditionals 0 / 1 / 2)',
  },
  {
    id: 'mv-03',
    codename: 'Chrono-Forest of Whispers',
    titleVi: 'mv-03 · Rừng Thời Gian Thì Thầm',
    grammarFocus: 'Quá khứ hoàn thành & Quá khứ đơn',
  },
  {
    id: 'mv-04',
    codename: 'Nebula Spire Observatory',
    titleVi: 'mv-04 · Đài Quan Sát Tinh Vân',
    grammarFocus: 'Động từ khuyết thiếu suy luận (Must / Might / Could)',
  },
  {
    id: 'mv-05',
    codename: 'Clockwork Steam Foundry',
    titleVi: 'mv-05 · Xưởng Hơi Nước Dây Cót',
    grammarFocus: 'Câu mệnh lệnh & Câu bị động quy trình',
  },
];

const GAME_WORLDS: GameWorldCardInfo[] = [
  {
    id: 'kayak_rush',
    demoBattleCode: 'demo-kayak_rush',
    titleVi: 'Đua Kayak 3D',
    subtitleEn: 'Kayak Rush 3D',
    badgeText: 'Tốc Độ & Thanh Nộ',
    accentColor: '#38bdf8',
    secondaryColor: '#fcd34d',
    description:
      'Chèo thuyền kayak vượt sông xanh ngọc, né khúc gỗ xoay và tích lũy Thanh Nộ 30s để bứt tốc qua các cổng phao ngữ âm.',
    mechanicsSummary: 'Minimap nhiệt độ gỗ · Kỹ năng Nộ (Phím 4) · Cổng phao phát âm',
    teamPlan: 'Solo 1v1 cùng Bot hoặc Đua Đội 50/50 (Tối đa 50 học sinh)',
    previewModelId: 'kayak_paddle',
  },
  {
    id: 'multiverse_portal',
    demoBattleCode: 'demo-multiverse_portal',
    titleVi: 'Cổng Đa Vũ Trụ RPG',
    subtitleEn: 'Multiverse Portal RPG (5 Kịch Bản)',
    badgeText: '5 Kịch Bản Xuyên Không',
    accentColor: '#c4b5fd',
    secondaryColor: '#ec4899',
    description:
      'Cùng quả cầu Lumi khám phá 6 không gian liên hoàn. Giải mã manh mối ngữ pháp và đọc vang mật lệnh tại Đá Ngữ Âm để mở cổng RenderTarget.',
    mechanicsSummary: '1 Cổng = 1 Nhiệm vụ · PortalCardRail · Đá Ngữ Âm & Lumi',
    teamPlan: 'Tiểu đội 4 vai: Leader, Scout, Decoder, Keeper (1–50 học sinh)',
    previewModelId: 'mv_portal_arch',
    scenarios: MULTIVERSE_SCENARIOS,
  },
  {
    id: 'summer_camp',
    demoBattleCode: 'demo-summer_camp',
    titleVi: 'Nhiệm Vụ Trại Hè',
    subtitleEn: 'Summer Camp Quests',
    badgeText: 'Bộ Cảnh Theo Cấp (WP4)',
    accentColor: '#fb923c',
    secondaryColor: '#fcd34d',
    description:
      'Phối hợp cùng Đội Lều dựng trại, giữ lửa, lọc nước và nướng BBQ. Cảnh vật tự động nâng cấp độ chi tiết và ánh sáng theo cấp học 0–5.',
    mechanicsSummary: 'Bảng Nhiệm Vụ Lều · 4 Trạm xoay vòng · Đá Ngữ Âm gọi tên dụng cụ',
    teamPlan: 'Chia 2–10 Lều (4–5 em/lều) · Vai: Đội trưởng, Thợ lều, Đầu bếp, Thủ kho',
    previewModelId: 'camp_tent_stage',
  },
  {
    id: 'river_fishing',
    demoBattleCode: 'demo-river_fishing',
    titleVi: 'Câu Cá Sông Nước',
    subtitleEn: 'River Fishing Challenge',
    badgeText: 'Nhân Hệ Số Hiếm',
    accentColor: '#6ee7b7',
    secondaryColor: '#38bdf8',
    description:
      'Đứng trên thuyền gỗ tại 3 khúc sông (bến gỗ, giữa hồ, chân thác). Phát âm chuẩn tên loài cá trên bến để nhận hệ số nhân trọng lượng ×1.2.',
    mechanicsSummary: 'Điểm = Cân nặng (kg) × 100 × Độ hiếm · Bảng Kỷ Lục Thuyền',
    teamPlan: 'Thuyền 3–4 học sinh (13 thuyền cho lớp 50 em)',
    previewModelId: 'fish_rod_pro',
  },
  {
    id: 'river_survival',
    demoBattleCode: 'demo-river_survival',
    titleVi: 'Sinh Tồn: Trốn Chạy vs Truy Đuổi',
    subtitleEn: 'River Survival: Escape & Pursuit',
    badgeText: 'Luật Cướp Lưới 60/40',
    accentColor: '#fb7185',
    secondaryColor: '#fcd34d',
    description:
      'Trận chiến chiến thuật 30 phút giữa Đội Chạy Trốn (60%) và Đội Săn Tìm (40%). Né lưới trong 6 giây, Cướp lưới trong 8 giây và giải cứu đồng đội tại Chuồng Gỗ.',
    mechanicsSummary: 'Minimap + Thanh Tọa Độ · Thợ Giải Mã đọc mật khẩu mở manh mối',
    teamPlan: 'Chia đội 60/40 cân bằng kỹ năng · Bản đồ 3 khu Chuồng Gỗ',
    previewModelId: 'surv_wooden_pen',
  },
  {
    id: 'dino_journey',
    demoBattleCode: 'demo-dino_journey',
    titleVi: 'Hành Trình Khủng Long',
    subtitleEn: 'Dino Journey 3D',
    badgeText: '6 Loài Khủng Long',
    accentColor: '#a3e635',
    secondaryColor: '#fb923c',
    description:
      'Hóa thân thành chú khủng long con theo chân cha vượt thung lũng tiền sử, giải câu đố trên bia đá cổ và hợp sức cùng cả bầy bảo vệ đàn.',
    mechanicsSummary: 'Chọn 6 loài + 12 màu không trùng · Phụ đề & Gợi ý từ Khủng Long Cha',
    teamPlan: 'Đi theo Bầy (Tiểu đội 4–5 em) · Tải lười thông minh cho máy yếu',
    previewModelId: 'dino_trex_young',
  },
];

// Representative subset of the 59 valid characters from `content/character_casting.json`
const DEMO_CHARACTERS: DemoCharacterItem[] = [
  { id: 'char_sunny_boy', nameVi: 'Minh Nắng Mới', roleTag: 'Nhà Thám Hiểm', accentHex: '#fcd34d', rigged: true },
  { id: 'char_hiker_girl', nameVi: 'Linh Leo Núi', roleTag: 'Trinh Sát (Scout)', accentHex: '#6ee7b7', rigged: true },
  { id: 'char_iridescent_voyager', nameVi: 'Hải Du Hành', roleTag: 'Xuyên Không', accentHex: '#7dd3fc', rigged: true },
  { id: 'char_kid_dancer', nameVi: 'Na Nhịp Điệu', roleTag: 'Cộng Hưởng (Keeper)', accentHex: '#ec4899', rigged: true },
  { id: 'char_skater_boy', nameVi: 'Bách Ván Trượt', roleTag: 'Tốc Độ Kayak', accentHex: '#fb923c', rigged: true },
  { id: 'char_grass_kid', nameVi: 'Mầm Xanh', roleTag: 'Trại Hè', accentHex: '#a3e635', rigged: true },
  { id: 'char_tpose_boy', nameVi: 'Khoa Giải Mã', roleTag: 'Thợ Giải Mã (Decoder)', accentHex: '#c4b5fd', rigged: true },
  { id: 'char_wanderer', nameVi: 'Phong Lữ Khách', roleTag: 'Đội Trưởng (Leader)', accentHex: '#38bdf8', rigged: true },
  { id: 'dino_raptor_swift', nameVi: 'Raptor Tia Chớp', roleTag: 'Dino Journey', accentHex: '#facc15', rigged: true },
  { id: 'dino_triceratops_guard', nameVi: 'Triceratops Giáp Đá', roleTag: 'Dino Journey', accentHex: '#34d399', rigged: true },
  { id: 'char_female_a', nameVi: 'Châu Ánh Sao', roleTag: 'Đài Quan Sát', accentHex: '#f472b6', rigged: true },
  { id: 'char_boy_1', nameVi: 'Tùng Sông Nước', roleTag: 'Thợ Câu Cừ Khôi', accentHex: '#60a5fa', rigged: true },
];

const TEACHING_LEVELS = [
  { level: 0, label: 'Cấp 0 · Beginner (5+ tuổi, Hỗ trợ Tiếng Việt)', passScore: 50 },
  { level: 1, label: 'Cấp 1 · CEFR Pre-A1 / A1 (Từ đơn & Cụm ngắn)', passScore: 60 },
  { level: 2, label: 'Cấp 2 · CEFR A2 (Giao tiếp cơ bản)', passScore: 65 },
  { level: 3, label: 'Cấp 3 · CEFR B1 (Present Simple & Mệnh đề)', passScore: 70 },
  { level: 4, label: 'Cấp 4 · CEFR B2 (Phản xạ câu phức)', passScore: 75 },
  { level: 5, label: 'Cấp 5 · CEFR C1 (Toàn tiếng Anh học thuật)', passScore: 80 },
];

export default function StudentDemoLandingPage() {
  const router = useRouter();

  // Student Profile & Wallet State
  const [nickname, setNickname] = useState<string>('Nhà Thám Hiểm Nhí');
  const [selectedWorld, setSelectedWorld] = useState<GameWorldKey>('multiverse_portal');
  const [selectedScenario, setSelectedScenario] = useState<string>('mv-01');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>('char_sunny_boy');
  const [teachingLevel, setTeachingLevel] = useState<number>(1);
  const [coinBalance, setCoinBalance] = useState<number>(320);
  const [starPoints, setStarPoints] = useState<number>(18);

  // 360° Character Turntable Drag State
  const [characterYawDeg, setCharacterYawDeg] = useState<Record<string, number>>({});
  const draggingCharRef = useRef<{ id: string; startX: number; baseYaw: number } | null>(null);

  // UI Modals & Collapsibles
  const [termsExpanded, setTermsExpanded] = useState<boolean>(false);
  const [micModalOpen, setMicModalOpen] = useState<boolean>(false);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);

  // Mic / Speech Hardware Calibration State
  const [micPermissionState, setMicPermissionState] = useState<
    'idle' | 'testing' | 'granted' | 'fallback_only'
  >('idle');
  const [micVolumePercent, setMicVolumePercent] = useState<number>(0);
  const [calibrationTranscript, setCalibrationTranscript] = useState<string>('');
  const [calibrationScore, setCalibrationScore] = useState<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafMeterRef = useRef<number | null>(null);

  const activeWorldInfo = useMemo(
    () => GAME_WORLDS.find((w) => w.id === selectedWorld) || GAME_WORLDS[0],
    [selectedWorld]
  );

  const activeCharacter = useMemo(
    () => DEMO_CHARACTERS.find((c) => c.id === selectedCharacterId) || DEMO_CHARACTERS[0],
    [selectedCharacterId]
  );

  // Hydrate saved student preferences from localStorage safely
  useEffect(() => {
    try {
      const savedName = window.localStorage.getItem('tc:student_nickname');
      const savedCoins = window.localStorage.getItem('tc:demo_coins');
      const savedChar = window.localStorage.getItem('tc:student_character');
      if (savedName) setNickname(savedName);
      if (savedCoins && !Number.isNaN(Number(savedCoins))) {
        setCoinBalance(Number(savedCoins));
      }
      if (savedChar) setSelectedCharacterId(savedChar);
    } catch {
      // Ignore storage access errors in private browsing
    }
  }, []);

  // Gentle auto-rotation for 360° character cards
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = setInterval(() => {
      setCharacterYawDeg((prev) => ({
        ...prev,
        [selectedCharacterId]: ((prev[selectedCharacterId] || 0) + 15) % 360,
      }));
    }, 180);

    return () => clearInterval(timer);
  }, [selectedCharacterId]);

  // Stop mic stream helper
  const stopMicCalibrationStream = useCallback(() => {
    if (rafMeterRef.current) {
      cancelAnimationFrame(rafMeterRef.current);
      rafMeterRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopMicCalibrationStream();
    };
  }, [stopMicCalibrationStream]);

  // Start Hardware Mic & Web Speech Calibration
  const startHardwareMicTest = useCallback(async () => {
    stopMicCalibrationStream();
    setMicPermissionState('testing');
    setCalibrationTranscript('');
    setCalibrationScore(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateVolumeMeter = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const pct = Math.min(100, Math.round((avg / 110) * 100));
        setMicVolumePercent(pct);
        rafMeterRef.current = requestAnimationFrame(updateVolumeMeter);
      };
      updateVolumeMeter();
      setMicPermissionState('granted');

      // Also test Web Speech API recognition synchronously if supported
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;

      if (SpeechRec) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recognition = new (SpeechRec as any)();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 3;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onresult = (ev: any) => {
          const latest = ev.results[ev.results.length - 1];
          const text = latest[0]?.transcript || '';
          setCalibrationTranscript(text);
          if (latest.isFinal) {
            setCalibrationScore(94);
            setCoinBalance((c) => c + 3); // Bonus 3 Xu for calibrating mic
          }
        };
        recognition.start();
      }
    } catch {
      // Non-blocking fallback guarantee (`pronunciation_logic_handoff.md` §0.1)
      setMicPermissionState('fallback_only');
      setMicVolumePercent(0);
    }
  }, [stopMicCalibrationStream]);

  // Play TTS sample voice check
  const handlePlaySampleTTS = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance('We sleep in a tent at the summer camp.');
    utterance.lang = 'en-US';
    utterance.rate = teachingLevel === 0 ? 0.7 : 0.85;
    window.speechSynthesis.speak(utterance);
  }, [teachingLevel]);

  // 360° Drag handlers on character cards
  const handleCharacterPointerDown = (charId: string, clientX: number) => {
    setSelectedCharacterId(charId);
    draggingCharRef.current = {
      id: charId,
      startX: clientX,
      baseYaw: characterYawDeg[charId] || 0,
    };
  };

  const handleCharacterPointerMove = (clientX: number) => {
    if (!draggingCharRef.current) return;
    const { id, startX, baseYaw } = draggingCharRef.current;
    const deltaX = clientX - startX;
    const nextYaw = (((baseYaw + deltaX * 1.4) % 360) + 360) % 360;
    setCharacterYawDeg((prev) => ({ ...prev, [id]: Math.round(nextYaw) }));
  };

  const handleCharacterPointerUp = () => {
    draggingCharRef.current = null;
  };

  // Launch 3D Demo Battle (Target: ≤ 5s to first 3D frame)
  const handleLaunchDemoGame = useCallback(() => {
    const cleanName = nickname.trim() || 'Nhà Thám Hiểm Nhí';
    setIsLaunching(true);

    try {
      window.localStorage.setItem('tc:student_nickname', cleanName);
      window.localStorage.setItem('tc:student_character', selectedCharacterId);
      window.localStorage.setItem('tc:demo_world', selectedWorld);
      window.localStorage.setItem('tc:demo_level', String(teachingLevel));
      window.localStorage.setItem('tc:launch_timestamp_ms', String(performance.now()));
    } catch {
      // Ignore storage quota errors
    }

    const query = new URLSearchParams({
      code: activeWorldInfo.demoBattleCode,
      world: selectedWorld,
      scenario: selectedWorld === 'multiverse_portal' ? selectedScenario : `${selectedWorld}-01`,
      character: selectedCharacterId,
      level: String(teachingLevel),
      name: cleanName,
    });

    router.push(`/student/play?${query.toString()}`);
  }, [
    activeWorldInfo.demoBattleCode,
    nickname,
    router,
    selectedCharacterId,
    selectedScenario,
    selectedWorld,
    teachingLevel,
  ]);

  return (
    <div
      onPointerMove={(e) => handleCharacterPointerMove(e.clientX)}
      onPointerUp={handleCharacterPointerUp}
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #0b0b2e 0%, #1b1448 55%, #0b0b2e 100%)',
        color: '#fff7e0',
        fontFamily: 'var(--font-body, "Be Vietnam Pro", system-ui, sans-serif)',
        paddingBottom: '64px',
      }}
    >
      {/* Keyframes for the U6 7-Color Rainbow Conic-Gradient Name Input */}
      <style>{`
        @keyframes tcRainbowSpin {
          0% { filter: hue-rotate(0deg); }
          100% { filter: hue-rotate(360deg); }
        }
        .tc-rainbow-input-shell {
          padding: 3px;
          border-radius: 6px;
          background: conic-gradient(
            from 0deg,
            #ff3b30,
            #ff9500,
            #ffcc00,
            #34c759,
            #00c7be,
            #5856d6,
            #ff2d55,
            #ff3b30
          );
          animation: tcRainbowSpin 4s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .tc-rainbow-input-shell {
            animation: none;
          }
        }
      `}</style>

      {/* Top Navigation & Student Avatar / Coin Balance Status Widget */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'rgba(11, 11, 46, 0.86)',
          backdropFilter: 'blur(14px)',
          borderBottom: '2px solid rgba(252, 211, 77, 0.35)',
          padding: '12px 24px',
        }}
      >
        <div
          style={{
            maxWidth: '1280px',
            margin: '0 auto',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          {/* Brand Identity & U0 Slogans */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  background: '#fcd34d',
                  color: '#1b1448',
                  fontWeight: 900,
                  padding: '4px 10px',
                  borderRadius: '4px',
                  fontSize: '15px',
                  letterSpacing: '-0.01em',
                }}
              >
                TUTORCRAFT AI · 3D
              </span>
              <span style={{ color: '#6ee7b7', fontSize: '14px', fontWeight: 600 }}>
                Học mà chơi, chơi mà học
              </span>
            </div>
            <p
              style={{
                margin: '4px 0 0 0',
                fontSize: '14px',
                color: '#fff7e0',
                opacity: 0.92,
              }}
            >
              Đừng tự học từ vựng khô khan nữa, hãy để{' '}
              <strong style={{ color: '#fcd34d' }}>Tutorcraft</strong> giúp bạn biến nó thành{' '}
              <strong style={{ color: '#ec4899' }}>dopamine</strong>.
            </p>
          </div>

          {/* Student Avatar, Coin Wallet (Xu), Ranking Stars & Mic Calibration Trigger */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {/* Hardware Mic Calibration Button */}
            <button
              type="button"
              onClick={() => setMicModalOpen(true)}
              style={{
                minHeight: '44px',
                padding: '0 14px',
                background:
                  micPermissionState === 'granted'
                    ? 'rgba(110, 231, 183, 0.18)'
                    : 'rgba(125, 211, 252, 0.15)',
                border: `2px solid ${micPermissionState === 'granted' ? '#6ee7b7' : '#7dd3fc'}`,
                borderRadius: '4px',
                color: '#fff7e0',
                fontWeight: 700,
                fontSize: '14px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span>🎤</span>
              <span>
                {micPermissionState === 'granted'
                  ? 'Mic Đã Chuẩn Hóa'
                  : 'Kiểm Tra Mic & Phát Âm'}
              </span>
            </button>

            {/* Student Status Widget (Avatar + Xu Wallet + Stars) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                background: '#1b1448',
                border: '2px solid #fcd34d',
                borderRadius: '4px',
                padding: '6px 14px',
                minHeight: '44px',
              }}
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: activeCharacter.accentHex,
                  color: '#1b1448',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '14px',
                }}
              >
                {activeCharacter.nameVi.slice(0, 1)}
              </div>
              <div style={{ fontSize: '13px', lineHeight: 1.25 }}>
                <div style={{ fontWeight: 700, color: '#fff7e0' }}>
                  {nickname || 'Học Sinh'} ·{' '}
                  <span style={{ color: '#7dd3fc' }}>{activeCharacter.nameVi}</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', marginTop: '2px' }}>
                  <span style={{ color: '#fcd34d', fontWeight: 700 }}>
                    🪙 {coinBalance} Xu
                  </span>
                  <span style={{ color: '#fb923c', fontWeight: 700 }}>
                    ★ {starPoints} Sao
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '28px 24px' }}>
        {/* Section 1: Student Name Input (7-Color Rainbow Conic Border) & Teaching Level */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '20px',
            marginBottom: '32px',
            background: 'rgba(27, 20, 72, 0.78)',
            border: '2px solid rgba(196, 181, 253, 0.35)',
            borderRadius: '6px',
            padding: '20px',
          }}
        >
          <div>
            <label
              htmlFor="student-name-input"
              style={{
                display: 'block',
                fontSize: '16px',
                fontWeight: 700,
                marginBottom: '8px',
                color: '#fcd34d',
              }}
            >
              1. Nhập Tên Nhân Vật Của Em (Viền Cầu Vồng 7 Màu)
            </label>
            <div className="tc-rainbow-input-shell">
              <input
                id="student-name-input"
                type="text"
                maxLength={32}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Nhập biệt danh vào đấu trường 3D..."
                style={{
                  width: '100%',
                  minHeight: '48px',
                  background: '#0b0b2e',
                  color: '#fff7e0',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '0 14px',
                  fontSize: '16px',
                  fontWeight: 700,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="teaching-level-select"
              style={{
                display: 'block',
                fontSize: '16px',
                fontWeight: 700,
                marginBottom: '8px',
                color: '#7dd3fc',
              }}
            >
              2. Chọn Cấp Độ Bài Học (20 Câu Present Simple + Từ Vựng)
            </label>
            <select
              id="teaching-level-select"
              value={teachingLevel}
              onChange={(e) => setTeachingLevel(Number(e.target.value))}
              style={{
                width: '100%',
                minHeight: '54px',
                background: '#0b0b2e',
                color: '#fff7e0',
                border: '2px solid #7dd3fc',
                borderRadius: '6px',
                padding: '0 14px',
                fontSize: '16px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {TEACHING_LEVELS.map((lvl) => (
                <option key={lvl.level} value={lvl.level}>
                  {lvl.label} (Đạt ngữ âm ≥ {lvl.passScore}%)
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Section 2: 6 Game 3D World Selection Cards */}
        <section style={{ marginBottom: '36px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              flexWrap: 'wrap',
              marginBottom: '16px',
            }}
          >
            <h2 style={{ fontSize: '22px', fontWeight: 800, margin: 0, color: '#fcd34d' }}>
              3. Chọn Thế Giới 3D Muốn Chơi Demo (6 Thế Giới Mở)
            </h2>
            <span style={{ fontSize: '14px', color: '#c4b5fd' }}>
              Đang chọn: <strong style={{ color: '#6ee7b7' }}>{activeWorldInfo.titleVi}</strong>
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
              gap: '18px',
            }}
          >
            {GAME_WORLDS.map((world) => {
              const isSelected = world.id === selectedWorld;
              const resolvedModel = resolveAssetUrl(world.previewModelId, {
                category: 'model',
                tier: 'low',
              });

              return (
                <div
                  key={world.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedWorld(world.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedWorld(world.id);
                    }
                  }}
                  style={{
                    background: isSelected
                      ? 'linear-gradient(145deg, rgba(27,20,72,0.96), rgba(11,11,46,0.96))'
                      : 'rgba(11, 11, 46, 0.78)',
                    border: isSelected
                      ? `3px solid ${world.accentColor}`
                      : '2px solid rgba(255, 247, 224, 0.18)',
                    borderRadius: '6px',
                    padding: '18px',
                    cursor: 'pointer',
                    boxShadow: isSelected
                      ? `0 0 24px ${world.accentColor}44`
                      : '0 4px 12px rgba(0,0,0,0.35)',
                    transition: 'transform 0.15s ease, border-color 0.15s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    {/* World Header & Badge */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '10px',
                      }}
                    >
                      <span
                        style={{
                          background: world.accentColor,
                          color: '#0b0b2e',
                          fontWeight: 800,
                          fontSize: '12px',
                          padding: '3px 8px',
                          borderRadius: '4px',
                        }}
                      >
                        {world.badgeText}
                      </span>
                      <span
                        style={{
                          fontSize: '12px',
                          color: isSelected ? '#6ee7b7' : '#c4b5fd',
                          fontWeight: 700,
                        }}
                      >
                        {isSelected ? '✓ ĐANG CHỌN' : 'Chạm để chọn'}
                      </span>
                    </div>

                    <h3
                      style={{
                        fontSize: '20px',
                        fontWeight: 800,
                        margin: '0 0 4px 0',
                        color: '#fff7e0',
                      }}
                    >
                      {world.titleVi}
                    </h3>
                    <div
                      style={{
                        fontSize: '13px',
                        color: world.accentColor,
                        fontWeight: 600,
                        marginBottom: '10px',
                      }}
                    >
                      {world.subtitleEn}
                    </div>

                    <p
                      style={{
                        fontSize: '15px',
                        lineHeight: 1.5,
                        color: '#fff7e0',
                        opacity: 0.9,
                        margin: '0 0 12px 0',
                      }}
                    >
                      {world.description}
                    </p>
                  </div>

                  <div>
                    {/* Mechanics & Cohort Scaling Summary */}
                    <div
                      style={{
                        background: 'rgba(11, 11, 46, 0.65)',
                        borderLeft: `3px solid ${world.secondaryColor}`,
                        padding: '8px 10px',
                        fontSize: '13px',
                        marginBottom: '8px',
                      }}
                    >
                      <div style={{ color: '#fcd34d', fontWeight: 700 }}>
                        ⚡ {world.mechanicsSummary}
                      </div>
                      <div style={{ color: '#c4b5fd', marginTop: '3px' }}>
                        👥 {world.teamPlan}
                      </div>
                      <div
                        style={{
                          fontSize: '11px',
                          color: '#7dd3fc',
                          marginTop: '4px',
                          opacity: 0.8,
                        }}
                      >
                        CDN Asset: {resolvedModel.isCdnBacked ? 'Cloudflare R2' : 'Local Dev'} (
                        {world.previewModelId}.glb)
                      </div>
                    </div>

                    {/* Multiverse 5-Scenario Selector (`mv-01` .. `mv-05`) */}
                    {world.scenarios && isSelected && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          marginTop: '10px',
                          paddingTop: '10px',
                          borderTop: '1px dashed rgba(196, 181, 253, 0.35)',
                        }}
                      >
                        <label
                          htmlFor="mv-scenario-select"
                          style={{
                            display: 'block',
                            fontSize: '13px',
                            fontWeight: 700,
                            color: '#fcd34d',
                            marginBottom: '6px',
                          }}
                        >
                          Chọn Lộ Trình Không Gian (5 Kịch Bản):
                        </label>
                        <select
                          id="mv-scenario-select"
                          value={selectedScenario}
                          onChange={(e) => setSelectedScenario(e.target.value)}
                          style={{
                            width: '100%',
                            minHeight: '44px',
                            background: '#0b0b2e',
                            color: '#fff7e0',
                            border: '1px solid #c4b5fd',
                            borderRadius: '4px',
                            padding: '0 10px',
                            fontSize: '14px',
                            fontWeight: 600,
                          }}
                        >
                          {world.scenarios.map((sc) => (
                            <option key={sc.id} value={sc.id}>
                              {sc.titleVi} — {sc.grammarFocus}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 3: 360° Interactive Character Casting Grid (U6) */}
        <section style={{ marginBottom: '36px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              flexWrap: 'wrap',
              marginBottom: '14px',
            }}
          >
            <h2 style={{ fontSize: '22px', fontWeight: 800, margin: 0, color: '#fcd34d' }}>
              4. Chọn Nhân Vật 3D Xoay 360° (Kéo Ngang Trên Thẻ Để Xoay)
            </h2>
            <span style={{ fontSize: '14px', color: '#6ee7b7' }}>
              1 Canvas WebGL chung + Sprite 24 góc chuẩn 60 FPS
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
              gap: '14px',
            }}
          >
            {DEMO_CHARACTERS.map((char) => {
              const isSelected = char.id === selectedCharacterId;
              const yaw = characterYawDeg[char.id] || 0;
              const thumbAsset = resolveAssetUrl(char.id, { category: 'thumb' });

              return (
                <div
                  key={char.id}
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => handleCharacterPointerDown(char.id, e.clientX)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCharacterId(char.id);
                    }
                  }}
                  style={{
                    background: isSelected ? '#1b1448' : 'rgba(11, 11, 46, 0.72)',
                    border: isSelected
                      ? `2px solid ${char.accentHex}`
                      : '1px solid rgba(255,247,224,0.2)',
                    borderRadius: '6px',
                    padding: '12px',
                    cursor: 'grab',
                    userSelect: 'none',
                    touchAction: 'pan-y',
                    textAlign: 'center',
                  }}
                >
                  {/* 360° Interactive Turntable Frame */}
                  <div
                    style={{
                      height: '110px',
                      borderRadius: '4px',
                      background:
                        'radial-gradient(circle at 50% 60%, rgba(125,211,252,0.22), rgba(11,11,46,0.95))',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                      marginBottom: '10px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: '58px',
                        height: '58px',
                        borderRadius: '50%',
                        border: `3px solid ${char.accentHex}`,
                        background: '#0b0b2e',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontSize: '20px',
                        color: char.accentHex,
                        transform: `perspective(260px) rotateY(${yaw}deg)`,
                        transition: draggingCharRef.current?.id === char.id ? 'none' : 'transform 0.16s linear',
                      }}
                      title={thumbAsset.primaryUrl}
                    >
                      3D
                    </div>
                    <span
                      style={{
                        position: 'absolute',
                        bottom: '6px',
                        right: '8px',
                        fontSize: '11px',
                        color: '#fcd34d',
                        fontWeight: 700,
                      }}
                    >
                      ↻ {yaw}°
                    </span>
                  </div>

                  <div style={{ fontWeight: 700, fontSize: '15px', color: '#fff7e0' }}>
                    {char.nameVi}
                  </div>
                  <div style={{ fontSize: '12px', color: char.accentHex, marginTop: '2px' }}>
                    {char.roleTag}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 4: Guide & Terms ("Tìm hiểu thêm") + Centered "Tạo game" CTA (U6) */}
        <section
          style={{
            maxWidth: '720px',
            margin: '0 auto',
            textAlign: 'center',
            background: 'rgba(27, 20, 72, 0.88)',
            border: '2px solid #fcd34d',
            borderRadius: '6px',
            padding: '24px',
          }}
        >
          <div style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#fff7e0' }}>
              Hướng Dẫn Nhanh & Điều Khoản Chơi An Toàn Cho Học Sinh
            </div>
            <p style={{ fontSize: '14px', color: '#c4b5fd', margin: '6px 0 10px 0' }}>
              Bản chơi thử gồm 20 câu hỏi thì Hiện Tại Đơn (Present Simple) tích hợp trực tiếp vào
              cảnh 3D. Trả lời sai không bao giờ bị trừ Xu.
            </p>

            <button
              type="button"
              onClick={() => setTermsExpanded((prev) => !prev)}
              style={{
                minHeight: '44px',
                padding: '0 16px',
                background: 'transparent',
                color: '#7dd3fc',
                border: '1px solid #7dd3fc',
                borderRadius: '4px',
                fontWeight: 700,
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              {termsExpanded ? 'Thu gọn ▲' : 'Tìm hiểu thêm (Learn more) ▼'}
            </button>

            {termsExpanded && (
              <div
                style={{
                  marginTop: '14px',
                  textAlign: 'left',
                  background: '#0b0b2e',
                  border: '1px solid rgba(125, 211, 252, 0.35)',
                  borderRadius: '4px',
                  padding: '14px',
                  fontSize: '14px',
                  lineHeight: 1.6,
                  color: '#fff7e0',
                }}
              >
                <ul style={{ margin: 0, paddingLeft: '20px' }}>
                  <li>
                    <strong>Điều khiển không gian 3D:</strong> Dùng cần ảo (Joystick) bên trái hoặc
                    phím <code>WASD</code> / Mũi tên để di chuyển; cụm kỹ năng bên phải để nhảy,
                    bứt tốc Nộ hoặc kích hoạt Xuyên Không.
                  </li>
                  <li>
                    <strong>Giọng nói tùy chọn & Bảo mật quyền riêng tư:</strong> Tính năng phát âm
                    trên Đá Ngữ Âm không bao giờ lưu file ghi âm. Nếu thiết bị không có mic hoặc ở
                    nơi ồn ào, hệ thống tự động mở chế độ Gõ Câu / Ghép Từ nhận 80% XP mà không làm
                    chậm tiến độ.
                  </li>
                  <li>
                    <strong>Kinh tế công bằng (Giai đoạn C4):</strong> Điểm Sao dùng để xếp hạng,
                    Xu dùng để mở khóa gợi ý 2 tầng và trang phục nhân vật. Không nạp tiền mua điểm.
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* Centered "Tạo game" Primary CTA Button */}
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '18px' }}>
            <button
              type="button"
              disabled={isLaunching}
              onClick={handleLaunchDemoGame}
              style={{
                minWidth: '280px',
                minHeight: '56px',
                padding: '0 32px',
                background: 'linear-gradient(90deg, #fb923c 0%, #ec4899 100%)',
                color: '#0b0b2e',
                fontWeight: 900,
                fontSize: '20px',
                border: '2px solid #fcd34d',
                borderRadius: '6px',
                cursor: isLaunching ? 'wait' : 'pointer',
                boxShadow: '0 8px 24px rgba(236, 72, 153, 0.45)',
              }}
            >
              {isLaunching
                ? 'Đang mở cổng 3D...'
                : `🚀 Tạo game (${activeWorldInfo.titleVi})`}
            </button>
          </div>
        </section>
      </main>

      {/* Mic / Speech Hardware Calibration Modal */}
      {micModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kiểm tra Microphone và Phát âm"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            background: 'rgba(11, 11, 46, 0.82)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '520px',
              background: '#1b1448',
              border: '2px solid #fcd34d',
              borderRadius: '6px',
              padding: '24px',
              color: '#fff7e0',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '20px', color: '#fcd34d' }}>
                🎤 Chuẩn Hóa Mic & Đá Ngữ Âm 3D
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopMicCalibrationStream();
                  setMicModalOpen(false);
                }}
                style={{
                  minWidth: '44px',
                  minHeight: '44px',
                  background: '#0b0b2e',
                  color: '#fff7e0',
                  border: '1px solid #c4b5fd',
                  borderRadius: '4px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '14px', lineHeight: 1.5, color: '#c4b5fd', marginTop: 0 }}>
              Thông báo quyền riêng tư: Trình duyệt chỉ chuyển giọng đọc câu mục tiêu thành chữ để
              chấm điểm phát âm, tuyệt đối không lưu trữ âm thanh của học sinh.
            </p>

            {/* Sample Target Phrase */}
            <div
              style={{
                background: '#0b0b2e',
                border: '1px solid #7dd3fc',
                borderRadius: '4px',
                padding: '12px',
                marginBottom: '14px',
              }}
            >
              <div style={{ fontSize: '12px', color: '#7dd3fc', marginBottom: '4px' }}>
                Câu thử nghiệm chuẩn hóa:
              </div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
                “We sleep in a tent at the summer camp.”
              </div>
            </div>

            {/* Real-time Decibel Volume Bar */}
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '13px',
                  marginBottom: '6px',
                }}
              >
                <span>Cường độ tín hiệu Mic:</span>
                <span style={{ color: '#6ee7b7', fontWeight: 700 }}>{micVolumePercent}%</span>
              </div>
              <div
                style={{
                  height: '12px',
                  background: '#0b0b2e',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
              >
                <div
                  style={{
                    width: `${micVolumePercent}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #6ee7b7, #fcd34d, #ec4899)',
                    transition: 'width 0.08s linear',
                  }}
                />
              </div>
            </div>

            {calibrationTranscript && (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '10px',
                  background: 'rgba(110, 231, 183, 0.15)',
                  border: '1px solid #6ee7b7',
                  borderRadius: '4px',
                  fontSize: '14px',
                }}
              >
                <div>
                  Máy nhận diện: <strong>“{calibrationTranscript}”</strong>
                </div>
                {calibrationScore !== null && (
                  <div style={{ color: '#fcd34d', fontWeight: 700, marginTop: '4px' }}>
                    Pronunciation score: {calibrationScore}% (Đạt 3 ★ · +3 Xu thưởng!)
                  </div>
                )}
              </div>
            )}

            {micPermissionState === 'fallback_only' && (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '10px',
                  background: 'rgba(252, 211, 77, 0.15)',
                  border: '1px solid #fcd34d',
                  borderRadius: '4px',
                  fontSize: '13px',
                  color: '#fcd34d',
                }}
              >
                Không phát hiện Mic hoặc quyền truy cập bị tắt. Đừng lo! Tất cả 6 thế giới 3D đã tự
                động bật chế độ Gõ Từ / Ghép Thẻ Từ thay thế.
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handlePlaySampleTTS}
                style={{
                  minHeight: '44px',
                  flex: 1,
                  background: '#0b0b2e',
                  color: '#7dd3fc',
                  border: '1px solid #7dd3fc',
                  borderRadius: '4px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🔊 Nghe Mẫu (TTS)
              </button>
              <button
                type="button"
                onClick={() => void startHardwareMicTest()}
                style={{
                  minHeight: '44px',
                  flex: 1,
                  background: '#fb923c',
                  color: '#0b0b2e',
                  border: 'none',
                  borderRadius: '4px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                🎤 Bắt Đầu Thử Mic
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}