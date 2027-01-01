"use client";
// Cảnh Việt Nam (Đạt, 01/01/2027): the set's own React wrapper (_canh-viet-nam/VietnamScene.tsx), kept
// as it was, with the pictures' folder as the default. The set draws on a canvas: the HD picture of
// the scene (public/vietnam-scenes/hd/), or, if it does not load, the scene drawn in code. With
// "reduce motion" on, the set stands still by itself (index.js); `paused` stills it too (the game's
// light mode).
import { useEffect, useRef } from "react";
import { createVietnamScene, type SceneApi, type SceneId } from "./index";

/** Where the HD pictures are served (the trailing slash is needed). */
export const VN_SCENE_ASSETS = "/vietnam-scenes/hd/";

export function VietnamScene({ id, dusk = false, progress = 0, speed = 1, paused = false, assets = VN_SCENE_ASSETS, className, onReady }: {
  id: SceneId; dusk?: boolean; progress?: number; speed?: number; paused?: boolean; assets?: string; className?: string; onReady?: (api: SceneApi) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef<SceneApi | null>(null);
  useEffect(() => {
    const scene = createVietnamScene(ref.current!, { id, dusk, progress, assets });
    api.current = scene;
    scene.ready.then(() => { if (api.current === scene) onReady?.(scene); });
    return () => { api.current?.destroy(); api.current = null; };
    // chỉ dựng lại khi đổi cảnh hoặc đổi thư mục ảnh
  }, [id, assets]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.current?.setDusk(dusk); }, [dusk]);
  useEffect(() => { api.current?.setProgress(progress); }, [progress]);
  useEffect(() => { api.current?.setSpeed(speed); }, [speed]);
  useEffect(() => { if (paused) api.current?.pause(); else api.current?.resume(); }, [paused]);
  return <canvas ref={ref} className={className} style={{ display: "block", width: "100%", height: "100%" }} aria-hidden="true" />;
}
