'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Flag,
  ImageOff,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  resizeImageFileToDataUrl,
  searchImages,
  type ImageCandidate,
} from './image-search';
import type { WordImage } from './types';

interface ImagePickerPanelProps {
  english: string;
  vietnamese: string;
  currentImage: WordImage | null;
  viewerRole: 'tutor' | 'student';
  demoForceError?: boolean;
  onSelectImage: (image: WordImage | null) => void;
  onClose: () => void;
}

export default function ImagePickerPanel({
  english,
  vietnamese,
  currentImage,
  viewerRole,
  demoForceError = false,
  onSelectImage,
  onClose,
}: ImagePickerPanelProps) {
  const initialQuery = (english.trim() || vietnamese.trim() || '').trim();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<ImageCandidate[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>(
    'loading',
  );
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const searchRequestIdRef = useRef(0);
  const uploadRequestIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      mountedRef.current = false;
      searchRequestIdRef.current += 1;
      uploadRequestIdRef.current += 1;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  // Gợi ý từ khóa từ cả thuật ngữ (tiếng Anh) và nghĩa (tiếng Việt)
  const suggestedKeywords = useMemo(() => {
    const list: string[] = [];
    if (english.trim()) list.push(english.trim());
    if (vietnamese.trim()) {
      const firstMeaning = vietnamese.split(',')[0]?.trim();
      if (firstMeaning && !list.includes(firstMeaning)) {
        list.push(firstMeaning);
      }
    }
    return list;
  }, [english, vietnamese]);

  const runSearch = useCallback(
    async (q: string, simulateError = false) => {
      const reqId = ++searchRequestIdRef.current;
      setStatus('loading');
      setErrorMsg('');
      try {
        const items = await searchImages(q, { simulateError });
        if (!mountedRef.current || reqId !== searchRequestIdRef.current) return;
        setResults(items);
        setStatus(items.length === 0 ? 'empty' : 'ready');
      } catch (err) {
        if (!mountedRef.current || reqId !== searchRequestIdRef.current) return;
        setResults([]);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Không thể tìm ảnh lúc này. Vui lòng thử lại.',
        );
        setStatus('error');
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      void runSearch(initialQuery, demoForceError);
    });
    return () => {
      cancelled = true;
    };
  }, [initialQuery, demoForceError, runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploadId = ++uploadRequestIdRef.current;
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 600);
      if (!mountedRef.current || uploadId !== uploadRequestIdRef.current) return;
      onSelectImage({
        url: dataUrl,
        alt: english.trim() || vietnamese.trim() || file.name,
        source: 'tutor_upload',
        attribution: `Ảnh tải từ máy (${file.name}, đã thu nhỏ ≤ 600px)`,
      });
    } catch (err) {
      if (!mountedRef.current || uploadId !== uploadRequestIdRef.current) return;
      const rawMsg = err instanceof Error ? err.message : '';
      const isFriendlyVi =
        rawMsg.length > 0 &&
        /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
          rawMsg,
        );
      setUploadError(
        isFriendlyVi
          ? rawMsg
          : 'Không thể tải ảnh từ máy. Vui lòng chọn tệp ảnh khác và thử lại.',
      );
    } finally {
      if (mountedRef.current && uploadId === uploadRequestIdRef.current) {
        setUploading(false);
      }
    }
  };

  const googleSearchUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
    query.trim() || english.trim() || vietnamese.trim() || 'english vocabulary',
  )}`;

  return (
    <div
      aria-label="Chọn ảnh minh họa cho thẻ"
      className="mt-4 border-t-2 border-tc-sea-line bg-tc-paper p-4 md:p-5"
    >
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-base font-bold uppercase tracking-[0.08em] text-tc-sea-text">
            Mục 4 · Chọn ảnh minh họa
          </p>
          <p className="mt-0.5 text-base text-tc-ash">
            Tìm trong kho ảnh giữ chỗ cục bộ (sẵn sàng nối Pixabay) hoặc tải ảnh từ máy (tự thu nhỏ cạnh dài tối đa 600px).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung chọn ảnh"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tc-line bg-tc-card text-tc-ash hover:text-tc-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search bar + Suggested keywords */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tc-ash"
            aria-hidden="true"
          />
          <label htmlFor="image-search-input" className="sr-only">
            Từ khóa tìm ảnh
          </label>
          <input
            id="image-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập từ tiếng Anh hoặc nghĩa tiếng Việt..."
            className="min-h-[44px] w-full rounded-full border border-tc-line bg-tc-card pl-10 pr-4 text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
          />
        </div>

        <button
          type="submit"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-tc-straw px-5 text-base font-semibold text-tc-on-straw hover:bg-tc-straw active:scale-95"
        >
          Tìm ảnh
        </button>
      </form>

      {/* Keyword suggestions + Upload + Remove + Google (Tutor only) */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {suggestedKeywords.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-base text-tc-ash">Gợi ý:</span>
            {suggestedKeywords.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => {
                  setQuery(kw);
                  void runSearch(kw);
                }}
                className="min-h-[44px] rounded-full border border-tc-line bg-tc-card px-3.5 text-base font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
              >
                {kw}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-base font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Đang thu nhỏ...' : 'Tải ảnh từ máy'}</span>
          </button>

          {currentImage && currentImage.url && (
            <button
              type="button"
              onClick={() => onSelectImage(null)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-danger bg-tc-card px-3.5 text-base font-semibold text-tc-danger hover:bg-tc-danger-surface"
            >
              <ImageOff className="h-3.5 w-3.5" />
              <span>Bỏ ảnh</span>
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 border-l-2 border-tc-danger bg-tc-danger-surface px-3 py-2 text-base text-tc-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* States: Loading / Error / Empty / Grid (4-8 images) */}
      <div className="mt-4">
        {status === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 border border-tc-line bg-tc-card py-10 text-base text-tc-ash"
          >
            <Loader2 className="h-4 w-4 animate-spin text-tc-sea-text" />
            <span>Đang tìm ảnh phù hợp...</span>
          </div>
        )}

        {status === 'error' && (
          <div
            role="alert"
            className="border border-tc-danger bg-tc-card p-6 text-center"
          >
            <AlertCircle className="mx-auto h-6 w-6 text-tc-danger" />
            <p className="mt-2 text-base font-semibold text-tc-ink">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => void runSearch(query)}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-4 text-base font-semibold text-tc-on-straw hover:bg-tc-straw"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử tìm lại</span>
            </button>
          </div>
        )}

        {status === 'empty' && (
          <div className="border border-tc-line bg-tc-card p-6 text-center">
            <p className="text-base font-semibold text-tc-ink">
              Không có kết quả cho &ldquo;{query}&rdquo;.
            </p>
            <p className="mt-1 text-base text-tc-ash">
              Thử đổi từ khóa ngắn hơn, tải ảnh từ máy hoặc xem toàn bộ kho ảnh giữ chỗ.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                void runSearch('');
              }}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-tc-sea-line px-4 text-base font-semibold text-tc-sea-text hover:bg-tc-sea-surface"
            >
              Xem toàn bộ ảnh giữ chỗ
            </button>
          </div>
        )}

        {status === 'ready' && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {results.map((item) => {
              const isSelected = currentImage?.url === item.image.url;
              const isReported = Boolean(reportedIds[item.id]);

              return (
                <div
                  key={item.id}
                  className={`flex flex-col border bg-tc-card transition-colors ${
                    isSelected
                      ? 'border-2 border-tc-sea-line'
                      : 'border-tc-line hover:border-tc-line-strong'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectImage({ ...item.image })}
                    className="relative block w-full text-left focus:outline-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image.url}
                      alt={item.image.alt}
                      className="h-28 w-full object-cover"
                    />
                    {isSelected && (
                      <span className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-tc-straw text-tc-on-straw">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-2.5">
                    <div>
                      <p className="text-base font-semibold text-tc-ink">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-base text-tc-ash">
                        {item.image.attribution}
                      </p>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-tc-line pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectImage({ ...item.image })}
                        className="inline-flex min-h-[44px] items-center px-1 text-base font-semibold text-tc-sea-text hover:underline"
                      >
                        {isSelected ? 'Đang chọn' : 'Chọn ảnh'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setReportedIds((prev) => ({
                            ...prev,
                            [item.id]: true,
                          }))
                        }
                        disabled={isReported}
                        className="inline-flex min-h-[44px] items-center gap-1 px-1 text-base text-tc-ash hover:text-tc-danger disabled:text-tc-danger"
                      >
                        <Flag className="h-3 w-3" />
                        <span>{isReported ? 'Đã báo cáo' : 'Báo cáo'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer: Tutor-only Google Search */}
      <div className="mt-4 flex flex-col gap-2 border-t border-tc-line pt-3 sm:flex-row sm:items-center sm:justify-between">
        {viewerRole === 'tutor' ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={googleSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-base font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Tìm trên Google</span>
            </a>
            <span className="text-base text-tc-ash">
              Chỉ dành cho gia sư — nhớ kiểm tra bản quyền và quyền dùng ảnh trước khi lưu.
            </span>
          </div>
        ) : (
          <span className="text-base text-tc-ash">
            Chế độ học sinh: chỉ chọn từ kho ảnh kiểm duyệt hoặc ảnh tải lên.
          </span>
        )}
      </div>
    </div>
  );
}
