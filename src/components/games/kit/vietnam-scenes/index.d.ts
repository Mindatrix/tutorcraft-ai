export type SceneId = "halong" | "trangan" | "hagiang" | "hoian" | "ruongbacthang" | "sandinh" | "doigiong" | "dongque" | "vanmieu" | "bangioc" | "dongvan";
export interface SceneOptions { id: SceneId; dusk?: boolean; actors?: boolean; /** false: bỏ thuyền buồm lớn ở gần (dùng khi có thuyền đua của game) */ junkNear?: boolean; still?: boolean; progress?: number;
  /** Thư mục chứa ảnh nền tinh xảo, ví dụ "/vietnam-scenes/hd/". Bỏ trống hoặc ảnh lỗi thì tự vẽ. */
  assets?: string }
export interface SceneAnchor { role: string; x: number; y: number; h: number }
export interface SceneApi {
  /** Xong khi ảnh nền đã tải; đọc anchors() và pointAt() sau đó. */
  ready: Promise<void>;
  setDusk(dusk: boolean): void;
  setProgress(progress: number): void;
  setSpeed(speed: number): void;
  boost(): void;
  pause(): void;
  resume(): void;
  resize(): void;
  pointAt(progress: number): { x: number; y: number } | null;
  /** Chỗ đặt nhân vật game. x, y là tỉ lệ khung; h là chiều cao người theo tỉ lệ chiều cao khung (0 = điểm, ví dụ phao câu). Đọc lại sau khi khung đổi cỡ. */
  anchors(): SceneAnchor[];
  destroy(): void;
}
export const SCENES: Record<SceneId, { name: string; game: string; ground: number }>;
export function createVietnamScene(canvas: HTMLCanvasElement, options: SceneOptions): SceneApi;
