import { create } from "zustand";
import { audioContext } from "../audio/engine";
import { preferPlaybackAudio } from "../ui/device";
import { useSymphony } from "./store";

/**
 * Which building the visitor is in: the concert hall (with its lobby) or
 * the Music School. Only one is mounted at a time, so the other costs nothing.
 */
interface AppState {
  school: boolean;
  openSchool: () => void;
  closeSchool: () => void;
}

const params = new URLSearchParams(window.location.search);

export const useApp = create<AppState>((set) => ({
  // `?school` opens straight into the school (handy for testing).
  school: params.has("school"),
  openSchool: () => {
    // Called from a click: browsers only let audio start inside a gesture.
    preferPlaybackAudio();
    void audioContext().resume();
    useSymphony.getState().pause();
    set({ school: true });
  },
  closeSchool: () => set({ school: false }),
}));
