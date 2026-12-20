/* =====================================================================
 * APEX GP — Three.js Real-Time 3D Engine (Offline WebGL, High Realism)
 * - Procedural PBR textures (carbon weave, rubbered asphalt + roughness,
 *   raked gravel, grass/sand/coastal terrain, crowd grandstands, glass
 *   pit buildings, sponsor walls, catch-fencing, brake/DRS boards)
 * - Procedural Equirectangular Environment Map via PMREMGenerator for
 *   glossy F1 paint clearcoat, metallic rims, helmets, glass & water
 * - Sculpted ground-effect 3D F1 cars (ExtrudeGeometry chassis/sidepods,
 *   LatheGeometry rounded tires, TubeGeometry Halo, wishbone suspension,
 *   multi-element front/rear wings, animated DRS, brake glow, ERS flames,
 *   textured multi-tone driver helmets & nose racing number decals)
 * - Circuit-specific landmarks: desert dunes, night skyscraper skylines,
 *   rolling hills/mountains, palm trees, cherry blossoms, harbor yachts,
 *   apex-to-apex rubber racing line & heavy braking skidmarks
 * ===================================================================== */

(function () {
  "use strict";

  const TIRE_HEX = { soft: 0xff2b2b, medium: 0xffd600, hard: 0xf0f4f8 };
  const TIRE_CSS = { soft: "#ff2b2b", medium: "#ffd600", hard: "#f0f4f8" };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hash2(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function makeRng(seed) {
    let s = (Math.abs(Math.floor(seed)) % 2147483647) || 1337;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  function markSRGB(tex) {
    if (window.THREE && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    return tex;
  }
  function col(hex) {
    const c = new THREE.Color(hex);
    if (c.convertSRGBToLinear) c.convertSRGBToLinear();
    return c;
  }

  /* -------------------- PROCEDURAL PBR TEXTURES -------------------- */

  function createEnvTexture(isNight, trackId) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const g = c.getContext("2d");

    const grad = g.createLinearGradient(0, 0, 0, 256);
    if (isNight) {
      grad.addColorStop(0.0, "#050914");
      grad.addColorStop(0.35, trackId === "abudhabi" ? "#13294d" : "#111c33");
      grad.addColorStop(0.49, trackId === "jeddah" ? "#264e6c" : "#4a3822");
      grad.addColorStop(0.52, "#1f2430");
      grad.addColorStop(0.65, "#0d111a");
      grad.addColorStop(1.0, "#05070c");
    } else if (trackId === "spa") {
      grad.addColorStop(0.0, "#4a6c94");
      grad.addColorStop(0.38, "#93aec9");
      grad.addColorStop(0.49, "#e4ebf2");
      grad.addColorStop(0.52, "#465848");
      grad.addColorStop(1.0, "#1c2b1e");
    } else {
      grad.addColorStop(0.0, "#1a5cb8");
      grad.addColorStop(0.32, "#63a9ef");
      grad.addColorStop(0.48, "#fff2dc");
      grad.addColorStop(0.51, "#5c685e");
      grad.addColorStop(1.0, "#243326");
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 256);

    // Bright specular reflection strips (overhead floodlights or sunlit clouds!)
    if (isNight) {
      for (let i = 0; i < 14; i++) {
        const x = (i / 14) * 512 + 10;
        const y = 78 + Math.sin(i * 1.9) * 14;
        const rg = g.createRadialGradient(x, y, 2, x, y, 26);
        rg.addColorStop(0, "rgba(255,244,214,0.95)");
        rg.addColorStop(0.4, "rgba(255,220,165,0.45)");
        rg.addColorStop(1, "rgba(255,220,165,0)");
        g.fillStyle = rg;
        g.fillRect(x - 28, y - 28, 56, 56);
      }
      // Subtle cyan neon reflection strip for Yas Marina / Jeddah
      if (trackId === "abudhabi" || trackId === "jeddah") {
        g.fillStyle = trackId === "abudhabi" ? "rgba(0,212,255,0.28)" : "rgba(0,230,118,0.22)";
        g.fillRect(0, 118, 512, 6);
      }
    } else {
      // Sun hotspot
      const sg = g.createRadialGradient(180, 62, 4, 180, 62, 70);
      sg.addColorStop(0, "rgba(255,255,240,1)");
      sg.addColorStop(0.25, "rgba(255,242,200,0.65)");
      sg.addColorStop(1, "rgba(255,240,200,0)");
      g.fillStyle = sg;
      g.fillRect(100, 0, 160, 140);
      // Soft cloud bands
      for (let i = 0; i < 12; i++) {
        g.fillStyle = `rgba(255,255,255,${0.12 + (i % 3) * 0.06})`;
        g.beginPath();
        g.ellipse((i * 47 + 20) % 512, 92 + (i % 4) * 9, 44 + (i % 3) * 18, 7, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return markSRGB(tex);
  }

  function createCarbonTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "#14171c";
    g.fillRect(0, 0, 64, 64);
    const step = 8;
    for (let y = 0; y < 64; y += step) {
      for (let x = 0; x < 64; x += step) {
        const phase = ((x / step) + (y / step)) % 2;
        g.fillStyle = phase === 0 ? "#242933" : "#101217";
        g.fillRect(x, y, step, step);
        g.fillStyle = phase === 0 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.22)";
        g.fillRect(x, y, step / 2, step / 2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return markSRGB(tex);
  }

  function createAsphaltTextures(baseHex, isStreet) {
    const size = 512;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    g.fillStyle = baseHex || "#282d36";
    g.fillRect(0, 0, size, size);

    const rng = makeRng(isStreet ? 701 : 409);

    // Subtle longitudinal paving lanes
    for (let lane = 0; lane < 4; lane++) {
      g.fillStyle = lane % 2 === 0 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.025)";
      g.fillRect(lane * (size / 4), 0, size / 4, size);
    }

    // Multi-scale aggregate tarmac grain
    for (let i = 0; i < 20000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const sz = rng() > 0.85 ? 2 : 1.2;
      const bright = rng() > 0.48;
      const a = 0.03 + rng() * 0.09;
      g.fillStyle = bright ? `rgba(215,222,235,${a})` : `rgba(6,8,12,${a + 0.05})`;
      g.fillRect(x, y, sz, sz);
    }

    // Faint dusty tire marbles outside racing line
    for (let i = 0; i < 420; i++) {
      const side = rng() > 0.5 ? rng() * 68 + 18 : size - 18 - rng() * 68;
      const y = rng() * size;
      g.fillStyle = "rgba(8,10,14,0.34)";
      g.fillRect(side, y, 2.2, 2.2);
    }

    // Subtle darker center & lighter shoulders
    const rg = g.createLinearGradient(0, 0, size, 0);
    rg.addColorStop(0.0, "rgba(0,0,0,0.18)");
    rg.addColorStop(0.06, "rgba(0,0,0,0.0)");
    rg.addColorStop(0.5, "rgba(0,0,0,0.10)");
    rg.addColorStop(0.94, "rgba(0,0,0,0.0)");
    rg.addColorStop(1.0, "rgba(0,0,0,0.18)");
    g.fillStyle = rg;
    g.fillRect(0, 0, size, size);

    // Subtle tar seam lines across tarmac
    g.fillStyle = "rgba(10,12,16,0.22)";
    g.fillRect(0, 128, size, 2);
    g.fillRect(0, 384, size, 1.5);

    // Painted white boundary lines (slightly weathered!)
    g.fillStyle = "rgba(248,250,252,0.92)";
    g.fillRect(8, 0, 13, size);
    g.fillRect(size - 21, 0, 13, size);
    for (let i = 0; i < 200; i++) {
      g.fillStyle = "rgba(38,44,54,0.22)";
      g.fillRect(rng() > 0.5 ? 8 + rng() * 13 : size - 21 + rng() * 13, rng() * size, 3, 5);
    }

    // Roughness / bump canvas
    const r = document.createElement("canvas");
    r.width = 256;
    r.height = 256;
    const rg2 = r.getContext("2d");
    rg2.fillStyle = "#c8c8c8"; // matte asphalt default
    rg2.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 7000; i++) {
      const v = 165 + Math.floor(rng() * 75);
      rg2.fillStyle = `rgb(${v},${v},${v})`;
      rg2.fillRect(rng() * 256, rng() * 256, 2, 2);
    }
    // Slightly smoother center strip
    const gradR = rg2.createLinearGradient(0, 0, 256, 0);
    gradR.addColorStop(0.0, "rgba(255,255,255,0.25)");
    gradR.addColorStop(0.35, "rgba(80,80,80,0.35)");
    gradR.addColorStop(0.65, "rgba(80,80,80,0.35)");
    gradR.addColorStop(1.0, "rgba(255,255,255,0.25)");
    rg2.fillStyle = gradR;
    rg2.fillRect(0, 0, 256, 256);

    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    markSRGB(map);

    const roughMap = new THREE.CanvasTexture(r);
    roughMap.wrapS = THREE.ClampToEdgeWrapping;
    roughMap.wrapT = THREE.RepeatWrapping;
    roughMap.anisotropy = 4;

    return { map, roughMap };
  }

  function createRacingLineTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0.0, "rgba(8,10,14,0)");
    grad.addColorStop(0.18, "rgba(8,10,14,0.28)");
    grad.addColorStop(0.36, "rgba(6,7,10,0.46)");
    grad.addColorStop(0.5, "rgba(6,7,10,0.22)");
    grad.addColorStop(0.64, "rgba(6,7,10,0.46)");
    grad.addColorStop(0.82, "rgba(8,10,14,0.28)");
    grad.addColorStop(1.0, "rgba(8,10,14,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return markSRGB(tex);
  }

  function createGravelTexture(hex, isPainted, accentHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = hex;
    g.fillRect(0, 0, 256, 256);
    const rng = makeRng(isPainted ? 331 : 883);
    if (isPainted) {
      // Modern FIA high-grip runoff stripes
      g.fillStyle = "rgba(0,0,0,0.16)";
      for (let y = 0; y < 256; y += 32) {
        g.fillRect(0, y, 256, 12);
      }
      g.fillStyle = accentHex || "#00d4ff";
      g.globalAlpha = 0.28;
      g.fillRect(28, 0, 22, 256);
      g.fillRect(206, 0, 22, 256);
      g.globalAlpha = 1;
      for (let i = 0; i < 2400; i++) {
        g.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.06)";
        g.fillRect(rng() * 256, rng() * 256, 2, 2);
      }
    } else {
      // Raked gravel bed grooves + pebbles
      for (let x = 0; x < 256; x += 12) {
        g.fillStyle = x % 24 === 0 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)";
        g.fillRect(x, 0, 6, 256);
      }
      for (let i = 0; i < 4200; i++) {
        g.fillStyle = rng() > 0.45 ? "rgba(255,245,220,0.13)" : "rgba(40,30,18,0.16)";
        g.fillRect(rng() * 256, rng() * 256, 2.2, 2.2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return markSRGB(tex);
  }

  function createGroundTexture(c1, c2, trackId) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    const rng = makeRng(trackId.length * 91 + 17);
    g.fillStyle = c1;
    g.fillRect(0, 0, 512, 512);

    if (trackId === "bahrain") {
      // Wind-swept desert sand ripples
      for (let y = 0; y < 512; y += 8) {
        g.fillStyle = (y / 8) % 2 === 0 ? "rgba(255,220,165,0.06)" : "rgba(0,0,0,0.06)";
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= 512; x += 64) {
          g.lineTo(x, y + Math.sin(x * 0.025 + y * 0.05) * 4);
        }
        g.lineTo(512, y + 8);
        g.lineTo(0, y + 8);
        g.closePath();
        g.fill();
      }
      for (let i = 0; i < 6500; i++) {
        g.fillStyle = rng() > 0.5 ? "rgba(255,230,190,0.06)" : "rgba(40,24,10,0.08)";
        g.fillRect(rng() * 512, rng() * 512, 2, 2);
      }
    } else if (trackId === "monaco" || trackId === "jeddah" || trackId === "abudhabi") {
      // Coastal stone / city blocks grid
      g.fillStyle = c2;
      g.fillRect(0, 0, 256, 256);
      g.fillRect(256, 256, 256, 256);
      g.strokeStyle = "rgba(255,255,255,0.05)";
      g.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
      }
      for (let i = 0; i < 3600; i++) {
        g.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.05)";
        g.fillRect(rng() * 512, rng() * 512, 2, 2);
      }
    } else {
      // Lush mowed European/park lawn checkerboard
      g.fillStyle = c2;
      for (let y = 0; y < 512; y += 128) {
        g.fillRect(0, y, 512, 64);
      }
      g.fillStyle = "rgba(255,255,255,0.025)";
      for (let x = 0; x < 512; x += 128) {
        g.fillRect(x, 0, 64, 512);
      }
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = rng() > 0.5 ? "rgba(180,255,140,0.04)" : "rgba(0,20,0,0.065)";
        g.fillRect(rng() * 512, rng() * 512, 2.5, 2.5);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(32, 32);
    tex.anisotropy = 4;
    return markSRGB(tex);
  }

  function createBarrierWallTexture(wallHex, accentHex, trackId) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = wallHex || "#e2e8f0";
    g.fillRect(0, 0, 512, 64);
    // Dark lower concrete rub strip
    g.fillStyle = "#1c222d";
    g.fillRect(0, 48, 512, 16);
    // Accent banner strip
    g.fillStyle = accentHex || "#e10600";
    g.fillRect(0, 4, 512, 12);

    const sponsors = ["APEX GP", "TURBO-X", "CHRONO", "AERO", "VELOCE"];
    const bgs = ["#0f172a", accentHex || "#e10600", "#111827", "#f8fafc", "#1e293b"];
    const fgs = ["#ffffff", "#ffffff", "#ffd600", "#0f172a", "#38bdf8"];
    const segW = 512 / sponsors.length;
    g.font = "900 18px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < sponsors.length; i++) {
      g.fillStyle = bgs[i];
      g.fillRect(i * segW + 2, 18, segW - 4, 28);
      g.fillStyle = fgs[i];
      g.fillText(sponsors[i], i * segW + segW * 0.5, 33);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return markSRGB(tex);
  }

  function createCatchFenceTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = "rgba(210,220,235,0.42)";
    g.lineWidth = 2;
    for (let i = 0; i <= 64; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke();
    }
    // Top horizontal tension cable
    g.strokeStyle = "rgba(240,245,255,0.7)";
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 3); g.lineTo(64, 3); g.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return markSRGB(tex);
  }

  function createCrowdTexture(accentHex) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#1d2430";
    g.fillRect(0, 0, 512, 128);
    const rng = makeRng(991);
    const palette = ["#f8fafc", "#ef4444", "#f59e0b", "#3b82f6", "#10b981", "#ec4899", accentHex || "#ffd600", "#94a3b8"];
    // Tiered seat rows + spectator dots
    for (let row = 0; row < 12; row++) {
      const y = row * 10 + 4;
      g.fillStyle = row % 2 === 0 ? "#283242" : "#1f2736";
      g.fillRect(0, y, 512, 9);
      for (let x = 2; x < 510; x += 6) {
        if ((x % 128) < 12) continue; // concrete stairway aisles
        if (rng() < 0.14) continue; // empty seat
        g.fillStyle = palette[Math.floor(rng() * palette.length)];
        g.fillRect(x, y + 1, 4.5, 6);
        g.fillStyle = "#e6b89c";
        g.fillRect(x + 1, y - 1, 2.5, 2.5);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return markSRGB(tex);
  }

  function createPitBuildingTexture(accentHex, isNight) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 160;
    const g = c.getContext("2d");
    g.fillStyle = "#1b212b";
    g.fillRect(0, 0, 512, 160);

    // Top fascia & accent band
    g.fillStyle = "#0e1218";
    g.fillRect(0, 0, 512, 22);
    g.fillStyle = accentHex || "#e10600";
    g.fillRect(0, 22, 512, 5);

    // Upper hospitality glass lounge (Paddock Club)
    const winGrad = g.createLinearGradient(0, 34, 0, 92);
    if (isNight) {
      winGrad.addColorStop(0, "#ffe4ad");
      winGrad.addColorStop(0.5, "#f5be6b");
      winGrad.addColorStop(1, "#7a5b32");
    } else {
      winGrad.addColorStop(0, "#9ec9f5");
      winGrad.addColorStop(0.5, "#4270a3");
      winGrad.addColorStop(1, "#1e3a59");
    }
    for (let i = 0; i < 8; i++) {
      g.fillStyle = winGrad;
      g.fillRect(i * 64 + 6, 36, 52, 54);
      // Window mullions
      g.fillStyle = "#151a22";
      g.fillRect(i * 64 + 31, 36, 2, 54);
      // Balcony railing
      g.fillStyle = "rgba(220,230,242,0.7)";
      g.fillRect(i * 64 + 4, 88, 56, 3);
    }

    // Team garage bays along ground level
    const teamColors = ["#0f224d", "#00d2be", "#dc0000", "#ff8000", "#006f62", "#0090ff", "#005aff", "#52e252"];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "#0d1015";
      g.fillRect(i * 64 + 8, 106, 48, 54);
      g.fillStyle = teamColors[i % teamColors.length];
      g.fillRect(i * 64 + 6, 98, 52, 8);
      // Subtle lit garage interior floor
      g.fillStyle = isNight ? "rgba(235,244,255,0.28)" : "rgba(200,215,235,0.14)";
      g.fillRect(i * 64 + 12, 112, 40, 46);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return markSRGB(tex);
  }

  function createGantryBannerTexture(trackName, accentHex) {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#0d1118";
    g.fillRect(0, 0, 1024, 128);
    // Red & accent top/bottom bars
    g.fillStyle = "#e10600";
    g.fillRect(0, 0, 1024, 14);
    g.fillStyle = accentHex || "#ffd600";
    g.fillRect(0, 114, 1024, 14);
    // Subtle diagonal racing stripes
    g.fillStyle = "rgba(255,255,255,0.06)";
    for (let x = -60; x < 1060; x += 90) {
      g.beginPath();
      g.moveTo(x, 128);
      g.lineTo(x + 36, 0);
      g.lineTo(x + 62, 0);
      g.lineTo(x + 26, 128);
      g.closePath();
      g.fill();
    }
    g.font = "900 54px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#ffffff";
    g.fillText(`APEX GP  •  ${(trackName || "GRAND PRIX").toUpperCase()}`, 512, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return markSRGB(tex);
  }

  function createBrakeBoardTexture(label) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#f8fafc";
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#e10600";
    g.lineWidth = 12;
    g.strokeRect(6, 6, 116, 116);
    g.fillStyle = "#0f172a";
    g.font = "900 54px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label || "100", 64, 68);
    return markSRGB(new THREE.CanvasTexture(c));
  }

  function createDrsBoardTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "#0a1f16";
    g.fillRect(0, 0, 128, 96);
    g.strokeStyle = "#00e676";
    g.lineWidth = 10;
    g.strokeRect(5, 5, 118, 86);
    g.fillStyle = "#00e676";
    g.font = "900 44px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("DRS", 64, 50);
    return markSRGB(new THREE.CanvasTexture(c));
  }

  function createTireSidewallTexture(compound) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#14161a";
    g.fillRect(0, 0, 256, 256);

    const cx = 128, cy = 128;
    const col = TIRE_CSS[compound] || "#ff2b2b";

    // Subtle rubber concentric molding lines
    g.strokeStyle = "rgba(255,255,255,0.06)";
    g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, 114, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, 80, 0, Math.PI * 2); g.stroke();

    // Signature twin F1 sidewall compound arcs!
    g.strokeStyle = col;
    g.lineWidth = 10;
    g.beginPath(); g.arc(cx, cy, 98, -0.95, 0.95); g.stroke();
    g.beginPath(); g.arc(cx, cy, 98, Math.PI - 0.95, Math.PI + 0.95); g.stroke();

    // Small sidewall markings
    g.fillStyle = col;
    g.font = "900 18px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.save(); g.translate(cx, cy - 98); g.fillText("P-ZERO", 0, 0); g.restore();
    g.save(); g.translate(cx, cy + 98); g.rotate(Math.PI); g.fillText("APEX GP", 0, 0); g.restore();

    const tex = new THREE.CanvasTexture(c);
    return markSRGB(tex);
  }

  function createWheelCoverTexture(compound) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    const cx = 64, cy = 64;
    g.fillStyle = "#111419";
    g.fillRect(0, 0, 128, 128);
    // Brushed metallic wheel-cover radial rings
    g.strokeStyle = "rgba(180,195,215,0.22)";
    g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2); g.stroke();
    // 10 recessed metallic aero spokes
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.strokeStyle = i % 2 === 0 ? "#2d3544" : "#1c222d";
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      g.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
      g.stroke();
    }
    // Thin compound ring highlight inside rim edge
    g.strokeStyle = TIRE_CSS[compound] || "#ff2b2b";
    g.lineWidth = 3;
    g.globalAlpha = 0.65;
    g.beginPath(); g.arc(cx, cy, 46, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
    // Inner dark hub
    g.fillStyle = "#0b0d11";
    g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.fill();
    return markSRGB(new THREE.CanvasTexture(c));
  }

  function createRoofTexture(baseHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = baseHex || "#cbd5e1";
    g.fillRect(0, 0, 256, 128);
    // Architectural corrugated steel roof seams & truss ribs
    for (let x = 0; x < 256; x += 16) {
      g.fillStyle = "rgba(15,23,42,0.12)";
      g.fillRect(x, 0, 2, 128);
      g.fillStyle = "rgba(255,255,255,0.10)";
      g.fillRect(x + 2, 0, 2, 128);
    }
    g.fillStyle = "rgba(15,23,42,0.18)";
    g.fillRect(0, 0, 256, 6);
    g.fillRect(0, 122, 256, 6);
    g.fillRect(0, 62, 256, 4);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(3, 1);
    return markSRGB(tex);
  }

  function createHelmetTexture(driver) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = driver.helmet || "#ffffff";
    g.fillRect(0, 0, 256, 128);
    // Top crown accent
    g.fillStyle = driver.helmetTop || "#111111";
    g.fillRect(0, 0, 256, 36);
    // Dynamic racing stripe
    g.fillStyle = driver.helmetStripe || "#e10600";
    g.fillRect(0, 44, 256, 16);
    g.fillRect(0, 96, 256, 10);
    // Dark metallic visor on front half (+X maps around u=0.5)
    g.fillStyle = driver.visor || "#11151d";
    g.fillRect(88, 52, 80, 32);
    // Visor sheen strip
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.fillRect(96, 56, 64, 6);
    // Visor border
    g.strokeStyle = "#111";
    g.lineWidth = 4;
    g.strokeRect(88, 52, 80, 32);
    const tex = new THREE.CanvasTexture(c);
    return markSRGB(tex);
  }

  function createNumberDecalTexture(num, bgHex, fgHex) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 128);
    if (bgHex) {
      g.fillStyle = bgHex;
      g.beginPath();
      g.arc(64, 64, 52, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = fgHex || "#ffffff";
    g.strokeStyle = "rgba(0,0,0,0.65)";
    g.lineWidth = 8;
    g.font = "italic 900 72px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const s = String(num || 1);
    g.strokeText(s, 64, 68);
    g.fillText(s, 64, 68);
    return markSRGB(new THREE.CanvasTexture(c));
  }

  function createSoftShadowTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(64, 32, 8, 64, 32, 60);
    gr.addColorStop(0, "rgba(0,0,0,0.62)");
    gr.addColorStop(0.65, "rgba(0,0,0,0.34)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 64);
    return new THREE.CanvasTexture(c);
  }

  function createCheckeredTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const g = c.getContext("2d");
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 4; y++) {
        g.fillStyle = (x + y) % 2 === 0 ? "#f8fafc" : "#111317";
        g.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    return markSRGB(new THREE.CanvasTexture(c));
  }

  function createWaterTexture(hex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = hex || "#0f4c6e";
    g.fillRect(0, 0, 256, 256);
    const rng = makeRng(441);
    for (let i = 0; i < 420; i++) {
      g.fillStyle = rng() > 0.5 ? "rgba(180,235,255,0.09)" : "rgba(0,20,40,0.12)";
      g.beginPath();
      g.ellipse(rng() * 256, rng() * 256, 14 + rng() * 22, 2.2, 0, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 8);
    return markSRGB(tex);
  }

  function createSkyscraperTexture(isNight, accentHex) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = isNight ? "#0d1424" : "#445468";
    g.fillRect(0, 0, 128, 256);
    const rng = makeRng(512);
    for (let y = 10; y < 248; y += 12) {
      for (let x = 8; x < 120; x += 14) {
        if (isNight) {
          const lit = rng();
          if (lit < 0.25) g.fillStyle = "rgba(255,226,158,0.85)";
          else if (lit < 0.34) g.fillStyle = accentHex || "rgba(0,212,255,0.7)";
          else g.fillStyle = "rgba(30,45,70,0.7)";
        } else {
          g.fillStyle = rng() > 0.3 ? "rgba(165,205,235,0.55)" : "rgba(50,70,95,0.6)";
        }
        g.fillRect(x, y, 8, 6);
      }
    }
    return markSRGB(new THREE.CanvasTexture(c));
  }

  function createSkyDomeTexture(isNight, trackId) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 256);
    if (isNight) {
      grad.addColorStop(0.0, "#03060d");
      grad.addColorStop(0.36, trackId === "abudhabi" ? "#112142" : "#0b1426");
      grad.addColorStop(0.51, trackId === "jeddah" ? "#1c3b54" : "#3a2c1c");
      grad.addColorStop(0.57, "#13131b");
      grad.addColorStop(1.0, "#04060b");
    } else if (trackId === "spa") {
      grad.addColorStop(0.0, "#466892");
      grad.addColorStop(0.40, "#8eaac7");
      grad.addColorStop(0.53, "#dce4ec");
      grad.addColorStop(1.0, "#1f3222");
    } else {
      grad.addColorStop(0.0, "#1657b0");
      grad.addColorStop(0.34, "#5ea6ee");
      grad.addColorStop(0.51, "#f7e8d2");
      grad.addColorStop(0.57, "#d6c8b5");
      grad.addColorStop(1.0, "#253a25");
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    return markSRGB(new THREE.CanvasTexture(c));
  }

  /* -------------------- GEOMETRY HELPERS -------------------- */

  function buildRibbonGeometry(points, halfWidthFn, yHeight, vScale = 0.008, offsetFn = null) {
    const n = points.length;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= n; i++) {
      const p = points[i % n];
      const hw = typeof halfWidthFn === "function" ? halfWidthFn(p, i % n) : halfWidthFn;
      const off = offsetFn ? offsetFn(p, i % n) : 0;
      const cx = p.x + p.nx * off;
      const cz = p.y + p.ny * off;
      const lx = cx - p.nx * hw;
      const lz = cz - p.ny * hw;
      const rx = cx + p.nx * hw;
      const rz = cz + p.ny * hw;
      const v = (i === n ? (points[n - 1].s + 26) : p.s) * vScale;

      positions.push(lx, yHeight, lz, rx, yHeight, rz);
      uvs.push(0, v, 1, v);

      if (i < n) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function buildWallGeometry(points, offsetDist, height, thickness, uScale = 0.0035) {
    const n = points.length;
    const positions = [];
    const uvs = [];
    const indices = [];
    const halfT = thickness * 0.5;

    for (let i = 0; i <= n; i++) {
      const p = points[i % n];
      const s = i === n ? (points[n - 1].s + 26) : p.s;
      const u = s * uScale;
      const inner = offsetDist - halfT;
      const outer = offsetDist + halfT;
      const ix = p.x + p.nx * inner;
      const iz = p.y + p.ny * inner;
      const ox = p.x + p.nx * outer;
      const oz = p.y + p.ny * outer;
      positions.push(
        ix, 0, iz,
        ix, height, iz,
        ox, height, oz,
        ox, 0, oz
      );
      uvs.push(u, 0, u, 1, u, 1, u, 0);
      if (i < n) {
        const a = i * 4;
        const b = a + 4;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
        indices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
        indices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function buildFenceStripGeometry(points, offsetDist, baseH, fenceH, uScale = 0.028) {
    const n = points.length;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= n; i++) {
      const p = points[i % n];
      const s = i === n ? (points[n - 1].s + 26) : p.s;
      const u = s * uScale;
      const x = p.x + p.nx * offsetDist;
      const z = p.y + p.ny * offsetDist;
      positions.push(x, baseH, z, x, baseH + fenceH, z);
      uvs.push(u, 0, u, 1.5);
      if (i < n) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /* Sculpted Rounded Tire Profile (LatheGeometry) */
  function createTireProfileGeometry(radius, halfWidth, bevel) {
    const pts = [
      new THREE.Vector2(radius * 0.56, -halfWidth * 0.94),
      new THREE.Vector2(radius - bevel, -halfWidth),
      new THREE.Vector2(radius, -halfWidth + bevel * 0.85),
      new THREE.Vector2(radius, halfWidth - bevel * 0.85),
      new THREE.Vector2(radius - bevel, halfWidth),
      new THREE.Vector2(radius * 0.56, halfWidth * 0.94),
    ];
    const geo = new THREE.LatheGeometry(pts, 24);
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  /* -------------------- MAIN 3D RENDERER CLASS -------------------- */

  class F1Renderer3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.enabled = false;
      this.camMode = "chase";
      this.scene = null;
      this.camera = null;
      this.renderer = null;
      this.pmrem = null;
      this.envRT = null;
      this.trackGroup = null;
      this.carMeshes = new Map();
      this.pitCrewGroup = null;
      this.pitMemberMeshes = [];
      this.safetyCarMesh = null;
      this.gantryLamps = [];
      this.tutBeads = [];
      this.tutRing = null;
      this.particlePool = [];
      this.camPos = new THREE.Vector3(0, 40, 80);
      this.camLook = new THREE.Vector3(0, 2, 0);
      this.camSnapped = false;
      this.sunLight = null;
      this.hemiLight = null;
      this.ambLight = null;
      this.nightLight = null;
      this.starField = null;
      this.waterTex = null;
      this.curTrackId = null;

      // Shared car textures/geometries (built once for fast 20-car performance!)
      this.carbonTex = null;
      this.shadowTex = null;
      this.tireSidewallTex = {};
      this.rearTireGeo = null;
      this.frontTireGeo = null;
      this.rimGeo = null;

      try {
        if (!window.THREE) return;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight, false);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.02;
        if (THREE.sRGBEncoding !== undefined) {
          this.renderer.outputEncoding = THREE.sRGBEncoding;
        }

        if (THREE.PMREMGenerator) {
          this.pmrem = new THREE.PMREMGenerator(this.renderer);
          this.pmrem.compileEquirectangularShader();
        }

        this.scene = new THREE.Scene();
        this.scene.background = col(0x87b8e8);
        this.scene.fog = new THREE.FogExp2(col(0x87b8e8), 0.00032);

        this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 1.5, 10500);

        // Shared textures & tire geometries
        this.carbonTex = createCarbonTexture();
        this.shadowTex = createSoftShadowTexture();
        this.tireSidewallTex.soft = createTireSidewallTexture("soft");
        this.tireSidewallTex.medium = createTireSidewallTexture("medium");
        this.tireSidewallTex.hard = createTireSidewallTexture("hard");
        this.wheelCoverTex = {
          soft: createWheelCoverTexture("soft"),
          medium: createWheelCoverTexture("medium"),
          hard: createWheelCoverTexture("hard"),
        };
        this.rearTireGeo = createTireProfileGeometry(4.9, 2.85, 0.65);
        this.frontTireGeo = createTireProfileGeometry(4.4, 2.35, 0.55);
        this.rimGeo = new THREE.CylinderGeometry(2.7, 2.7, 0.6, 16);
        this.rimGeo.rotateX(Math.PI / 2);

        // Precompute shared car extruded geometries
        this.carGeos = this.createSharedCarGeometries();

        // Lighting
        this.hemiLight = new THREE.HemisphereLight(0xdff0ff, 0x304a30, 0.9);
        this.scene.add(this.hemiLight);

        this.ambLight = new THREE.AmbientLight(0xffffff, 0.22);
        this.scene.add(this.ambLight);

        this.sunLight = new THREE.DirectionalLight(0xfff4dd, 1.35);
        this.sunLight.position.set(1400, 1900, 1100);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.sunLight.shadow.camera.near = 150;
        this.sunLight.shadow.camera.far = 2600;
        const sc = 420;
        this.sunLight.shadow.camera.left = -sc;
        this.sunLight.shadow.camera.right = sc;
        this.sunLight.shadow.camera.top = sc;
        this.sunLight.shadow.camera.bottom = -sc;
        this.sunLight.shadow.bias = -0.0006;
        this.scene.add(this.sunLight);
        this.scene.add(this.sunLight.target);

        // Subtle rim/track fill light (boosted at night near player)
        this.nightLight = new THREE.PointLight(0xffe6bd, 0, 560, 1.4);
        this.scene.add(this.nightLight);

        // Atmospheric Sky Gradient Dome
        this.skyDome = new THREE.Mesh(
          new THREE.SphereGeometry(5600, 24, 18),
          new THREE.MeshBasicMaterial({ map: createSkyDomeTexture(false, "monza"), side: THREE.BackSide, fog: false })
        );
        this.scene.add(this.skyDome);

        this.sunOrb = new THREE.Mesh(
          new THREE.SphereGeometry(190, 16, 12),
          new THREE.MeshBasicMaterial({ color: 0xfff5cc, fog: false })
        );
        this.sunOrb.position.set(2200, 1300, -2400);
        this.scene.add(this.sunOrb);

        // Night stars
        const starGeo = new THREE.BufferGeometry();
        const starPos = [];
        for (let i = 0; i < 800; i++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = 0.08 + Math.random() * Math.PI * 0.40;
          const r = 4900;
          starPos.push(
            Math.cos(theta) * Math.cos(phi) * r,
            Math.sin(phi) * r + 260,
            Math.sin(theta) * Math.cos(phi) * r
          );
        }
        starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
        this.starField = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 14, sizeAttenuation: true, fog: false }));
        this.starField.visible = false;
        this.scene.add(this.starField);

        // Particle pool
        const pGeo = new THREE.SphereGeometry(1, 6, 5);
        for (let i = 0; i < 160; i++) {
          const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, opacity: 0.9 }));
          m.visible = false;
          this.scene.add(m);
          this.particlePool.push(m);
        }

        // Tutorial guide beads + Max Verstappen beacon ring
        const beadGeo = new THREE.OctahedronGeometry(5.5, 0);
        const beadMat = new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, opacity: 0.85 });
        for (let i = 0; i < 7; i++) {
          const b = new THREE.Mesh(beadGeo, beadMat);
          b.visible = false;
          this.scene.add(b);
          this.tutBeads.push(b);
        }
        this.tutRing = new THREE.Mesh(
          new THREE.RingGeometry(24, 30, 32),
          new THREE.MeshBasicMaterial({ color: 0xffd600, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
        );
        this.tutRing.rotation.x = -Math.PI / 2;
        this.tutRing.visible = false;
        this.scene.add(this.tutRing);

        this.buildSafetyCarMesh();
        this.enabled = true;
      } catch (e) {
        console.warn("3D WebGL unavailable, using 2D fallback:", e);
        this.enabled = false;
      }
    }

    createSharedCarGeometries() {
      // Sculpted Monocoque side-profile extrusion (x: rear -18 -> nose tip +24, y: height)
      const monoShape = new THREE.Shape();
      monoShape.moveTo(-17, 2.2);
      monoShape.lineTo(13, 2.2);
      monoShape.quadraticCurveTo(21, 2.4, 24.2, 2.8); // nose underside
      monoShape.lineTo(24.0, 3.6);                   // nose tip
      monoShape.quadraticCurveTo(17, 5.2, 8.5, 6.9);  // drooping sleek nose slope
      monoShape.lineTo(3.5, 7.1);                    // front bulkhead / cockpit rim
      monoShape.lineTo(-4.0, 7.2);                   // cockpit edge
      monoShape.lineTo(-5.8, 10.6);                  // airbox intake ramp
      monoShape.quadraticCurveTo(-11, 10.2, -16.5, 6.6); // coke-bottle engine cover
      monoShape.lineTo(-18, 4.2);
      monoShape.closePath();
      const monocoque = new THREE.ExtrudeGeometry(monoShape, {
        depth: 6.2,
        bevelEnabled: true,
        bevelThickness: 0.9,
        bevelSize: 0.65,
        bevelSegments: 3,
      });
      monocoque.translate(0, 0, -3.1);
      monocoque.computeVertexNormals();

      // Sculpted tapering downwash sidepod (extruded along Z, beveled smoothly)
      const podShape = new THREE.Shape();
      podShape.moveTo(-13.5, 2.3);
      podShape.lineTo(6.2, 2.3);
      podShape.quadraticCurveTo(8.0, 2.8, 7.8, 5.4);
      podShape.quadraticCurveTo(5.8, 6.8, 2.0, 6.9);
      podShape.quadraticCurveTo(-6.5, 6.4, -14.0, 3.8);
      podShape.closePath();
      const sidepod = new THREE.ExtrudeGeometry(podShape, {
        depth: 4.0,
        bevelEnabled: true,
        bevelThickness: 0.85,
        bevelSize: 0.55,
        bevelSegments: 3,
      });
      sidepod.translate(0, 0, -2.0);
      sidepod.computeVertexNormals();

      // Sculpted Ground-Effect Floor (plan view extruded vertically)
      const floorShape = new THREE.Shape();
      floorShape.moveTo(-19.5, -8.8);
      floorShape.lineTo(7.5, -9.2);
      floorShape.quadraticCurveTo(10.5, -6.5, 11.5, -3.6);
      floorShape.lineTo(11.5, 3.6);
      floorShape.quadraticCurveTo(10.5, 6.5, 7.5, 9.2);
      floorShape.lineTo(-19.5, 8.8);
      floorShape.lineTo(-20.8, 6.4);
      floorShape.lineTo(-20.8, -6.4);
      floorShape.closePath();
      const floor = new THREE.ExtrudeGeometry(floorShape, {
        depth: 0.9,
        bevelEnabled: true,
        bevelThickness: 0.2,
        bevelSize: 0.2,
        bevelSegments: 1,
      });
      floor.rotateX(Math.PI / 2);
      floor.computeVertexNormals();

      // Sculpted Shark Fin on Engine Cover
      const finShape = new THREE.Shape();
      finShape.moveTo(-19.5, 5.6);
      finShape.lineTo(-7.2, 10.6);
      finShape.lineTo(-18.5, 10.2);
      finShape.lineTo(-20.2, 7.2);
      finShape.closePath();
      const sharkFin = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.5,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.1,
        bevelSegments: 1,
      });
      sharkFin.translate(0, 0, -0.25);
      sharkFin.computeVertexNormals();

      // Halo main arch (smooth curved titanium tube!)
      const haloCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.8, 9.1, -3.6),
        new THREE.Vector3(-0.2, 9.9, -4.1),
        new THREE.Vector3(3.6, 9.8, -1.9),
        new THREE.Vector3(4.5, 9.75, 0),
        new THREE.Vector3(3.6, 9.8, 1.9),
        new THREE.Vector3(-0.2, 9.9, 4.1),
        new THREE.Vector3(-4.8, 9.1, 3.6),
      ]);
      const haloArch = new THREE.TubeGeometry(haloCurve, 22, 0.52, 8, false);

      const haloPillarCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(4.5, 9.7, 0),
        new THREE.Vector3(5.6, 8.2, 0),
        new THREE.Vector3(6.8, 6.7, 0),
      ]);
      const haloPillar = new THREE.TubeGeometry(haloPillarCurve, 6, 0.48, 8, false);

      // Swept Front Wing endplate
      const fwEpShape = new THREE.Shape();
      fwEpShape.moveTo(-4.0, 0);
      fwEpShape.lineTo(3.8, 0);
      fwEpShape.quadraticCurveTo(3.5, 2.2, 0.5, 3.9);
      fwEpShape.lineTo(-3.4, 4.3);
      fwEpShape.closePath();
      const fwEndplate = new THREE.ExtrudeGeometry(fwEpShape, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 });
      fwEndplate.translate(0, 0, -0.22);

      // Sculpted Rear Wing endplate
      const rwEpShape = new THREE.Shape();
      rwEpShape.moveTo(-3.2, 0);
      rwEpShape.lineTo(3.0, 0);
      rwEpShape.lineTo(2.4, 8.8);
      rwEpShape.quadraticCurveTo(1.2, 10.6, -2.6, 10.6);
      rwEpShape.lineTo(-3.8, 9.0);
      rwEpShape.closePath();
      const rwEndplate = new THREE.ExtrudeGeometry(rwEpShape, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.09, bevelSegments: 1 });
      rwEndplate.translate(0, 0, -0.25);

      return { monocoque, sidepod, floor, sharkFin, haloArch, haloPillar, fwEndplate, rwEndplate };
    }

    updateEnvironment(isNight, trackId) {
      if (!this.pmrem) return;
      const envTex = createEnvTexture(isNight, trackId);
      const rt = this.pmrem.fromEquirectangular(envTex);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      envTex.dispose();
    }

    resize() {
      if (!this.enabled) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    cycleCamera() {
      const order = ["chase", "tcam", "heli"];
      this.camMode = order[(order.indexOf(this.camMode) + 1) % order.length];
      return this.camMode;
    }

    buildTrack(track) {
      if (!this.enabled || !track) return;
      if (this.trackGroup) {
        this.scene.remove(this.trackGroup);
        this.trackGroup = null;
      }
      this.gantryLamps = [];
      this.pitCrewGroup = null;
      this.pitMemberMeshes = [];
      this.waterTex = null;
      this.curTrackId = track.id;
      this.camSnapped = false;

      const isNight = track.id === "bahrain" || track.id === "jeddah" || track.id === "abudhabi";
      const isStreet = track.id === "monaco" || track.id === "jeddah";
      const isPaintedRunoff = track.id === "abudhabi" || track.id === "jeddah" || track.id === "monaco";
      const th = track.theme;

      this.updateEnvironment(isNight, track.id);

      if (this.skyDome) {
        this.skyDome.material.map = createSkyDomeTexture(isNight, track.id);
        this.skyDome.material.needsUpdate = true;
      }

      if (isNight) {
        const skyCol = track.id === "abudhabi" ? 0x101c34 : 0x080e1a;
        this.scene.background = col(skyCol);
        this.scene.fog = new THREE.FogExp2(col(skyCol), 0.00028);
        this.hemiLight.color.copy(col(0x6d8ec4));
        this.hemiLight.groundColor.copy(col(0x282018));
        this.hemiLight.intensity = 0.52;
        this.ambLight.intensity = 0.18;
        this.sunLight.color.copy(col(0xffdfa8));
        this.sunLight.intensity = 0.92;
        this.nightLight.intensity = 1.65;
        this.starField.visible = true;
        if (this.sunOrb) { this.sunOrb.material.color.copy(col(0xdbeafe)); this.sunOrb.scale.setScalar(0.60); }
      } else {
        const skyCol = track.id === "monaco" ? 0x5aa6ea : track.id === "spa" ? 0x8ea6bf : 0x70b2ea;
        this.scene.background = col(skyCol);
        this.scene.fog = new THREE.FogExp2(col(skyCol), 0.00025);
        this.hemiLight.color.copy(col(0xd8ecff));
        this.hemiLight.groundColor.copy(col(0x284024));
        this.hemiLight.intensity = 0.65;
        this.ambLight.intensity = 0.14;
        this.sunLight.color.copy(col(0xfff1d6));
        this.sunLight.intensity = 1.38;
        this.nightLight.intensity = 0;
        this.starField.visible = false;
        if (this.sunOrb) { this.sunOrb.material.color.copy(col(0xfff5cc)); this.sunOrb.scale.setScalar(1.0); }
      }

      const grp = new THREE.Group();
      this.trackGroup = grp;
      const pts = track.points;
      const nPts = pts.length;
      const runHalf = track.trackWidth * 0.5 + track.runoffWidth;
      const rng = makeRng(track.round * 733 + track.id.length * 41);

      // 1. Wide Textured Terrain Plane
      const groundTex = createGroundTexture(th.ground, th.groundAlt, track.id);
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(16000, 16000),
        new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96, metalness: 0.0 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.7;
      ground.receiveShadow = true;
      grp.add(ground);

      // 2. Animated Rippling Harbor / Lakeside Water
      if (th.water) {
        this.waterTex = createWaterTexture(th.water);
        const water = new THREE.Mesh(
          new THREE.PlaneGeometry(16000, 3600),
          new THREE.MeshStandardMaterial({
            map: this.waterTex,
            color: col(th.water),
            roughness: 0.14,
            metalness: 0.65,
          })
        );
        water.rotation.x = -Math.PI / 2;
        water.position.set(0, -0.35, track.bounds.maxY + 1250);
        grp.add(water);

        // White harbor seawall / quay promenade
        const quay = new THREE.Mesh(
          new THREE.BoxGeometry(8200, 16, 120),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
        );
        quay.position.set(0, 4, track.bounds.maxY + 260);
        grp.add(quay);

        // Luxury white yachts moored along Monaco / Abu Dhabi / Jeddah waterfront!
        if (track.id === "monaco" || track.id === "abudhabi" || track.id === "jeddah") {
          const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.12 });
          const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f2538, roughness: 0.1, metalness: 0.85 });
          const deckMat = new THREE.MeshStandardMaterial({ color: 0x9c6b3b, roughness: 0.7 });
          const yachtCount = track.id === "monaco" ? 14 : 9;
          for (let i = 0; i < yachtCount; i++) {
            const yg = new THREE.Group();
            const len = 90 + rng() * 95;
            const hull = new THREE.Mesh(new THREE.BoxGeometry(len, 16, 30), hullMat);
            hull.position.y = 8;
            yg.add(hull);
            const bow = new THREE.Mesh(new THREE.ConeGeometry(16, 40, 4), hullMat);
            bow.rotation.z = -Math.PI / 2;
            bow.rotation.y = Math.PI / 4;
            bow.position.set(len * 0.5 + 16, 8, 0);
            bow.scale.set(1, 0.7, 1.3);
            yg.add(bow);
            const deck1 = new THREE.Mesh(new THREE.BoxGeometry(len * 0.68, 12, 24), hullMat);
            deck1.position.set(-len * 0.05, 22, 0);
            yg.add(deck1);
            const win = new THREE.Mesh(new THREE.BoxGeometry(len * 0.55, 5, 25), glassMat);
            win.position.set(-len * 0.02, 24, 0);
            yg.add(win);
            const teak = new THREE.Mesh(new THREE.BoxGeometry(len * 0.35, 2, 22), deckMat);
            teak.position.set(len * 0.2, 16.5, 0);
            yg.add(teak);
            if (isNight) {
              const glow = new THREE.Mesh(
                new THREE.BoxGeometry(len * 0.5, 4, 26),
                new THREE.MeshBasicMaterial({ color: 0xffe4ad })
              );
              glow.position.set(-len * 0.04, 22, 0);
              yg.add(glow);
            }
            const yx = track.bounds.minX + 400 + (i / yachtCount) * (track.bounds.maxX - track.bounds.minX - 600);
            const yz = track.bounds.maxY + 460 + (i % 3) * 145 + rng() * 60;
            yg.position.set(yx, 0, yz);
            yg.rotation.y = (rng() - 0.5) * 0.22;
            grp.add(yg);
          }
        }
      }

      // 3. Textured Gravel Traps / Modern Painted FIA Run-off Apron
      const gravelTex = createGravelTexture(th.gravel, isPaintedRunoff, th.accent);
      const gravel = new THREE.Mesh(
        buildRibbonGeometry(pts, runHalf, -0.08, 0.012),
        new THREE.MeshStandardMaterial({ map: gravelTex, roughness: isPaintedRunoff ? 0.85 : 0.98, metalness: 0.0, side: THREE.DoubleSide })
      );
      gravel.receiveShadow = true;
      grp.add(gravel);

      // 4. High-Detail Asphalt Ribbon with Roughness Map & Painted Edge Lines
      const roadTex = createAsphaltTextures(th.asphalt, isStreet);
      const road = new THREE.Mesh(
        buildRibbonGeometry(pts, track.trackWidth * 0.5, 0.22, 0.0085),
        new THREE.MeshStandardMaterial({
          map: roadTex.map,
          roughnessMap: roadTex.roughMap,
          roughness: 0.92,
          metalness: 0.05,
          side: THREE.DoubleSide,
        })
      );
      road.receiveShadow = true;
      grp.add(road);

      // 5. Apex-to-Apex Rubbered Racing Line (follows real optimal track.raceOffset!)
      const raceLineTex = createRacingLineTexture();
      const raceLine = new THREE.Mesh(
        buildRibbonGeometry(pts, track.trackWidth * 0.24, 0.36, 0.01, (p) => p.raceOffset),
        new THREE.MeshStandardMaterial({
          map: raceLineTex,
          transparent: true,
          opacity: 0.62,
          roughness: 0.58,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          side: THREE.DoubleSide,
        })
      );
      raceLine.receiveShadow = true;
      grp.add(raceLine);

      // 6. Heavy Braking Zone Tire Skidmarks
      const skidMat = new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const skidGeo = new THREE.PlaneGeometry(24, 3.2);
      for (let i = 0; i < nPts; i++) {
        const p = pts[i];
        const next = pts[(i + 2) % nPts];
        if (p.targetSpeed - next.targetSpeed > 42 && !p.inPitRange) {
          for (const side of [-1, 1]) {
            const sk = new THREE.Mesh(skidGeo, skidMat);
            sk.rotation.x = -Math.PI / 2;
            const sw = new THREE.Group();
            const lat = p.raceOffset + side * 12;
            sw.position.set(p.x + p.nx * lat, 0.44, p.y + p.ny * lat);
            sw.rotation.y = -Math.atan2(p.ty, p.tx);
            sw.add(sk);
            grp.add(sw);
          }
        }
      }

      // 7. Raised Dual-Tone 3D Apex Curbs + Outer FIA Sausage Curbs
      const curbMatA = new THREE.MeshStandardMaterial({ color: col(th.curbA), roughness: 0.62 });
      const curbMatB = new THREE.MeshStandardMaterial({ color: col(th.curbB), roughness: 0.62 });
      const curbGeo = new THREE.BoxGeometry(27, 1.8, 17);
      const curbBackingGeo = new THREE.BoxGeometry(27, 0.8, 22);
      const curbGreenMat = new THREE.MeshStandardMaterial({ color: col(0x16803c), roughness: 0.85 });
      for (let i = 0; i < nPts; i++) {
        const p = pts[i];
        if (p.curbSide === 0) continue;
        const lat = p.curbSide * (p.width * 0.5 + 7);
        const ang = -Math.atan2(p.ty, p.tx);
        const m = new THREE.Mesh(curbGeo, i % 2 === 0 ? curbMatA : curbMatB);
        m.position.set(p.x + p.nx * lat, 0.72, p.y + p.ny * lat);
        m.rotation.y = ang;
        m.receiveShadow = true;
        grp.add(m);

        // Astroturf strip just outside apex curb
        const astro = new THREE.Mesh(curbBackingGeo, curbGreenMat);
        const alat = p.curbSide * (p.width * 0.5 + 21);
        astro.position.set(p.x + p.nx * alat, 0.3, p.y + p.ny * alat);
        astro.rotation.y = ang;
        grp.add(astro);
      }

      // 8. Glowing Green DRS Zone Edge Strips + DRS Marker Boards
      const drsMat = new THREE.MeshBasicMaterial({ color: 0x00e676 });
      const drsStripGeo = new THREE.BoxGeometry(26, 0.6, 5.2);
      const drsBoardMat = new THREE.MeshBasicMaterial({ map: createDrsBoardTexture() });
      const drsBoardGeo = new THREE.BoxGeometry(3.2, 18, 26);
      for (let i = 0; i < nPts; i++) {
        const p = pts[i];
        const prev = pts[(i - 1 + nPts) % nPts];
        if (p.inDrs) {
          for (const side of [-1, 1]) {
            const s = new THREE.Mesh(drsStripGeo, drsMat);
            const lat = side * (p.width * 0.5 - 11);
            s.position.set(p.x + p.nx * lat, 0.55, p.y + p.ny * lat);
            s.rotation.y = -Math.atan2(p.ty, p.tx);
            grp.add(s);
          }
          // DRS activation board at start of zone!
          if (!prev.inDrs) {
            const side = -track.pitSide;
            const d = p.width * 0.5 + 26;
            const bd = new THREE.Mesh(drsBoardGeo, drsBoardMat);
            bd.position.set(p.x + p.nx * side * d, 11, p.y + p.ny * side * d);
            bd.rotation.y = -Math.atan2(p.ty, p.tx);
            grp.add(bd);
          }
        }
      }

      // 9. Textured Sponsor Barrier Walls + Semi-Transparent Catch Fencing!
      const wallTex = createBarrierWallTexture(th.wall, th.accent, track.id);
      const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.65, metalness: 0.1 });
      const wallH = isStreet ? 15 : 11.5;
      grp.add(new THREE.Mesh(buildWallGeometry(pts, runHalf + 4, wallH, 9), wallMat));
      grp.add(new THREE.Mesh(buildWallGeometry(pts, -(runHalf + 4), wallH, 9), wallMat));

      // Wire catch fencing rising behind barriers
      const fenceTex = createCatchFenceTexture();
      const fenceMat = new THREE.MeshBasicMaterial({
        map: fenceTex,
        transparent: true,
        opacity: isStreet ? 0.8 : 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const fenceH = isStreet ? 28 : 20;
      grp.add(new THREE.Mesh(buildFenceStripGeometry(pts, runHalf + 5, wallH, fenceH), fenceMat));
      grp.add(new THREE.Mesh(buildFenceStripGeometry(pts, -(runHalf + 5), wallH, fenceH), fenceMat));

      // Catch-fence vertical support posts
      const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 });
      const postGeo = new THREE.CylinderGeometry(1.0, 1.2, fenceH, 5);
      for (let i = 0; i < nPts; i += 6) {
        const p = pts[i];
        for (const side of [-1, 1]) {
          const pm = new THREE.Mesh(postGeo, postMat);
          const d = side * (runHalf + 6);
          pm.position.set(p.x + p.nx * d, wallH + fenceH * 0.5, p.y + p.ny * d);
          grp.add(pm);
        }
      }

      // 10. Checkered Start / Finish Line + Realistic Truss Gantry Arch
      const s0 = pts[0];
      const sAng = -Math.atan2(s0.ty, s0.tx);
      const slWrap = new THREE.Group();
      slWrap.position.set(s0.x, 0, s0.y);
      slWrap.rotation.y = sAng;

      const startLine = new THREE.Mesh(
        new THREE.PlaneGeometry(track.trackWidth - 10, 24),
        new THREE.MeshBasicMaterial({ map: createCheckeredTexture() })
      );
      startLine.position.set(0, 0.52, 0);
      startLine.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      slWrap.add(startLine);

      const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e2532, metalness: 0.72, roughness: 0.32 });
      const archHalf = track.trackWidth * 0.5 + 26;
      for (const side of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(16, 78, 16), steelMat);
        pil.position.set(0, 39, side * archHalf);
        slWrap.add(pil);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(26, 6, 26), steelMat);
        foot.position.set(0, 3, side * archHalf);
        slWrap.add(foot);
      }

      const bannerMat = new THREE.MeshStandardMaterial({
        map: createGantryBannerTexture(track.name, th.accent),
        roughness: 0.45,
        metalness: 0.1,
        emissive: isNight ? new THREE.Color(0x222630) : new THREE.Color(0x000000),
      });
      const beamMats = [bannerMat, bannerMat, steelMat, steelMat, steelMat, steelMat];
      const beam = new THREE.Mesh(new THREE.BoxGeometry(20, 22, archHalf * 2 + 24), beamMats);
      beam.position.set(0, 74, 0);
      slWrap.add(beam);

      // Recessed start light pods (5 twin vertical LED lamps!)
      const podMat = new THREE.MeshStandardMaterial({ color: col(0x0b0e14), metalness: 0.5, roughness: 0.4 });
      for (let i = 0; i < 5; i++) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(8, 17, 10), podMat);
        pod.position.set(-12, 56, (i - 2) * 20);
        slWrap.add(pod);
        const lMat = new THREE.MeshBasicMaterial({ color: 0x2a1010 });
        const lampTop = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 10), lMat);
        lampTop.position.set(-16.2, 59.8, (i - 2) * 20);
        slWrap.add(lampTop);
        const lampBot = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 10), lMat);
        lampBot.position.set(-16.2, 51.8, (i - 2) * 20);
        slWrap.add(lampBot);
        this.gantryLamps.push(lampTop);
      }
      grp.add(slWrap);

      // 11. Pit Lane Ribbon + Multi-Story Glass Paddock Club / Pit Building!
      if (track.pitPoints && track.pitPoints.length > 2) {
        const pp = track.pitPoints;
        const pGeo = new THREE.BufferGeometry();
        const pos = [], uvs = [], idx = [];
        for (let i = 0; i < pp.length; i++) {
          const p = pp[i];
          const hw = 32;
          pos.push(p.x - p.nx * hw, 0.25, p.y - p.ny * hw, p.x + p.nx * hw, 0.25, p.y + p.ny * hw);
          uvs.push(0, i * 0.15, 1, i * 0.15);
          if (i < pp.length - 1) {
            const b = i * 2;
            idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
        pGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        pGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        pGeo.setIndex(idx);
        pGeo.computeVertexNormals();
        grp.add(new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: 0x232832, roughness: 0.85 })));

        // Pit box yellow marker
        const bp = pp[track.pitBoxIndex];
        if (bp) {
          const bw = new THREE.Group();
          bw.position.set(bp.x, 0.44, bp.y);
          bw.rotation.y = -Math.atan2(bp.ty, bp.tx);
          const boxMarker = new THREE.Mesh(
            new THREE.PlaneGeometry(88, 44),
            new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
          );
          boxMarker.rotation.x = -Math.PI / 2;
          bw.add(boxMarker);

          // Multi-story Paddock Club / Pit Building behind pit crew!
          const pSide = track.pitSide;
          const bTex = createPitBuildingTexture(th.accent, isNight);
          bTex.repeat.set(3, 1);
          const bFront = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.3, metalness: 0.35 });
          const bSide = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.7 });
          const bldg = new THREE.Mesh(
            new THREE.BoxGeometry(720, 74, 86),
            [bSide, bSide, bSide, bSide, bFront, bFront]
          );
          bldg.position.set(0, 37, pSide * 116);
          bldg.castShadow = true;
          bldg.receiveShadow = true;
          bw.add(bldg);

          // Cantilevered roof deck overhang (architectural corrugated steel texture!)
          const pitRoofTex = createRoofTexture("#94a3b8");
          const deck = new THREE.Mesh(
            new THREE.BoxGeometry(742, 7, 108),
            new THREE.MeshStandardMaterial({ map: pitRoofTex, roughness: 0.55, metalness: 0.25 })
          );
          deck.position.set(0, 76, pSide * 110);
          bw.add(deck);
          grp.add(bw);
        }
      }

      // 12. Multi-Tier Grandstands with Bustling Crowd Texture & Ribbed Roof!
      const crowdTex = createCrowdTexture(th.accent);
      crowdTex.repeat.set(2, 1);
      const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.85 });
      const standBaseMat = new THREE.MeshStandardMaterial({ color: col(0x202733), roughness: 0.8 });
      const standRoofTex = createRoofTexture(th.standRoof || "#cbd5e1");
      const roofMat = new THREE.MeshStandardMaterial({ map: standRoofTex, roughness: 0.52, metalness: 0.2 });
      const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(th.accent) });
      for (const st of track.stands) {
        const sg = new THREE.Group();
        sg.position.set(st.x, 0, st.y);
        sg.rotation.y = -st.angle;

        // Sloped spectator seating bank with crowd dots!
        const bank = new THREE.Mesh(new THREE.BoxGeometry(st.len, 38, st.depth), [standBaseMat, standBaseMat, crowdMat, standBaseMat, crowdMat, crowdMat]);
        bank.position.y = 19;
        bank.castShadow = true;
        sg.add(bank);

        // Angled front crowd tier
        const tier = new THREE.Mesh(new THREE.PlaneGeometry(st.len - 6, 46), crowdMat);
        tier.position.set(0, 22, st.depth * 0.5 + 8);
        tier.rotation.x = -0.68;
        sg.add(tier);

        // Steel roof struts + overhanging cantilevered canopy
        const roof = new THREE.Mesh(new THREE.BoxGeometry(st.len + 16, 6, st.depth + 28), roofMat);
        roof.position.set(0, 50, -4);
        roof.rotation.x = 0.12;
        sg.add(roof);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(st.len + 18, 4.5, 4.5), accentMat);
        trim.position.set(0, 52, st.depth * 0.5 + 9);
        sg.add(trim);
        grp.add(sg);
      }

      // 13. Realistic Circuit-Specific Trees (Palms in desert/harbor, Conifers & Broadleaf elsewhere!)
      const isPalmTrack = track.id === "bahrain" || track.id === "jeddah" || track.id === "abudhabi" || track.id === "monaco";
      const trunkMat = new THREE.MeshStandardMaterial({ color: col(isPalmTrack ? 0x5d442d : 0x453220), roughness: 0.95 });
      const leafMatA = new THREE.MeshStandardMaterial({ color: col(th.treeA), roughness: 0.88 });
      const leafMatB = new THREE.MeshStandardMaterial({ color: col(th.treeB), roughness: 0.88 });
      const palmTrunkGeo = new THREE.CylinderGeometry(2.0, 3.8, 44, 7);
      const palmFrondGeo = new THREE.BoxGeometry(15, 1.3, 5.2);
      const pineTrunkGeo = new THREE.CylinderGeometry(3.2, 4.8, 22, 6);
      const pineCone1 = new THREE.ConeGeometry(20, 32, 8);
      const pineCone2 = new THREE.ConeGeometry(14, 28, 8);
      const roundCrownGeo = new THREE.DodecahedronGeometry(16, 1);

      const pitBp = track.pitPoints && track.pitPoints[track.pitBoxIndex];
      for (const tr of track.trees) {
        // Avoid trees clipping into the Paddock Club pit building!
        if (pitBp && Math.hypot(tr.x - pitBp.x, tr.y - pitBp.y) < 420) continue;
        const s = tr.r / 22;
        const tg = new THREE.Group();
        tg.position.set(tr.x, 0, tr.y);
        if (isPalmTrack) {
          const trunk = new THREE.Mesh(palmTrunkGeo, trunkMat);
          trunk.position.y = 21 * s;
          trunk.rotation.z = (hash2(tr.x) - 0.5) * 0.16;
          trunk.scale.setScalar(s);
          tg.add(trunk);
          for (let f = 0; f < 7; f++) {
            const ang = (f / 7) * Math.PI * 2 + tr.shade;
            const pivot = new THREE.Group();
            pivot.position.set(0, 42 * s, 0);
            pivot.rotation.y = -ang;
            const seg1 = new THREE.Mesh(palmFrondGeo, f % 2 === 0 ? leafMatA : leafMatB);
            seg1.position.set(7.5 * s, 1.5 * s, 0);
            seg1.rotation.z = 0.2;
            seg1.scale.setScalar(s);
            pivot.add(seg1);
            const seg2 = new THREE.Mesh(palmFrondGeo, f % 2 === 0 ? leafMatA : leafMatB);
            seg2.position.set(19.5 * s, -2.5 * s, 0);
            seg2.rotation.z = -0.52;
            seg2.scale.set(s * 0.85, s * 0.85, s * 0.72);
            pivot.add(seg2);
            tg.add(pivot);
          }
        } else if (tr.shade === 0) {
          // Layered pine / conifer
          const trunk = new THREE.Mesh(pineTrunkGeo, trunkMat);
          trunk.position.y = 11 * s;
          trunk.scale.setScalar(s);
          tg.add(trunk);
          const c1 = new THREE.Mesh(pineCone1, leafMatA);
          c1.position.y = 26 * s;
          c1.scale.setScalar(s);
          tg.add(c1);
          const c2 = new THREE.Mesh(pineCone2, leafMatA);
          c2.position.y = 42 * s;
          c2.scale.setScalar(s);
          tg.add(c2);
        } else {
          // Rounded broadleaf (or cherry blossom in Suzuka!)
          const trunk = new THREE.Mesh(pineTrunkGeo, trunkMat);
          trunk.position.y = 11 * s;
          trunk.scale.setScalar(s);
          tg.add(trunk);
          const cr = new THREE.Mesh(roundCrownGeo, leafMatB);
          cr.position.y = 29 * s;
          cr.scale.set(s * 1.1, s * 0.9, s * 1.1);
          tg.add(cr);
        }
        grp.add(tg);
      }

      // 14. Textured 100m / 50m Braking Marker Boards!
      const b100Mat = new THREE.MeshBasicMaterial({ map: createBrakeBoardTexture("100") });
      const b50Mat = new THREE.MeshBasicMaterial({ map: createBrakeBoardTexture("50") });
      const boardGeo = new THREE.BoxGeometry(3.4, 22, 24);
      for (const br of track.boards) {
        const bm = new THREE.Mesh(boardGeo, br.label === "50" ? b50Mat : b100Mat);
        bm.position.set(br.x, 12, br.y);
        bm.rotation.y = -br.angle;
        grp.add(bm);
      }

      // 15. Marshal Posts with Warning Flag Light Panels on Sharp Corners
      const postBoxGeo = new THREE.BoxGeometry(16, 18, 16);
      const postBoxMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
      const flagPanelMat = new THREE.MeshBasicMaterial({ color: 0x00e676 });
      for (let i = 20; i < nPts; i += 44) {
        const p = pts[i];
        if (Math.abs(p.curvature) < 0.0018) continue;
        const side = p.curvature > 0 ? -1 : 1;
        const d = runHalf + 18;
        const mx = p.x + p.nx * side * d;
        const mz = p.y + p.ny * side * d;
        const mp = new THREE.Mesh(postBoxGeo, postBoxMat);
        mp.position.set(mx, 9, mz);
        grp.add(mp);
        const led = new THREE.Mesh(new THREE.BoxGeometry(18, 4, 18), flagPanelMat);
        led.position.set(mx, 19, mz);
        grp.add(led);
      }

      // 16. Horizon Landscapes: Skyscrapers (Night/Street) OR Dunes (Bahrain) OR Rolling Hills!
      if (track.id === "jeddah" || track.id === "abudhabi" || track.id === "monaco") {
        const skyTex = createSkyscraperTexture(isNight, th.accent);
        const bMat = new THREE.MeshStandardMaterial({
          map: skyTex,
          roughness: 0.35,
          metalness: 0.55,
          emissive: isNight ? new THREE.Color(0x161d2e) : new THREE.Color(0x000000),
        });
        const count = track.id === "monaco" ? 42 : 34;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          // Leave harbor side open on water tracks
          if (th.water && Math.sin(ang) > 0.35) continue;
          const dist = 2650 + rng() * 900;
          const h = 190 + rng() * 520;
          const w = 110 + rng() * 140;
          const d = 110 + rng() * 140;
          const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
          b.position.set(Math.cos(ang) * dist, h * 0.5 - 2, Math.sin(ang) * dist);
          b.rotation.y = rng() * Math.PI;
          grp.add(b);
          if (isNight && rng() > 0.55) {
            const beacon = new THREE.Mesh(
              new THREE.SphereGeometry(9, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xff1e16 })
            );
            beacon.position.set(b.position.x, h + 12, b.position.z);
            grp.add(beacon);
          }
        }
      } else {
        // Smooth rolling hills / desert dunes ringing the horizon!
        const hillCol = col(track.id === "bahrain" ? "#6b5034" : th.groundAlt).multiplyScalar(0.88);
        const hillMat = new THREE.MeshStandardMaterial({ color: hillCol, roughness: 0.96 });
        const hillGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
        for (let i = 0; i < 34; i++) {
          const ang = (i / 34) * Math.PI * 2 + rng() * 0.08;
          const dist = 3000 + rng() * 950;
          const rad = 760 + rng() * 680;
          const h = track.id === "bahrain" ? 130 + rng() * 140 : 210 + rng() * 260;
          const hm = new THREE.Mesh(hillGeo, hillMat);
          hm.position.set(Math.cos(ang) * dist, -18, Math.sin(ang) * dist);
          hm.scale.set(rad, h, rad * (0.7 + rng() * 0.5));
          grp.add(hm);
        }
      }

      // 17. Tall 3D Floodlight Pylons on Night Circuits!
      if (isNight) {
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 });
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff8df });
        for (let i = 0; i < nPts; i += 22) {
          const p = pts[i];
          const side = i % 44 === 0 ? -1 : 1;
          const d = p.width * 0.5 + track.runoffWidth + 32;
          const lx = p.x + p.nx * side * d;
          const lz = p.y + p.ny * side * d;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 4.2, 126, 6), poleMat);
          pole.position.set(lx, 63, lz);
          grp.add(pole);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 34), poleMat);
          arm.position.set(lx - p.nx * side * 12, 124, lz - p.ny * side * 12);
          arm.rotation.y = -Math.atan2(p.ty, p.tx);
          grp.add(arm);
          const head = new THREE.Mesh(new THREE.BoxGeometry(28, 10, 6), bulbMat);
          head.position.set(lx - p.nx * side * 14, 123, lz - p.ny * side * 14);
          head.rotation.y = -Math.atan2(p.ty, p.tx);
          grp.add(head);
        }
      }

      // 18. Painted 3D Starting Grid Boxes
      const gridMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
      for (let slot = 0; slot < 20; slot++) {
        const idx = (nPts - 3 - Math.floor(slot / 2) * 2 + nPts) % nPts;
        const gp = pts[idx];
        const lat = (slot % 2 === 0 ? -1 : 1) * (gp.width * 0.23);
        const bw = new THREE.Group();
        bw.position.set(gp.x + gp.nx * lat, 0.44, gp.y + gp.ny * lat);
        bw.rotation.y = -Math.atan2(gp.ty, gp.tx);
        const front = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 28), gridMat);
        front.rotation.x = -Math.PI / 2;
        front.position.set(22, 0, 0);
        bw.add(front);
        for (const s of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.8), gridMat);
          arm.rotation.x = -Math.PI / 2;
          arm.position.set(13, 0, s * 13);
          bw.add(arm);
        }
        grp.add(bw);
      }

      // 19. Red/White FIA Tire Barrier Stacks on Outside of Sharp Corners
      const tbRed = new THREE.MeshStandardMaterial({ color: col(0xc80000), roughness: 0.85 });
      const tbWhite = new THREE.MeshStandardMaterial({ color: col(0xe2e8f0), roughness: 0.85 });
      const tbGeo = new THREE.CylinderGeometry(7.2, 7.2, 13, 12);
      for (let i = 0; i < nPts; i += 2) {
        const p = pts[i];
        if (Math.abs(p.curvature) < 0.0020) continue;
        const outSide = p.curvature > 0 ? -1 : 1;
        const d = p.width * 0.5 + track.runoffWidth - 6;
        const m = new THREE.Mesh(tbGeo, (i / 2) % 2 === 0 ? tbRed : tbWhite);
        m.position.set(p.x + p.nx * outSide * d, 6.5, p.y + p.ny * outSide * d);
        grp.add(m);
      }

      // 20. Overhead Sponsor Footbridges
      const bridgeTex = createGantryBannerTexture("FORMULA 1 • " + (track.country || "GP"), th.accent);
      const bridgeFace = new THREE.MeshStandardMaterial({ map: bridgeTex, roughness: 0.45, metalness: 0.15 });
      const bridgeSide = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.5, metalness: 0.6 });
      for (const frac of [0.32, 0.72]) {
        const bi = Math.floor(nPts * frac);
        const bp = pts[bi];
        if (!bp || Math.abs(bp.curvature) > 0.0012) continue;
        const bg = new THREE.Group();
        bg.position.set(bp.x, 0, bp.y);
        bg.rotation.y = -Math.atan2(bp.ty, bp.tx);
        const span = track.trackWidth + track.runoffWidth * 0.8 + 44;
        for (const s of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(16, 86, 16), bridgeSide);
          leg.position.set(0, 43, s * span * 0.5);
          bg.add(leg);
        }
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(24, 22, span + 18),
          [bridgeFace, bridgeFace, bridgeSide, bridgeSide, bridgeSide, bridgeSide]
        );
        deck.position.set(0, 82, 0);
        bg.add(deck);
        grp.add(bg);
      }

      this.scene.add(grp);
    }

    buildPitCrew3D(pitCrew, team) {
      if (!this.enabled || !pitCrew || !this.trackGroup) return;
      if (this.pitCrewGroup) {
        this.trackGroup.remove(this.pitCrewGroup);
      }
      this.pitMemberMeshes = [];
      const pg = new THREE.Group();
      pg.position.set(pitCrew.x, 0, pitCrew.y);
      pg.rotation.y = -pitCrew.angle;

      const suitCol = new THREE.Color(team.primary);
      const accCol = new THREE.Color(team.accent);
      const side = pitCrew.side;

      // Team Pit Canopy Overhang
      const gar = new THREE.Mesh(
        new THREE.BoxGeometry(126, 36, 36),
        new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.55, metalness: 0.35 })
      );
      gar.position.set(0, 18, side * 56);
      pg.add(gar);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(128, 6, 4),
        new THREE.MeshBasicMaterial({ color: accCol })
      );
      strip.position.set(0, 34, side * 38);
      pg.add(strip);

      // Overhead pit-boom gantry arms
      const boom = new THREE.Mesh(
        new THREE.BoxGeometry(72, 2.2, 28),
        new THREE.MeshStandardMaterial({ color: 0x1f2530, metalness: 0.7, roughness: 0.3 })
      );
      boom.position.set(0, 31, side * 14);
      pg.add(boom);

      // Fresh tire stacks
      [0xff2b2b, 0xffd600, 0xf0f4f8].forEach((c, i) => {
        const st = new THREE.Mesh(
          new THREE.CylinderGeometry(6, 6, 13, 14),
          new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })
        );
        st.position.set(-46 + i * 16, 6.5, side * 36);
        pg.add(st);
      });

      // Mechanics (team-suited with helmets & glowing lollipop!)
      const suitMat = new THREE.MeshStandardMaterial({ color: suitCol, roughness: 0.5 });
      const helmMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.2, metalness: 0.25 });
      for (const m of pitCrew.members) {
        const mg = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 9), suitMat);
        body.position.y = 7;
        mg.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(3.8, 10, 10), helmMat);
        head.position.y = 15.5;
        mg.add(head);
        if (m.role === "lollipop") {
          const disc = new THREE.Mesh(
            new THREE.CylinderGeometry(6, 6, 2, 14),
            new THREE.MeshBasicMaterial({ color: 0xff1717 })
          );
          disc.rotation.x = Math.PI / 2;
          disc.position.set(14, 15, 0);
          disc.visible = false;
          mg.add(disc);
          mg.userData.disc = disc;
        }
        mg.position.set(m.homeX, 0, m.homeY);
        pg.add(mg);
        this.pitMemberMeshes.push(mg);
      }

      this.pitCrewGroup = pg;
      this.trackGroup.add(pg);
    }

    buildCarMesh(car) {
      const t = car.team;
      const g = new THREE.Group();

      // Glossy clearcoat automotive paint + carbon fiber + metallic alloy rims! (properly linearized sRGB!)
      const paintMat = window.THREE.MeshPhysicalMaterial
        ? new THREE.MeshPhysicalMaterial({
            color: col(t.primary),
            metalness: 0.38,
            roughness: 0.22,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
          })
        : new THREE.MeshStandardMaterial({ color: col(t.primary), metalness: 0.4, roughness: 0.22 });

      const secPaintMat = new THREE.MeshStandardMaterial({ color: col(t.secondary), metalness: 0.32, roughness: 0.28 });
      const accMat = new THREE.MeshStandardMaterial({ color: col(t.accent), metalness: 0.25, roughness: 0.26, emissive: col(t.accent), emissiveIntensity: 0.05 });
      const carbonMat = new THREE.MeshStandardMaterial({ map: this.carbonTex, color: col(0x3a404c), metalness: 0.32, roughness: 0.42 });
      const metalMat = new THREE.MeshStandardMaterial({ color: col(0x4b5563), metalness: 0.85, roughness: 0.22 });
      const rimMat = new THREE.MeshStandardMaterial({ map: this.wheelCoverTex[car.tireCompound] || this.wheelCoverTex.soft, metalness: 0.72, roughness: 0.26 });
      const rubberMat = new THREE.MeshStandardMaterial({ color: col(0x16181d), roughness: 0.88, metalness: 0.02 });
      const sideMat = new THREE.MeshBasicMaterial({ map: this.tireSidewallTex[car.tireCompound] || this.tireSidewallTex.soft });

      // Soft radial contact shadow
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(58, 30),
        new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.92, depthWrite: false })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(1, 0.45, 0);
      g.add(sh);

      // 1. Sculpted Ground-Effect Carbon Floor & Rear Diffuser Strakes
      const floor = new THREE.Mesh(this.carGeos.floor, carbonMat);
      floor.position.set(0, 2.4, 0);
      floor.castShadow = true;
      g.add(floor);

      // Floor edge accent strip
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(20, 0.6, 0.6), accMat);
        edge.position.set(-5.5, 2.0, side * 9.0);
        g.add(edge);
        // Rear diffuser vertical strakes
        for (const zOff of [1.8, 4.2, 6.2]) {
          const strake = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 0.35), carbonMat);
          strake.position.set(-19.2, 2.4, side * zOff);
          g.add(strake);
        }
      }

      // 2. Sculpted Monocoque & Tapered Nosecone
      const mono = new THREE.Mesh(this.carGeos.monocoque, paintMat);
      mono.castShadow = true;
      g.add(mono);

      // Racing Number Decal cleanly mounted on sloping nose top!
      const numTex = createNumberDecalTexture(car.driver.num, null, t.primary === "#eceff4" ? "#111827" : "#ffffff");
      const numPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 5.2),
        new THREE.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      numPlane.rotation.order = "ZYX";
      numPlane.rotation.set(-Math.PI / 2, 0, -0.22);
      numPlane.position.set(16.0, 5.95, 0);
      g.add(numPlane);

      // 3. Sculpted Undercut Sidepods + Dark Radiator Intakes + Accent Flashes
      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(this.carGeos.sidepod, paintMat);
        pod.position.set(0, 0, side * 5.6);
        pod.castShadow = true;
        g.add(pod);

        // Dark recessed sidepod cooling inlet
        const inlet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 3.8), new THREE.MeshBasicMaterial({ color: 0x07090d }));
        inlet.position.set(7.9, 4.9, side * 5.6);
        g.add(inlet);

        // Sculpted team accent livery flash
        const flash = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.0, 0.45), accMat);
        flash.position.set(-2.2, 5.7, side * 8.1);
        flash.rotation.z = -0.09;
        g.add(flash);

        // Secondary dark lower undercut accent
        const lowAcc = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.2, 0.5), secPaintMat);
        lowAcc.position.set(-2.8, 3.4, side * 8.0);
        g.add(lowAcc);
      }

      // 4. Shark Fin, Airbox Intake & TV T-Cam Pod
      const fin = new THREE.Mesh(this.carGeos.sharkFin, accMat);
      g.add(fin);

      const intakeHole = new THREE.Mesh(new THREE.CircleGeometry(1.3, 12), new THREE.MeshBasicMaterial({ color: 0x080a0e }));
      intakeHole.rotation.y = Math.PI / 2;
      intakeHole.position.set(-4.9, 9.7, 0);
      g.add(intakeHole);

      const tcamStalk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.2), carbonMat);
      tcamStalk.position.set(-6.0, 11.4, 0);
      g.add(tcamStalk);
      const tcamPod = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 1.3, 5.8),
        new THREE.MeshBasicMaterial({ color: car.isPlayer ? 0xffd600 : 0x11151d })
      );
      tcamPod.position.set(-6.0, 12.2, 0);
      g.add(tcamPod);

      // 5. Recessed Cockpit, Steering Wheel, Multi-Tone Driver Helmet & TubeGeometry Halo!
      const tub = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.8, 5.0), new THREE.MeshBasicMaterial({ color: 0x0a0d12 }));
      tub.position.set(-0.8, 7.2, 0);
      g.add(tub);

      const helmMat = window.THREE.MeshPhysicalMaterial
        ? new THREE.MeshPhysicalMaterial({ map: createHelmetTexture(car.driver), roughness: 0.14, metalness: 0.35, clearcoat: 1.0 })
        : new THREE.MeshStandardMaterial({ map: createHelmetTexture(car.driver), roughness: 0.18, metalness: 0.3 });
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(2.55, 16, 14), helmMat);
      helmet.position.set(-1.3, 8.6, 0);
      helmet.scale.set(1.12, 0.96, 0.96);
      g.add(helmet);

      const haloMat = new THREE.MeshStandardMaterial({ color: col(t.halo || "#15181e"), metalness: 0.72, roughness: 0.24 });
      g.add(new THREE.Mesh(this.carGeos.haloArch, haloMat));
      g.add(new THREE.Mesh(this.carGeos.haloPillar, haloMat));

      // Stalked Aero Wing Mirrors
      for (const side of [-1, 1]) {
        const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 2.2), carbonMat);
        stalk.position.set(4.5, 7.2, side * 5.0);
        g.add(stalk);
        const mir = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 2.8), paintMat);
        mir.position.set(4.8, 7.9, side * 6.0);
        g.add(mir);
      }

      // 6. Multi-Element Sculpted Front Wing + Nose Pylons + Endplates
      const fwMain = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.7, 23.6), carbonMat);
      fwMain.position.set(22.4, 2.1, 0);
      g.add(fwMain);
      const fwFlap = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.55, 22.8), accMat);
      fwFlap.position.set(20.6, 2.9, 0);
      fwFlap.rotation.z = 0.22;
      g.add(fwFlap);
      for (const side of [-1, 1]) {
        const ep = new THREE.Mesh(this.carGeos.fwEndplate, paintMat);
        ep.position.set(21.6, 1.8, side * 12.0);
        g.add(ep);
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 0.5), carbonMat);
        pylon.position.set(21.6, 2.8, side * 1.4);
        g.add(pylon);
      }

      // 7. Sculpted Rear Wing, Central Swan-Neck Pylon, Beam Wing & Animated DRS Flap
      const rwPylon = new THREE.Mesh(new THREE.BoxGeometry(4.0, 6.2, 1.0), carbonMat);
      rwPylon.position.set(-20.4, 6.4, 0);
      g.add(rwPylon);
      const beamWing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.7, 15.0), carbonMat);
      beamWing.position.set(-21.2, 5.4, 0);
      g.add(beamWing);
      const rwMain = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 19.6), carbonMat);
      rwMain.position.set(-21.6, 10.1, 0);
      rwMain.rotation.z = 0.14;
      g.add(rwMain);
      for (const side of [-1, 1]) {
        const rep = new THREE.Mesh(this.carGeos.rwEndplate, paintMat);
        rep.position.set(-21.4, 2.4, side * 10.0);
        g.add(rep);
        // Side endplate tiny rain LEDs
        const eLed = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.0, 0.4), new THREE.MeshBasicMaterial({ color: 0xff1717 }));
        eLed.position.set(-24.8, 6.8, side * 10.0);
        g.add(eLed);
      }
      // DRS upper flap + central actuator pod
      const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.75, 18.8), accMat);
      drsFlap.position.set(-22.2, 12.2, 0);
      g.add(drsFlap);
      const actuator = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 1.0), metalMat);
      actuator.position.set(-22.0, 11.2, 0);
      g.add(actuator);

      // Central FIA Rain/Brake LED + Titanium Exhaust Pipe + Animated ERS Flame Cone
      const brakeLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 2.8, 1.8),
        new THREE.MeshBasicMaterial({ color: 0xff1e16 })
      );
      brakeLed.position.set(-21.6, 4.3, 0);
      brakeLed.visible = false;
      g.add(brakeLed);

      const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 3.2, 10), metalMat);
      exhaustPipe.rotation.z = Math.PI / 2;
      exhaustPipe.position.set(-20.4, 4.6, 0);
      g.add(exhaustPipe);

      const flameGeo = new THREE.ConeGeometry(1.15, 7.5, 10);
      flameGeo.rotateZ(Math.PI / 2);
      const exhaustFlame = new THREE.Mesh(
        flameGeo,
        new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.72 })
      );
      exhaustFlame.position.set(-24.8, 4.6, 0);
      exhaustFlame.visible = false;
      g.add(exhaustFlame);

      // 8. Visible Carbon Wishbone Suspension Arms!
      for (const side of [-1, 1]) {
        // Front wishbones
        for (const dy of [3.5, 5.2]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 7.6), carbonMat);
          arm.position.set(13.2, dy, side * 6.4);
          arm.rotation.y = side * -0.18;
          g.add(arm);
        }
        // Rear wishbones
        for (const dy of [3.4, 5.4]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 7.0), carbonMat);
          arm.position.set(-14.2, dy, side * 6.6);
          arm.rotation.y = side * 0.16;
          g.add(arm);
        }
      }

      // 9. Rounded 18" Slick Tires, Alloy Rims, Center-Lock Nut & Glowing Carbon Brakes
      const wheels = [];
      const nutGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.9, 8);
      nutGeo.rotateX(Math.PI / 2);
      const wheelDefs = [
        { x: -14.8, z: -11.0, front: false },
        { x: -14.8, z:  11.0, front: false },
        { x:  13.2, z: -10.5, front: true },
        { x:  13.2, z:  10.5, front: true },
      ];
      wheelDefs.forEach((wd) => {
        const wWrap = new THREE.Group();
        wWrap.position.set(wd.x, wd.front ? 4.4 : 4.9, wd.z);
        const tire = new THREE.Mesh(wd.front ? this.frontTireGeo : this.rearTireGeo, rubberMat);
        tire.castShadow = true;
        wWrap.add(tire);

        // Sidewall graphic disc (compound colored arc + markings!)
        const sideOffset = wd.z < 0 ? -(wd.front ? 2.40 : 2.90) : (wd.front ? 2.40 : 2.90);
        const sw = new THREE.Mesh(new THREE.CircleGeometry(wd.front ? 4.05 : 4.5, 20), sideMat);
        sw.position.z = sideOffset;
        if (wd.z < 0) sw.rotation.y = Math.PI;
        wWrap.add(sw);

        // Sleek metallic multi-spoke aero wheel cover + center-lock nut
        const rim = new THREE.Mesh(new THREE.CircleGeometry(wd.front ? 2.55 : 2.85, 18), rimMat);
        rim.position.z = sideOffset * 1.01;
        if (wd.z < 0) rim.rotation.y = Math.PI;
        wWrap.add(rim);

        const nut = new THREE.Mesh(nutGeo, new THREE.MeshBasicMaterial({ color: wd.z < 0 ? 0xe10600 : 0x2563eb }));
        nut.position.z = sideOffset * 1.03;
        wWrap.add(nut);

        // Tucked inner wheel brake-duct eyebrow deflector (follows tire curve!)
        if (wd.front) {
          const brow = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 1.4), carbonMat);
          brow.position.set(-1.4, 3.6, wd.z < 0 ? 2.3 : -2.3);
          brow.rotation.z = 0.55;
          wWrap.add(brow);
        }

        // Glowing Carbon-Ceramic Brake Disc inside front wheels!
        let brakeGlow = null;
        if (wd.front) {
          brakeGlow = new THREE.Mesh(
            new THREE.CylinderGeometry(2.65, 2.65, 4.85, 14),
            new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.92 })
          );
          brakeGlow.rotation.x = Math.PI / 2;
          brakeGlow.visible = false;
          wWrap.add(brakeGlow);
        }

        g.add(wWrap);
        wheels.push({ wrap: wWrap, spin: tire, side: sw, front: wd.front, brakeGlow });
      });

      g.userData = { drsFlap, brakeLed, exhaustFlame, wheels, sideMat, curCompound: car.tireCompound, helmet };
      this.scene.add(g);
      return g;
    }

    buildSafetyCarMesh() {
      const g = new THREE.Group();
      const paint = window.THREE.MeshPhysicalMaterial
        ? new THREE.MeshPhysicalMaterial({ color: 0xdbe2ec, metalness: 0.65, roughness: 0.2, clearcoat: 1.0 })
        : new THREE.MeshStandardMaterial({ color: 0xdbe2ec, metalness: 0.65, roughness: 0.22 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x0f1722, metalness: 0.9, roughness: 0.1 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0x00a896 });

      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(56, 30),
        new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.9, depthWrite: false })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.45;
      g.add(sh);

      const body = new THREE.Mesh(new THREE.BoxGeometry(46, 7.6, 20.5), paint);
      body.position.y = 6.0;
      g.add(body);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(16, 4.2, 18.8), paint);
      hood.position.set(17, 6.8, 0);
      hood.rotation.z = -0.14;
      g.add(hood);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(22, 6.4, 16.5), glass);
      cabin.position.set(-2.5, 12.2, 0);
      g.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(15, 1.4, 15.8), paint);
      roof.position.set(-3, 15.6, 0);
      g.add(roof);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(46.5, 1.4, 5.2), stripeMat);
      stripe.position.set(0, 10.1, 0);
      g.add(stripe);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.9, 19.5), new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.4 }));
      wing.position.set(-21.5, 12.2, 0);
      g.add(wing);

      // Headlights & Taillights
      for (const s of [-1, 1]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 4.2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        hl.position.set(24.5, 6.2, s * 6.8);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 4.4), new THREE.MeshBasicMaterial({ color: 0xff1e16 }));
        tl.position.set(-23.2, 7.2, s * 6.8);
        g.add(tl);
      }

      // Roof flashing LED light bar
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 3.0, 13.5),
        new THREE.MeshBasicMaterial({ color: 0xffaa00 })
      );
      bar.position.set(-2.5, 17.6, 0);
      g.add(bar);

      // 4 GT alloy wheels
      const wt = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.85 });
      for (const wd of [[-14.5, -10.5], [-14.5, 10.5], [14.0, -10.5], [14.0, 10.5]]) {
        const wm = new THREE.Mesh(this.frontTireGeo, wt);
        wm.position.set(wd[0], 4.4, wd[1]);
        g.add(wm);
      }

      g.userData = { lightBar: bar };
      g.visible = false;
      this.scene.add(g);
      this.safetyCarMesh = g;
    }

    renderFrame(state) {
      if (!this.enabled) return;
      const { track, cars, player, pitCrew, safetyCar, particles, phase, tutorialActive, maxLeader, dt } = state;
      if (!track) return;
      if (this.curTrackId !== track.id) this.buildTrack(track);

      // Animate harbor / lakeside water ripples
      if (this.waterTex) {
        this.waterTex.offset.x += dt * 0.018;
        this.waterTex.offset.y += dt * 0.010;
      }

      // Sync cars
      const activeSet = new Set(cars);
      for (const [car, mesh] of this.carMeshes.entries()) {
        if (!activeSet.has(car)) {
          this.scene.remove(mesh);
          this.carMeshes.delete(car);
        }
      }
      for (const car of cars) {
        let m = this.carMeshes.get(car);
        if (!m) {
          m = this.buildCarMesh(car);
          this.carMeshes.set(car, m);
        }
        m.position.set(car.x, 0, car.y);
        m.rotation.y = -car.angle;

        // Realistic suspension body roll & pitch
        const targetRoll = clamp(-car.steerAngle * (car.speed / 700) * 0.14, -0.09, 0.09);
        const targetPitch = clamp((car.throttle * 0.025) - (car.brake * 0.045), -0.05, 0.03);
        m.rotation.x = lerp(m.rotation.x, targetRoll, clamp(dt * 10, 0, 1));
        m.rotation.z = lerp(m.rotation.z, targetPitch, clamp(dt * 10, 0, 1));

        // Animated DRS flap
        if (m.userData.drsFlap) {
          m.userData.drsFlap.rotation.z = lerp(m.userData.drsFlap.rotation.z, car.drsActive ? 0.58 : -0.18, clamp(dt * 14, 0, 1));
        }
        // Rear brake LED
        m.userData.brakeLed.visible = car.brake > 0.35;
        // ERS / exhaust shift flames
        if (m.userData.exhaustFlame) {
          const ef = m.userData.exhaustFlame;
          const showErs = car.ersActive && car.throttle > 0.2;
          const showShift = !showErs && car.throttle > 0.88 && car.speed > 560 && Math.random() < 0.2;
          ef.visible = showErs || showShift;
          if (ef.visible) {
            ef.material.color.setHex(showErs ? 0x00e5ff : 0xff7b00);
            ef.scale.set(0.8 + Math.random() * 0.65, 1, 1);
          }
        }
        // Swap tire sidewall texture only when compound actually changes
        if (m.userData.curCompound !== car.tireCompound) {
          m.userData.curCompound = car.tireCompound;
          m.userData.sideMat.map = this.tireSidewallTex[car.tireCompound] || this.tireSidewallTex.soft;
          m.userData.sideMat.needsUpdate = true;
        }
        // Wheel steering, spin & brake glow
        for (const w of m.userData.wheels) {
          if (w.front) w.wrap.rotation.y = -car.steerAngle;
          if (w.brakeGlow) w.brakeGlow.visible = car.brake > 0.45 && car.speed > 180;
          w.side.rotation.z -= car.speed * dt * 0.08;
        }
      }

      // Sync Pit Crew
      if (pitCrew) {
        if (!this.pitCrewGroup) {
          this.buildPitCrew3D(pitCrew, player ? player.team : window.F1Teams.byId("redbull"));
        }
        const releasing = pitCrew.state === "release";
        const working = pitCrew.state === "work";
        for (let i = 0; i < this.pitMemberMeshes.length; i++) {
          const mg = this.pitMemberMeshes[i];
          const src = pitCrew.members[i];
          if (!src) continue;
          mg.position.set(src.x, 0, src.y);
          mg.rotation.y = -src.ang;
          if (mg.userData.disc) {
            mg.userData.disc.visible = working || releasing;
            mg.userData.disc.material.color.setHex(releasing ? 0x00e676 : 0xff1717);
          }
        }
      }

      // Sync Safety Car
      if (this.safetyCarMesh) {
        this.safetyCarMesh.visible = !!safetyCar;
        if (safetyCar) {
          this.safetyCarMesh.position.set(safetyCar.x, 0, safetyCar.y);
          this.safetyCarMesh.rotation.y = -safetyCar.angle;
          const blink = Math.sin(safetyCar.flashPhase) > 0;
          this.safetyCarMesh.userData.lightBar.material.color.setHex(
            safetyCar.leaving ? 0x00e676 : (blink ? 0xffbb00 : 0xff4500)
          );
        }
      }

      // Sync Gantry 5 Start Lights
      if (state.gantryLights) {
        const { onCount, go } = state.gantryLights;
        this.gantryLamps.forEach((lamp, i) => {
          lamp.material.color.setHex(go ? 0x00e676 : (i < onCount ? 0xff1717 : 0x261212));
        });
      }

      // Sync Tutorial beacons
      const showTut = tutorialActive && maxLeader && player;
      this.tutRing.visible = !!showTut;
      if (showTut) {
        this.tutRing.position.set(maxLeader.x, 1.5, maxLeader.y);
        const s = 1 + Math.sin(performance.now() * 0.008) * 0.1;
        this.tutRing.scale.set(s, s, 1);
      }
      const pulse = (performance.now() * 0.004) % 1;
      for (let i = 0; i < this.tutBeads.length; i++) {
        const b = this.tutBeads[i];
        b.visible = !!showTut;
        if (showTut) {
          const f = clamp((i + 0.5 + pulse * 0.8) / this.tutBeads.length, 0.1, 0.92);
          b.position.set(
            lerp(player.x, maxLeader.x, f),
            8 + Math.sin(f * Math.PI) * 6,
            lerp(player.y, maxLeader.y, f)
          );
          b.rotation.y += dt * 3;
        }
      }

      // Sync particles
      for (let i = 0; i < this.particlePool.length; i++) {
        const m = this.particlePool[i];
        const p = particles[i];
        if (p) {
          m.visible = true;
          m.position.set(p.x, 3.5 + (1 - p.life / p.maxLife) * 7, p.y);
          m.scale.setScalar(Math.max(1.2, p.r * 1.15));
          m.material.color.set(p.color.startsWith("rgba") ? "#e8edf3" : p.color);
          m.material.opacity = clamp(p.life / p.maxLife, 0, 1);
        } else {
          m.visible = false;
        }
      }

      // Update camera & moving shadow/night light
      if (player) {
        this.sunLight.position.set(player.x + 280, 520, player.y + 240);
        this.sunLight.target.position.set(player.x, 0, player.y);
        if (this.nightLight) {
          this.nightLight.position.set(player.x, 75, player.y);
        }
        const fx = Math.cos(player.angle);
        const fz = Math.sin(player.angle);
        const smooth = clamp(dt * 8.5, 0, 1);

        if (phase === "menu") {
          const t = performance.now() * 0.00022;
          const sway = Math.sin(t) * 0.55;
          const bx = Math.cos(player.angle + sway) * 125;
          const bz = Math.sin(player.angle + sway) * 125;
          const desiredPos = new THREE.Vector3(player.x - bx, 46, player.y - bz);
          const desiredLook = new THREE.Vector3(player.x + fx * 105, 11, player.y + fz * 105);
          if (!this.camSnapped) {
            this.camPos.copy(desiredPos);
            this.camLook.copy(desiredLook);
            this.camSnapped = true;
          } else {
            this.camPos.lerp(desiredPos, clamp(dt * 4, 0, 1));
            this.camLook.lerp(desiredLook, clamp(dt * 5, 0, 1));
          }
          this.camera.fov = 56;
        } else if (this.camMode === "tcam") {
          const desiredPos = new THREE.Vector3(player.x - fx * 6, 15.8, player.y - fz * 6);
          const desiredLook = new THREE.Vector3(player.x + fx * 150, 7.5, player.y + fz * 150);
          this.camPos.copy(desiredPos);
          this.camLook.lerp(desiredLook, clamp(dt * 18, 0, 1));
          this.camSnapped = true;
          this.camera.fov = lerp(this.camera.fov, 68 + (player.ersActive ? 7 : 0), clamp(dt * 5, 0, 1));
        } else if (this.camMode === "heli") {
          const desiredPos = new THREE.Vector3(player.x - fx * 190, 195, player.y - fz * 190);
          const desiredLook = new THREE.Vector3(player.x + fx * 65, 5, player.y + fz * 65);
          if (!this.camSnapped) { this.camPos.copy(desiredPos); this.camLook.copy(desiredLook); this.camSnapped = true; }
          else { this.camPos.lerp(desiredPos, smooth * 0.7); this.camLook.lerp(desiredLook, smooth); }
          this.camera.fov = lerp(this.camera.fov, 54, clamp(dt * 5, 0, 1));
        } else {
          const backDist = 68 + (player.speed / 1000) * 18 + (player.ersActive ? 10 : 0);
          const desiredPos = new THREE.Vector3(player.x - fx * backDist, 26 + (player.speed / 1000) * 6, player.y - fz * backDist);
          const desiredLook = new THREE.Vector3(player.x + fx * 85, 8.5, player.y + fz * 85);
          if (!this.camSnapped) { this.camPos.copy(desiredPos); this.camLook.copy(desiredLook); this.camSnapped = true; }
          else { this.camPos.lerp(desiredPos, smooth); this.camLook.lerp(desiredLook, clamp(dt * 11, 0, 1)); }
          this.camera.fov = lerp(this.camera.fov, 56 + (player.speed / 1000) * 10 + (player.ersActive ? 6 : 0), clamp(dt * 5, 0, 1));
        }

        this.camera.updateProjectionMatrix();
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.F1Renderer3D = F1Renderer3D;
})();
