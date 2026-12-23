import { useEffect } from "react";
import { useSymphony } from "../state/store";

/** Phone- and tablet-sized layouts (matches the CSS breakpoints). */
export const isCompact = () => window.matchMedia("(max-width: 820px), (max-height: 500px)").matches;

/** Touch-first devices, which are usually also the less powerful GPUs. */
export const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

/**
 * iOS mutes Web Audio when the ring/silent switch is off unless the page
 * declares itself a media player (Safari 16.4+). Call before audio starts.
 */
export function preferPlaybackAudio() {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
}

/**
 * Concert-hall manners for phones: keep the screen awake while the orchestra
 * plays, show the piece on the lock screen with play/pause, and pause when the
 * page is hidden (background tabs throttle timers, which would stutter the
 * audio scheduler).
 */
export function useDeviceIntegration() {
  const playing = useSymphony((s) => s.playing);
  const score = useSymphony((s) => s.score);
  const toggle = useSymphony((s) => s.toggle);

  // Screen wake lock while playing.
  useEffect(() => {
    if (!playing || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = () =>
      navigator.wakeLock
        .request("screen")
        .then((s) => {
          if (cancelled) void s.release();
          else sentinel = s;
        })
        .catch(() => {});
    void acquire();
    // The lock is dropped when the page is hidden; take it again on return.
    const onVisible = () => document.visibilityState === "visible" && void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, [playing]);

  // Pause when the page goes into the background.
  useEffect(() => {
    const onHide = () => {
      const s = useSymphony.getState();
      if (document.visibilityState === "hidden" && s.playing) s.pause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // Lock-screen / notification metadata and controls.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: score.subtitle ? `${score.title} \u00B7 ${score.subtitle}` : score.title,
      artist: score.composer,
      album: "The Virtual Symphony",
      artwork: [{ src: `${import.meta.env.BASE_URL}icon-512.png`, sizes: "512x512", type: "image/png" }],
    });
    const play = () => !useSymphony.getState().playing && toggle();
    const pause = () => useSymphony.getState().pause();
    navigator.mediaSession.setActionHandler("play", play);
    navigator.mediaSession.setActionHandler("pause", pause);
    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
    };
  }, [score, toggle]);

  useEffect(() => {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }, [playing]);
}

/**
 * Where the Spotlight panel sits, and how much of the screen it covers:
 * a column on the right on wide screens, a sheet along the bottom on phones
 * held upright, the right half on short (landscape phone) screens. Matches
 * .spotlight in styles.css; the camera uses it to keep the section in view.
 */
export function spotlightLayout(): { side: "right" | "bottom"; fraction: number } {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (h <= 500) return { side: "right", fraction: 0.5 };
  if (w <= 820 && h > w) return { side: "bottom", fraction: 0.58 };
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return { side: "right", fraction: Math.min(1, (Math.min(34 * rem, w * 0.44) + 1.4 * rem) / w) };
}
