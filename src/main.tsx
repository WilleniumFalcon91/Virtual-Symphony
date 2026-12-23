import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { lazy, Suspense, useEffect } from "react";
import { PEEK, useSymphony } from "./state/store";
import { useApp } from "./state/app";
import { Scene } from "./stage/Scene";
import { Overlay } from "./ui/Overlay";
import "./styles.css";

// The score view (and its engraving engine) loads only when first opened.
const ScoreView = lazy(() => import("./score/ScoreView").then((m) => ({ default: m.ScoreView })));
const ScoreBanner = lazy(() => import("./score/ScoreView").then((m) => ({ default: m.ScoreBanner })));
// The Music School loads only when a visitor walks in.
const School = lazy(() => import("./school/School").then((m) => ({ default: m.School })));

/** The concert hall (lobby, stage, score) or the Music School: one building at a time. */
function App() {
  const school = useApp((s) => s.school) && !PEEK;
  if (school)
    return (
      <Suspense fallback={<div className="school-loading" />}>
        <School />
      </Suspense>
    );
  return (
    <>
      <Views />
      <Overlay />
    </>
  );
}

function Views() {
  const view = useSymphony((s) => s.view);
  // While a section is in the Spotlight its own part is on screen: the strip steps aside.
  const banner = useSymphony((s) => s.banner && !s.spotlight);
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
      <App />
    </div>
  </StrictMode>,
);
