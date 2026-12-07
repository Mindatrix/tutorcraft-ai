import { realpathSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// The local sound library behind /dev-assets (app/dev-assets/[...path]/route.ts).
//   /dev-assets/audio/<file> → <library>/_audio_web/<file>  (.mp3, scripts/encode-audio.mjs)
// The library is OUTSIDE the repo ($TC_3D_DIR, default ~/Documents/3D_tutorcraft/TutorCraft/01_assets_source),
// so nothing here is part of a deployment: the paths below are marked turbopackIgnore, otherwise the
// build traces (and ships with the route) the whole project (owner, 05/12/2026: 646 files, including
// certificates/localhost-key.pem). Production uses NEXT_PUBLIC_ASSET_BASE_URL (a CDN with audio/).

export const DEV_ASSET_KINDS: Record<string, { dir: string; ext: string; type: string }> = {
  audio: { dir: '_audio_web', ext: '.mp3', type: 'audio/mpeg' },
};

/** Served by `next dev`, or by a production build tested on the LAN with TC_SERVE_LOCAL_ASSETS=1. */
export function devAssetsEnabled(env: { NODE_ENV?: string; TC_SERVE_LOCAL_ASSETS?: string }): boolean {
  return env.NODE_ENV === 'development' || env.TC_SERVE_LOCAL_ASSETS === '1';
}

/** The library folder: $TC_3D_DIR (a leading ~ is the home folder) or the default. */
export function localAssetRoot(dir = process.env.TC_3D_DIR): string {
  const raw = dir || '~/Documents/3D_tutorcraft/TutorCraft/01_assets_source';
  return path.resolve(/* turbopackIgnore: true */ raw.replace(/^~(?=$|\/)/, os.homedir()));
}

export interface DevAsset {
  file: string;
  type: string;
  size: number;
}

/**
 * The file for /dev-assets/<kind>/<...rest>, or null (→ 404). Only a regular file with the kind's
 * extension, inside the kind's folder, after following symlinks: `..`, absolute segments, a symlink
 * pointing out of the folder, a folder, a missing file or a NUL byte all give null.
 */
export function resolveDevAsset(root: string, segments: readonly string[]): DevAsset | null {
  const [kind, ...rest] = segments;
  const d = kind !== undefined && Object.hasOwn(DEV_ASSET_KINDS, kind) ? DEV_ASSET_KINDS[kind] : null;
  if (!d || !rest.length || rest.some((s) => !s || s.includes('\0'))) return null;
  if (!rest[rest.length - 1].toLowerCase().endsWith(d.ext)) return null;
  try {
    const base = realpathSync(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ root, d.dir));
    const asked = path.resolve(/* turbopackIgnore: true */ base, ...rest);
    if (!asked.startsWith(base + path.sep)) return null;
    const file = realpathSync(/* turbopackIgnore: true */ asked);
    if (!file.startsWith(base + path.sep) || !file.toLowerCase().endsWith(d.ext)) return null;
    const st = statSync(/* turbopackIgnore: true */ file);
    return st.isFile() ? { file, type: d.type, size: st.size } : null;
  } catch {
    return null; // missing folder or file, or an unreadable path
  }
}
