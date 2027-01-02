// Tiny helpers with no three.js import, safe for any page bundle.

/** Bevelled corners (the site avoids rounded rectangles). */
export const BEVEL_CLIP = 'polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px)';

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

let webglChecked: boolean | null = null;

/**
 * True if this browser can create a WebGL context at all. Checked once per page (15/12/2026): the
 * game kit asks on every render (useFxLevel → readTier), and a new context each time made Safari
 * warn "too many active WebGL contexts" and drop the oldest one.
 */
export function canUseWebGL(): boolean {
  if (webglChecked !== null) return webglChecked;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return (webglChecked = false);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return (webglChecked = true);
  } catch {
    return false;
  }
}
