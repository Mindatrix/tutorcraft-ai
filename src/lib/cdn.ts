// src/lib/cdn.ts

export type AssetQualityTier = 'web' | 'mid' | 'low' | 'fill' | 'fill_low';

export type AssetCategory =
    | 'model'
    | 'character_demo'
    | 'room'
    | 'hdri'
    | 'audio'
    | 'thumb';

export interface ResolveAssetOptions {
    category?: AssetCategory;
    tier?: AssetQualityTier;
    hdriResolution?: '1k' | '2k';
    forceLocal?: boolean;
}

export interface AssetResolutionResult {
    primaryUrl: string;
    fallbackUrl: string;
    isCdnBacked: boolean;
    tier: AssetQualityTier;
}

const DEFAULT_R2_PUBLIC_ENDPOINT = 'https://assets.tutorcraft.ai';

/**
 * Returns the configured Cloudflare R2 base URL if running in production or when
 * `NEXT_PUBLIC_ASSET_BASE_URL` is explicitly set.
 */
export function getCdnBaseUrl(): string {
    const envUrl =
        typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_ASSET_BASE_URL
            ? process.env.NEXT_PUBLIC_ASSET_BASE_URL.trim()
            : '';

    if (envUrl) {
        return envUrl.replace(/\/+$/, '');
    }

    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production') {
        return DEFAULT_R2_PUBLIC_ENDPOINT;
    }

    return '';
}

/**
 * Normalizes a relative asset path or ID into a clean filename.
 */
function normalizeAssetPath(assetPathOrId: string, defaultExt: string): string {
    const cleaned = assetPathOrId.trim().replace(/^\/+/, '');
    if (cleaned.includes('.')) {
        return cleaned;
    }
    return `${cleaned}${defaultExt}`;
}

/**
 * Resolves the primary URL (Cloudflare R2 in production, `/dev-assets` or `/models` in dev)
 * along with a guaranteed local/low-tier fallback URL.
 */
export function resolveAssetUrl(
    assetPathOrId: string,
    options: ResolveAssetOptions = {}
): AssetResolutionResult {
    const {
        category = 'model',
        tier = 'web',
        hdriResolution = '2k',
        forceLocal = false,
    } = options;

    const cdnBase = forceLocal ? '' : getCdnBaseUrl();
    const isCdnBacked = Boolean(cdnBase);

    // 1. Character Spinner / Demo Thumbnails (always served fast from public or CDN)
    if (category === 'thumb') {
        const file = normalizeAssetPath(assetPathOrId, '.webp');
        const cleanName = file.replace(/^characters\/thumbs\//, '');
        return {
            primaryUrl: isCdnBacked
                ? `${cdnBase}/thumbs/${cleanName}`
                : `/characters/thumbs/${cleanName}`,
            fallbackUrl: `/characters/thumbs/${cleanName}`,
            isCdnBacked,
            tier,
        };
    }

    // 2. HDRI Environment Skyboxes (2K on R2 / dev-assets, 1K fallback in `/public/assets/hdri/`)
    if (category === 'hdri') {
        const baseKey = assetPathOrId
            .trim()
            .replace(/^\/+/, '')
            .replace(/_(1k|2k)\.hdr$/i, '')
            .replace(/\.hdr$/i, '');

        const file2k = `${baseKey}_2k.hdr`;
        const file1k = `${baseKey}_1k.hdr`;

        if (hdriResolution === '1k') {
            return {
                primaryUrl: `/assets/hdri/${file1k}`,
                fallbackUrl: `/assets/hdri/${file1k}`,
                isCdnBacked: false,
                tier: 'low',
            };
        }

        return {
            primaryUrl: isCdnBacked ? `${cdnBase}/hdri/${file2k}` : `/dev-assets/hdri/${file2k}`,
            fallbackUrl: `/assets/hdri/${file1k}`,
            isCdnBacked,
            tier,
        };
    }

    // 3. Audio Tracks (Music, SFX, Ambient MP3s)
    if (category === 'audio') {
        const file = normalizeAssetPath(assetPathOrId, '.mp3').replace(/^audio\//, '');
        return {
            primaryUrl: isCdnBacked ? `${cdnBase}/audio/${file}` : `/dev-assets/audio/${file}`,
            fallbackUrl: `/dev-assets/audio/${file}`,
            isCdnBacked,
            tier,
        };
    }

    // 4. Demo Character 3D GLBs (`mid/nhan_vat_demo/`)
    if (category === 'character_demo') {
        const file = normalizeAssetPath(assetPathOrId, '.glb').replace(
            /^mid\/nhan_vat_demo\//,
            ''
        );
        return {
            primaryUrl: isCdnBacked
                ? `${cdnBase}/mid/nhan_vat_demo/${file}`
                : `/dev-assets/mid/nhan_vat_demo/${file}`,
            fallbackUrl: `/models/${file}`,
            isCdnBacked,
            tier: 'mid',
        };
    }

    // 5. Multiverse Rooms (`multiverse/rooms/`)
    if (category === 'room') {
        const file = normalizeAssetPath(assetPathOrId, '.glb');
        const targetTier: AssetQualityTier = tier === 'low' ? 'low' : 'web';
        return {
            primaryUrl: isCdnBacked
                ? `${cdnBase}/${targetTier}/multiverse/rooms/${file}`
                : `/dev-assets/${targetTier}/multiverse/rooms/${file}`,
            fallbackUrl: `/models/portal_scene.glb`,
            isCdnBacked,
            tier: targetTier,
        };
    }

    // 6. Standard 3D Models (`.glb`)
    const file = normalizeAssetPath(assetPathOrId, '.glb').replace(/^models\//, '');
    const primaryUrl = isCdnBacked
        ? `${cdnBase}/${tier}/${file}`
        : `/dev-assets/${tier}/${file}`;

    // Fallback chain: if R2 `web` fails, try R2 `low` or local `/models/<file>`
    const fallbackUrl =
        isCdnBacked && tier === 'web' ? `${cdnBase}/low/${file}` : `/models/${file}`;

    return {
        primaryUrl,
        fallbackUrl,
        isCdnBacked,
        tier,
    };
}

/**
 * Fetches a binary or JSON asset from the primary R2 CDN URL with an AbortController
 * timeout. If the CDN request times out or returns HTTP >= 400, it transparently
 * retries against the local/low-tier fallback URL.
 */
export async function fetchAssetWithFallback(
    assetPathOrId: string,
    options: ResolveAssetOptions & { timeoutMs?: number } = {}
): Promise<{ response: Response; usedFallback: boolean; resolvedUrl: string }> {
    const { timeoutMs = 6500, ...resolveOpts } = options;
    const { primaryUrl, fallbackUrl } = resolveAssetUrl(assetPathOrId, resolveOpts);

    const attemptFetch = async (url: string, ms: number): Promise<Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
            const response = await fetch(url, {
                method: 'GET',
                signal: controller.signal,
                mode: 'cors',
            });
            if (!response.ok) {
                throw new Error(`Asset HTTP ${response.status} for ${url}`);
            }
            return response;
        } finally {
            clearTimeout(timer);
        }
    };

    try {
        const response = await attemptFetch(primaryUrl, timeoutMs);
        return { response, usedFallback: false, resolvedUrl: primaryUrl };
    } catch {
        if (fallbackUrl && fallbackUrl !== primaryUrl) {
            const fallbackResponse = await attemptFetch(fallbackUrl, timeoutMs);
            return {
                response: fallbackResponse,
                usedFallback: true,
                resolvedUrl: fallbackUrl,
            };
        }
        throw new Error(`Failed to load asset "${assetPathOrId}" from both R2 and fallback.`);
    }
}

/**
 * Helper to switch an HDRI URL between 2K and 1K based on device tier (`operations.md`).
 */
export function hdriSize(url: string, targetSize: '1k' | '2k'): string {
    if (targetSize === '1k') {
        const fileName = url.split('/').pop() || 'river_morning_1k.hdr';
        const normalized = fileName.replace(/_2k\.hdr$/i, '_1k.hdr');
        return `/assets/hdri/${normalized}`;
    }
    return url;
}