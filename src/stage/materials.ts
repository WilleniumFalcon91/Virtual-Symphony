import * as THREE from "three";

/**
 * Shared materials and procedural textures. Created once per page so all the
 * musicians and hall details reuse the same GPU programs.
 */

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Stage floor: long maple planks with grain and staggered joints. */
function planks(base: [number, number, number], seed: number) {
  const r = rand(seed);
  return canvasTexture(1024, 1024, (g) => {
    const rows = 16;
    const h = 1024 / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * 400;
      while (x < 1024) {
        const len = 260 + r() * 360;
        const v = 0.85 + r() * 0.3;
        g.fillStyle = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v | 0})`;
        g.fillRect(x, i * h, len, h);
        // Grain
        g.globalAlpha = 0.08;
        for (let k = 0; k < 10; k++) {
          g.fillStyle = r() > 0.5 ? "#000" : "#fff";
          g.fillRect(x, i * h + r() * h, len, 1 + r() * 2);
        }
        g.globalAlpha = 1;
        g.fillStyle = "rgba(0,0,0,0.45)";
        g.fillRect(x, i * h, 2, h);
        x += len;
      }
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(0, i * h, 1024, 2);
    }
  }, [6, 6]);
}

/** Crushed-velvet noise for seats and drapes. */
function velvet() {
  const r = rand(7);
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
      g.fillRect(r() * 256, r() * 256, 2 + r() * 5, 1 + r() * 3);
    }
  }, [2, 2]);
}

/** Pale plaster with faint mottling for the walls. */
function plaster() {
  const r = rand(11);
  return canvasTexture(512, 512, (g) => {
    g.fillStyle = "#efe4cf";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(120,90,50,${r() * 0.035})`;
      g.beginPath();
      g.arc(r() * 512, r() * 512, 6 + r() * 30, 0, Math.PI * 2);
      g.fill();
    }
  }, [4, 2]);
}

export const tex = {
  stageFloor: planks([186, 128, 76], 3),
  hallFloor: planks([92, 52, 30], 5),
  velvet: velvet(),
  plaster: plaster(),
};

export const mat = {
  gold: new THREE.MeshStandardMaterial({ color: "#d9b062", metalness: 1, roughness: 0.28 }),
  goldDim: new THREE.MeshStandardMaterial({ color: "#a9823e", metalness: 0.95, roughness: 0.42 }),
  plaster: new THREE.MeshStandardMaterial({ map: tex.plaster, color: "#f3e7d2", roughness: 0.9 }),
  plasterShade: new THREE.MeshStandardMaterial({ map: tex.plaster, color: "#d9c7a6", roughness: 0.9 }),
  stageFloor: new THREE.MeshStandardMaterial({ map: tex.stageFloor, roughness: 0.42, metalness: 0.0 }),
  hallFloor: new THREE.MeshStandardMaterial({ map: tex.hallFloor, roughness: 0.55 }),
  darkWood: new THREE.MeshStandardMaterial({ color: "#3b2114", roughness: 0.5 }),
  panelWood: new THREE.MeshStandardMaterial({ color: "#6e3f22", roughness: 0.45 }),
  velvet: new THREE.MeshStandardMaterial({ map: tex.velvet, color: "#8e1424", roughness: 0.85 }),
  velvetDeep: new THREE.MeshStandardMaterial({ map: tex.velvet, color: "#5c0b16", roughness: 0.9 }),
  window: new THREE.MeshStandardMaterial({ color: "#0d1a33", emissive: "#1c3566", emissiveIntensity: 0.55, roughness: 0.2 }),
  crystal: new THREE.MeshStandardMaterial({ color: "#fff7e6", emissive: "#ffd9a0", emissiveIntensity: 2.2, roughness: 0.1 }),
  bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe2b0").multiplyScalar(6), toneMapped: false }),
  standLight: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd8a0").multiplyScalar(4), toneMapped: false }),

  // Performers
  tails: new THREE.MeshStandardMaterial({ color: "#0d0d10", roughness: 0.55 }),
  gown: new THREE.MeshStandardMaterial({ color: "#121015", roughness: 0.4, metalness: 0.1 }),
  shirt: new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.7 }),
  shoe: new THREE.MeshStandardMaterial({ color: "#050505", roughness: 0.25 }),
  metalBlack: new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.35, metalness: 0.7 }),
  sheet: new THREE.MeshStandardMaterial({ color: "#f6efdc", roughness: 0.9 }),
  baton: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 }),

  // Instruments
  varnish: new THREE.MeshPhysicalMaterial({ color: "#8a3a12", roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }),
  varnishDeep: new THREE.MeshPhysicalMaterial({ color: "#5a2410", roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15 }),
  ebony: new THREE.MeshStandardMaterial({ color: "#0b0908", roughness: 0.3 }),
  maple: new THREE.MeshStandardMaterial({ color: "#d8b88a", roughness: 0.6 }),
  bowHair: new THREE.MeshStandardMaterial({ color: "#efe8d8", roughness: 0.8 }),
  string: new THREE.MeshStandardMaterial({ color: "#d8d2c4", metalness: 0.9, roughness: 0.3 }),
  lacquer: new THREE.MeshPhysicalMaterial({ color: "#1d3b2c", roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }),
  lidPainting: new THREE.MeshStandardMaterial({ color: "#c9a96a", roughness: 0.6 }),
  keyBlack: new THREE.MeshStandardMaterial({ color: "#151210", roughness: 0.35 }),
  keyBone: new THREE.MeshStandardMaterial({ color: "#efe6d2", roughness: 0.4 }),
  silver: new THREE.MeshStandardMaterial({ color: "#e6e8ec", metalness: 1, roughness: 0.18 }),
  brass: new THREE.MeshStandardMaterial({ color: "#e0b354", metalness: 1, roughness: 0.22, side: THREE.DoubleSide }),
  blackwood: new THREE.MeshPhysicalMaterial({ color: "#141110", roughness: 0.3, clearcoat: 0.6 }),
  bassoonWood: new THREE.MeshPhysicalMaterial({ color: "#6e2a14", roughness: 0.35, clearcoat: 0.8 }),
  copper: new THREE.MeshStandardMaterial({ color: "#c0703f", metalness: 0.95, roughness: 0.3 }),
  drumHead: new THREE.MeshStandardMaterial({ color: "#efe8d6", roughness: 0.75 }),
  felt: new THREE.MeshStandardMaterial({ color: "#f2eee4", roughness: 1 }),
};

export const SKIN = ["#f1c9a5", "#e0ac7e", "#c68b59", "#8d5a3b", "#5c3a24", "#f5d5bd"];
export const HAIR = ["#1a120c", "#3a2416", "#6b4423", "#b08a5a", "#2b2b2b", "#8c8c8c", "#5a1f12"];

const skinMats = SKIN.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));
const hairMats = HAIR.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 }));
export const skinMat = (seed: number) => skinMats[seed % skinMats.length];
export const hairMat = (seed: number) => hairMats[(seed * 5 + 3) % hairMats.length];
