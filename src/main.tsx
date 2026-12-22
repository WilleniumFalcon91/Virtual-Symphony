import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Scene } from "./stage/Scene";
import { Overlay } from "./ui/Overlay";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="app">
      <Scene />
      <Overlay />
    </div>
  </StrictMode>,
);
