import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { devAssetsEnabled, localAssetRoot, resolveDevAsset } from '../../../src/server/devAssets';

// DEVELOPMENT ONLY: serves the local sound library (outside the repo; see src/server/devAssets.ts).
//   /dev-assets/audio/<file> → <library>/_audio_web/<file>
// Production (Vercel) does not need it: the library is not there, sound comes from
// NEXT_PUBLIC_ASSET_BASE_URL (a CDN with audio/: scripts/sync-assets-r2.mjs). This route answers 404
// in production, unless TC_SERVE_LOCAL_ASSETS=1 (a production build tested on the LAN).
// (03/12/2026: the 3D model / HDRI folders went with the 3D worlds; only sound is left.)

export async function GET(_req: Request, ctx: RouteContext<'/dev-assets/[...path]'>) {
  if (!devAssetsEnabled(process.env)) return new Response('Not found', { status: 404 });
  const asset = resolveDevAsset(localAssetRoot(), (await ctx.params).path);
  if (!asset) return new Response('Not found', { status: 404 });
  const body = Readable.toWeb(createReadStream(/* turbopackIgnore: true */ asset.file)) as ReadableStream;
  return new Response(body, { headers: { 'Content-Type': asset.type, 'Content-Length': String(asset.size), 'Cache-Control': 'public, max-age=3600' } });
}
