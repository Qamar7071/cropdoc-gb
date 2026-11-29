/* The live loop: grab what is inside the scan box, ask the model, smooth the answers, repeat. */
import { useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError } from "../../lib/api";
import {
  EMPTY_VIEW,
  frameDifference,
  lightingOf,
  LiveSmoother,
  meanBrightness,
  reticleSourceRect,
  stillPhase,
  type Lighting,
  type LiveView,
} from "../../lib/live";

export const RETICLE_FRACTION = 0.72;
const FRAME_SIDE = 384; // pixels sent per frame; the model looks at 224 x 224 anyway
const MIN_INTERVAL_MS = 450; // at most ~2 frames per second: plenty for a steady hand, kind to phones
const THUMB_SIDE = 32; // tiny copy of the scan box for the light meter and "did anything change?"
const UNCHANGED = 6; // mean grey difference (0-255) below which a frame counts as "the same picture"
const REFRESH_MS = 3000; // even an unchanged, recognised leaf is re-checked every 3 s

/** A tiny copy of the scan box (RGBA pixels), used to measure light and movement without the server. */
export function thumbnail(canvas: HTMLCanvasElement, side = THUMB_SIDE): Uint8ClampedArray | null {
  const small = document.createElement("canvas");
  small.width = side;
  small.height = side;
  const context = small.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(canvas, 0, 0, side, side);
  return context.getImageData(0, 0, side, side).data;
}

/** Resolve when the browser says it is online again (or after `ms`, to re-check). */
function onlineOrTimeout(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener("online", done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener("online", done);
  });
}

export interface LiveStats {
  /** Round-trip time of the last frame (camera → server → screen), measured here. */
  roundTripMs: number | null;
  /** Time the server spent on the last frame (decode + model + heatmap). */
  serverMs: number | null;
  frames: number;
}

/** Draw the scan-box part of an image or video (shown with object-fit: cover in `view`) into a square canvas. */
export function cropReticle(
  source: CanvasImageSource,
  sourceSize: { width: number; height: number },
  view: HTMLElement,
  side: number,
): HTMLCanvasElement | null {
  if (!sourceSize.width || !sourceSize.height) return null;
  const box = view.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const rect = reticleSourceRect({ width: box.width, height: box.height }, sourceSize, RETICLE_FRACTION);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, side, side);
  return canvas;
}

export function grabReticle(video: HTMLVideoElement, view: HTMLElement, side: number): HTMLCanvasElement | null {
  return cropReticle(video, { width: video.videoWidth, height: video.videoHeight }, view, side);
}

export function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export function useLiveScan(options: {
  video: React.RefObject<HTMLVideoElement | null>;
  view: React.RefObject<HTMLElement | null>;
  running: boolean;
  cropHint: string;
}) {
  const { video, view, running, cropHint } = options;
  const [liveView, setLiveView] = useState<LiveView>(EMPTY_VIEW);
  const [lighting, setLighting] = useState<Lighting>("ok");
  const [error, setError] = useState<unknown>(null);
  const [stats, setStats] = useState<LiveStats>({ roundTripMs: null, serverMs: null, frames: 0 });
  const smoother = useRef(new LiveSmoother(3, 2));
  const phaseRef = useRef<LiveView["phase"]>("searching");

  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    let stopped = false;

    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    let lastSent: Uint8ClampedArray | null = null;
    let lastSentAt = 0;
    let failures = 0;

    async function loop() {
      while (!stopped) {
        const started = performance.now();
        if (document.hidden || !video.current || !view.current) {
          await wait(400);
          continue;
        }
        if (!navigator.onLine) {
          // no network at all: say so and wait, instead of firing requests that cannot arrive
          setError(new ApiError(0, "offline"));
          await onlineOrTimeout(3000);
          continue;
        }
        const canvas = grabReticle(video.current, view.current, FRAME_SIDE);
        if (!canvas) {
          await wait(200);
          continue;
        }
        const thumb = thumbnail(canvas);
        if (thumb) setLighting(lightingOf(meanBrightness(thumb, 1))); // the whole box, not just a corner
        // a recognised leaf that has not moved needs no new request (saves data and battery)
        if (
          thumb &&
          lastSent &&
          phaseRef.current === "locked" &&
          performance.now() - lastSentAt < REFRESH_MS &&
          frameDifference(thumb, lastSent) < UNCHANGED
        ) {
          await wait(MIN_INTERVAL_MS);
          continue;
        }
        const blob = await canvasToBlob(canvas);
        if (!blob) {
          await wait(200);
          continue;
        }
        try {
          lastSent = thumb;
          lastSentAt = performance.now();
          const frame = await api.predictLive(blob, { cropHint: cropHint || undefined, signal: controller.signal });
          if (stopped) return;
          const roundTrip = performance.now() - started;
          const next = smoother.current.push(frame);
          phaseRef.current = next.phase;
          failures = 0;
          setLiveView(next);
          setStats((s) => ({ roundTripMs: roundTrip, serverMs: frame.inference_ms, frames: s.frames + 1 }));
          setError(null);
        } catch (failure) {
          if (stopped || controller.signal.aborted) return;
          setError(failure);
          lastSent = null;
          // back off: model missing (503) or rate limit (429) will not fix itself in half a second, and a
          // weak connection gets more time after each failure (1.5 s, 3 s, 6 s, at most 10 s)
          failures += 1;
          const status = failure instanceof ApiError ? failure.status : 0;
          await wait(status === 429 ? 5000 : status === 503 ? 8000 : Math.min(10_000, 1500 * 2 ** (failures - 1)));
          continue;
        }
        await wait(Math.max(0, MIN_INTERVAL_MS - (performance.now() - started)));
      }
    }
    void loop();
    return () => {
      stopped = true;
      controller.abort();
    };
  }, [running, cropHint, video, view]);

  const reset = useCallback(() => {
    smoother.current.reset();
    phaseRef.current = "searching";
    setLiveView(EMPTY_VIEW);
  }, []);

  /** Show the answer for one still photo (used when the live camera is not available). */
  const showStill = useCallback((frame: Parameters<LiveSmoother["push"]>[0]) => {
    smoother.current.reset();
    setLiveView({
      phase: stillPhase(frame.status), // a dark or blurry photo asks for a retake, it is not "unsupported"
      result: frame,
      confidence: frame.confidence,
      agreement: 1,
      window: 1,
      justLocked: frame.status === "confident",
    });
    setError(null);
  }, []);

  return { liveView, lighting, error, stats, reset, showStill, setError };
}
