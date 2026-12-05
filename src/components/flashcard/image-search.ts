import type { WordImage } from './types';

export interface ImageCandidate {
  id: string;
  title: string;
  keywords: string[];
  image: WordImage;
}

/** Tạo ảnh minh họa 2D phẳng dạng SVG data URI cục bộ (không gọi API ngoài). */
function makePlaceholderSvg(
  bg: string,
  accent: string,
  secondary: string,
  label: string,
  motif: 'wind' | 'meadow' | 'sun' | 'pebble' | 'butterfly' | 'rainbow' | 'food' | 'city',
): string {
  let shapes = '';
  switch (motif) {
    case 'wind':
      shapes = `
        <path d="M36 68 H140 C154 68 154 48 140 48 C130 48 126 54 126 58" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round"/>
        <path d="M52 92 H178 C194 92 194 114 178 114 C168 114 164 108 164 104" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round"/>
        <circle cx="196" cy="52" r="10" fill="${secondary}" opacity="0.5"/>`;
      break;
    case 'meadow':
      shapes = `
        <circle cx="184" cy="40" r="18" fill="${secondary}"/>
        <path d="M0 150 C60 98 130 96 240 132 L240 160 L0 160 Z" fill="${accent}" opacity="0.55"/>
        <path d="M0 160 C80 112 165 108 240 144 L240 160 Z" fill="${accent}"/>`;
      break;
    case 'sun':
      shapes = `
        <circle cx="120" cy="76" r="28" fill="${accent}"/>
        <path d="M120 26 V38 M120 114 V126 M70 76 H82 M158 76 H170 M84 40 L93 49 M147 103 L156 112 M156 40 L147 49 M93 103 L84 112" stroke="${secondary}" stroke-width="5" stroke-linecap="round"/>`;
      break;
    case 'pebble':
      shapes = `
        <ellipse cx="98" cy="104" rx="46" ry="26" fill="${accent}"/>
        <ellipse cx="152" cy="112" rx="34" ry="20" fill="${secondary}"/>
        <ellipse cx="122" cy="82" rx="26" ry="15" fill="#FFFFFF" opacity="0.55"/>`;
      break;
    case 'butterfly':
      shapes = `
        <ellipse cx="94" cy="68" rx="28" ry="22" fill="${accent}"/>
        <ellipse cx="146" cy="68" rx="28" ry="22" fill="${accent}"/>
        <ellipse cx="98" cy="96" rx="20" ry="16" fill="${secondary}"/>
        <ellipse cx="142" cy="96" rx="20" ry="16" fill="${secondary}"/>
        <rect x="116" y="54" width="8" height="58" rx="4" fill="#1D1D1F"/>`;
      break;
    case 'rainbow':
      shapes = `
        <path d="M40 124 A80 80 0 0 1 200 124" fill="none" stroke="${accent}" stroke-width="12" stroke-linecap="round"/>
        <path d="M56 124 A64 64 0 0 1 184 124" fill="none" stroke="${secondary}" stroke-width="12" stroke-linecap="round"/>
        <path d="M72 124 A48 48 0 0 1 168 124" fill="none" stroke="#168052" stroke-width="12" stroke-linecap="round"/>`;
      break;
    case 'food':
      shapes = `
        <ellipse cx="120" cy="116" rx="64" ry="16" fill="${secondary}"/>
        <ellipse cx="120" cy="98" rx="52" ry="14" fill="${accent}"/>
        <ellipse cx="120" cy="82" rx="48" ry="12" fill="${secondary}"/>
        <rect x="108" y="64" width="24" height="12" rx="3" fill="#FFF3C4"/>`;
      break;
    case 'city':
    default:
      shapes = `
        <rect x="44" y="66" width="34" height="74" fill="${accent}"/>
        <rect x="92" y="44" width="44" height="96" fill="${secondary}"/>
        <rect x="150" y="76" width="42" height="64" fill="${accent}" opacity="0.75"/>
        <circle cx="192" cy="36" r="14" fill="#F5C400"/>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
    <rect width="240" height="160" fill="${bg}"/>
    ${shapes}
    <text x="14" y="148" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#1D1D1F" opacity="0.65">${label}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const LOCAL_CATALOG: ImageCandidate[] = [
  {
    id: 'img-breeze',
    title: 'Làn gió nhẹ qua công viên',
    keywords: ['breeze', 'wind', 'gio', 'lan gio', 'mat', 'thien nhien', 'nature'],
    image: {
      url: makePlaceholderSvg('#EDF5FF', '#0071E3', '#60A5FA', 'Minh họa: Làn gió nhẹ', 'wind'),
      alt: 'Minh họa làn gió nhẹ 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-meadow',
    title: 'Đồng cỏ xanh buổi sớm',
    keywords: ['meadow', 'grass', 'park', 'dong co', 'cong vien', 'thien nhien', 'wander', 'dao choi', 'picnic'],
    image: {
      url: makePlaceholderSvg('#EBF7F1', '#168052', '#F5C400', 'Minh họa: Đồng cỏ xanh', 'meadow'),
      alt: 'Minh họa đồng cỏ xanh 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-sunlight',
    title: 'Ánh nắng mặt trời rực rỡ',
    keywords: ['sunlight', 'sun', 'morning', 'nang', 'anh nang', 'mat troi', 'sustainable', 'renewable', 'nang luong'],
    image: {
      url: makePlaceholderSvg('#FFF7E0', '#F59E0B', '#D9531E', 'Minh họa: Ánh nắng sớm', 'sun'),
      alt: 'Minh họa ánh nắng mặt trời 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-pebble',
    title: 'Viên sỏi nhẵn bên suối',
    keywords: ['pebble', 'stone', 'rock', 'soi', 'vien soi', 'suoi', 'thien nhien'],
    image: {
      url: makePlaceholderSvg('#F5F5F7', '#6E6E73', '#9CA3AF', 'Minh họa: Viên sỏi nhỏ', 'pebble'),
      alt: 'Minh họa viên sỏi nhỏ 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-butterfly',
    title: 'Chú bướm trên cánh đồng',
    keywords: ['butterfly', 'insect', 'flower', 'buom', 'con buom', 'ecosystem', 'he sinh thai'],
    image: {
      url: makePlaceholderSvg('#FDF2F8', '#DB2777', '#F59E0B', 'Minh họa: Con bướm', 'butterfly'),
      alt: 'Minh họa con bướm 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-rainbow',
    title: 'Cầu vồng sau cơn mưa',
    keywords: ['rainbow', 'sky', 'rain', 'cau vong', 'bau troi', 'weather', 'thoi tiet'],
    image: {
      url: makePlaceholderSvg('#EFF6FF', '#D9531E', '#F5C400', 'Minh họa: Cầu vồng', 'rainbow'),
      alt: 'Minh họa cầu vồng 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-food',
    title: 'Bánh kếp và bữa sáng ấm',
    keywords: ['pancake', 'breakfast', 'cereal', 'toast', 'orange', 'banh kep', 'bua sang', 'do an', 'ngu coc'],
    image: {
      url: makePlaceholderSvg('#FEF3C7', '#D97706', '#92400E', 'Minh họa: Bữa sáng', 'food'),
      alt: 'Minh họa bánh kếp bữa sáng 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
  {
    id: 'img-city',
    title: 'Phố xá và đô thị xanh',
    keywords: ['city', 'street', 'wander', 'sustainable', 'mitigate', 'pho', 'do thi', 'ben vung', 'backpack', 'thoughtful'],
    image: {
      url: makePlaceholderSvg('#F3F4F6', '#0071E3', '#1D1D1F', 'Minh họa: Đô thị xanh', 'city'),
      alt: 'Minh họa phố xá đô thị 2D',
      source: 'placeholder',
      attribution: 'Thư viện ảnh giữ chỗ TutorCraft (dự kiến thay bằng Pixabay)',
    },
  },
];

export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function normalizeImageSearchText(text: string): string {
  return text
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export interface SearchImagesOptions {
  simulateError?: boolean;
}

/**
 * Hàm tìm ảnh tách biệt hoàn toàn với UI.
 * Hiện dùng dữ liệu giữ chỗ cục bộ (4–8 ảnh); sau này thay bằng Pixabay API
 * mà không cần sửa ImagePickerPanel.
 */
export async function searchImages(
  query: string,
  options?: SearchImagesOptions,
): Promise<ImageCandidate[]> {
  await new Promise((resolve) => setTimeout(resolve, 220));

  if (options?.simulateError) {
    throw new Error(
      'Không thể tải danh sách ảnh lúc này. Vui lòng thử lại sau.',
    );
  }

  const norm = normalizeImageSearchText(query);
  if (!norm) {
    return LOCAL_CATALOG.slice(0, 8);
  }

  const tokens = norm.split(/\s+/).filter(Boolean);
  const scored = LOCAL_CATALOG.map((item) => {
    const bag = normalizeImageSearchText(`${item.title} ${item.keywords.join(' ')}`);
    let score = 0;
    for (const tok of tokens) {
      if (bag.includes(tok)) score += 2;
    }
    if (bag.includes(norm)) score += 3;
    return { item, score };
  }).filter((entry) => entry.score > 0);

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 8).map((entry) => entry.item);
}

function isHeicFile(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type || '').toLowerCase();
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    /\.(heic|heif)$/i.test(file.name || '')
  );
}

/**
 * Thu nhỏ ảnh tải từ máy sao cho cạnh dài tối đa <= maxLongEdge (mặc định 600px)
 * trước khi lưu dưới dạng data URL. Giới hạn đầu vào tối đa 5 MB.
 */
export function resizeImageFileToDataUrl(
  file: File,
  maxLongEdge = 600,
  maxBytes = MAX_UPLOAD_IMAGE_BYTES,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const heic = isHeicFile(file);
    if (!heic && !file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP).'));
      return;
    }

    if (file.size > maxBytes) {
      const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      reject(
        new Error(
          `Ảnh vượt quá dung lượng tối đa ${limitMb} MB. Vui lòng chọn ảnh nhẹ hơn.`,
        ),
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error('Không thể đọc tệp ảnh từ máy.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Dữ liệu ảnh trống.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        if (heic) {
          reject(
            new Error(
              'Trình duyệt này không đọc được ảnh định dạng HEIC/HEIF (thường từ iPhone). Vui lòng đổi sang JPG hoặc PNG rồi tải lên lại.',
            ),
          );
          return;
        }
        reject(
          new Error(
            'Trình duyệt không giải mã được tệp ảnh này. Vui lòng dùng định dạng JPG, PNG hoặc WebP.',
          ),
        );
      };
      img.onload = () => {
        const { width, height } = img;
        const longEdge = Math.max(width, height);
        const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không thể xử lý thu nhỏ ảnh trên trình duyệt này.'));
          return;
        }
        // Tô nền trắng trước khi xuất JPEG để ảnh PNG trong suốt không bị nền đen
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
