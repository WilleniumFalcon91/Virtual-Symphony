import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { lazy, Suspense, useEffect } from "react";
import { PEEK, useSymphony } from "./state/store";
import { Scene } from "./stage/Scene";
import { Overlay } from "./ui/Overlay";
import "./styles.css";

// The score view (and its engraving engine) loads only when first opened.
const ScoreView = lazy(() => import("./score/ScoreView").then((m) => ({ default: m.ScoreView })));
const ScoreBanner = lazy(() => import("./score/ScoreView").then((m) => ({ default: m.ScoreBanner })));

function Views() {
  const view = useSymphony((s) => s.view);
  const banner = useSymphony((s) => s.banner);
  const ready = useSymphony((s) => s.status === "ready") || !!PEEK;
  const showBanner = view === "hall" && banner && ready;
  // Captions and the like make room for the strip.
  useEffect(() => {
    document.documentElement.classList.toggle("has-score-banner", showBanner);
  }, [showBanner]);
  return (
    <>
      <Scene />
      {view === "score" && ready && (
        <Suspense fallback={<div className="score-view score-view--loading"><div className="score-view__status">Opening the score\u2026</div></div>}>
          <ScoreView />
        </Suspense>
      )}
      {showBanner && (
        <Suspense fallback={null}>
          <ScoreBanner />
        </Suspense>
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="app">
      <Views />
      <Overlay />
    </div>
  </StrictMode>,
);
