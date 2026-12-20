/* =====================================================================
 * APEX GP — Complete 10-Circuit Formula 1 World Calendar
 * Generates smooth, uniformly resampled closed Catmull-Rom circuits
 * with optimal racing lines, curbs, DRS zones, pit lanes & themes.
 * ===================================================================== */

(function () {
  const TRACK_DEFS = [
    {
      id: "bahrain",
      round: 1,
      name: "Bahrain GP",
      country: "Sakhir",
      lengthLabel: "5.41 km",
      style: "Desert Night",
      trackWidth: 168,
      runoffWidth: 112,
      theme: {
        ground: "#4d3e2d",
        groundAlt: "#453728",
        asphalt: "#272c35",
        asphaltEdge: "#565e6b",
        gravel: "#a88d67",
        curbA: "#e10600",
        curbB: "#f8fafc",
        wall: "#e2e8f0",
        accent: "#f59e0b",
        water: null,
        treeA: "#5a6b32",
        treeB: "#6b7d3b",
        standRoof: "#ede9df",
      },
      controlPoints: [
        [-880,  760],
        [   0,  760],
        [ 960,  760],
        [1560,  720],
        [1680,  420],
        [1360,  220],
        [1040,  160],
        [1180, -140],
        [1480, -480],
        [1240, -780],
        [ 760, -760],
        [ 420, -460],
        [ 100, -340],
        [-220, -560],
        [-580, -780],
        [-1140,-720],
        [-1440,-380],
        [-1200,  20],
        [-1460, 360],
        [-1380, 690],
      ],
      drsZones: [[0.01, 0.14], [0.54, 0.67]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "jeddah",
      round: 2,
      name: "Jeddah Corniche",
      country: "Saudi Arabia",
      lengthLabel: "6.17 km",
      style: "Night Street",
      trackWidth: 152,
      runoffWidth: 64,
      theme: {
        ground: "#202b36",
        groundAlt: "#1b252e",
        asphalt: "#232830",
        asphaltEdge: "#4e5866",
        gravel: "#475569",
        curbA: "#00c853",
        curbB: "#f8fafc",
        wall: "#cbd5e1",
        accent: "#00e676",
        water: "#0c354f",
        treeA: "#22573e",
        treeB: "#2b6b4c",
        standRoof: "#d6e0ec",
      },
      controlPoints: [
        [-940,  760],
        [   0,  760],
        [ 960,  760],
        [1680,  700],
        [1920,  360],
        [1620,   80],
        [1360,  -40],
        [1600, -340],
        [1380, -680],
        [ 900, -760],
        [ 440, -640],
        [  60, -780],
        [-420, -740],
        [-840, -560],
        [-1280,-720],
        [-1680,-460],
        [-1520, -60],
        [-1740, 280],
        [-1460, 680],
      ],
      drsZones: [[0.01, 0.14], [0.42, 0.56]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "melbourne",
      round: 3,
      name: "Albert Park",
      country: "Australia",
      lengthLabel: "5.28 km",
      style: "Lakeside Park",
      trackWidth: 164,
      runoffWidth: 96,
      theme: {
        ground: "#245436",
        groundAlt: "#1f4a2f",
        asphalt: "#2c323b",
        asphaltEdge: "#4c5664",
        gravel: "#9fa89c",
        curbA: "#ff6d00",
        curbB: "#ffffff",
        wall: "#e2e8f0",
        accent: "#ffd600",
        water: "#16628c",
        treeA: "#1b5e2a",
        treeB: "#2a7538",
        standRoof: "#e8edf3",
      },
      controlPoints: [
        [-860,  780],
        [   0,  780],
        [ 900,  780],
        [1480,  680],
        [1660,  340],
        [1320,  100],
        [1420, -240],
        [1240, -640],
        [ 800, -820],
        [ 280, -720],
        [-180, -820],
        [-700, -760],
        [-1140,-540],
        [-1480,-220],
        [-1300, 140],
        [-1520, 460],
        [-1260, 740],
      ],
      drsZones: [[0.01, 0.13], [0.46, 0.59]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "suzuka",
      round: 4,
      name: "Suzuka Circuit",
      country: "Japan",
      lengthLabel: "5.81 km",
      style: "Technical Esses",
      trackWidth: 158,
      runoffWidth: 102,
      theme: {
        ground: "#244c2e",
        groundAlt: "#204328",
        asphalt: "#2b3038",
        asphaltEdge: "#495260",
        gravel: "#aba293",
        curbA: "#e10600",
        curbB: "#ffffff",
        wall: "#dbe2ec",
        accent: "#ff4081",
        water: null,
        treeA: "#2a6933",
        treeB: "#e58fb0", // subtle cherry blossom canopy accent!
        standRoof: "#eef2f6",
      },
      controlPoints: [
        [-840,  780],
        [   0,  780],
        [ 940,  780],
        [1580,  680],
        [1780,  340],
        [1460,  140],
        [1140,   80],
        [1340, -180],
        [1060, -400],
        [1320, -680],
        [ 860, -860],
        [ 320, -780],
        [-120, -560],
        [-580, -820],
        [-1160,-740],
        [-1560,-360],
        [-1280, -40],
        [-1440, 320],
        [-1240, 680],
      ],
      drsZones: [[0.01, 0.14], [0.58, 0.70]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "monaco",
      round: 5,
      name: "Monaco Harbour",
      country: "Monte Carlo",
      lengthLabel: "3.34 km",
      style: "Tight Street",
      trackWidth: 144,
      runoffWidth: 46,
      theme: {
        ground: "#2f3640",
        groundAlt: "#353d49",
        asphalt: "#272c34",
        asphaltEdge: "#5c6675",
        gravel: "#48515e",
        curbA: "#e10600",
        curbB: "#ffffff",
        wall: "#f0f3f7",
        accent: "#00d4ff",
        water: "#0f4c6e",
        treeA: "#2a6f47",
        treeB: "#368a58",
        standRoof: "#dce3ec",
      },
      controlPoints: [
        [-780,  700],
        [   0,  700],
        [ 860,  700],
        [1340,  640],
        [1520,  360],
        [1320,  110],
        [ 960,  120],
        [ 860, -140],
        [1240, -320],
        [1380, -640],
        [1020, -820],
        [ 620, -620],
        [ 320, -820],
        [-180, -760],
        [-420, -440],
        [-840, -480],
        [-1180,-740],
        [-1480,-480],
        [-1320, -80],
        [-1520, 260],
        [-1320, 620],
      ],
      drsZones: [[0.01, 0.13], [0.52, 0.62]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "silverstone",
      round: 6,
      name: "Silverstone GP",
      country: "United Kingdom",
      lengthLabel: "5.89 km",
      style: "Fast & Flowing",
      trackWidth: 164,
      runoffWidth: 118,
      theme: {
        ground: "#264e32",
        groundAlt: "#22462d",
        asphalt: "#2d323b",
        asphaltEdge: "#4c5563",
        gravel: "#aba291",
        curbA: "#e10600",
        curbB: "#ffffff",
        wall: "#d0d7e2",
        accent: "#2979ff",
        water: null,
        treeA: "#1c4d25",
        treeB: "#296935",
        standRoof: "#e3e8f0",
      },
      controlPoints: [
        [-700,  860],
        [ 200,  860],
        [1050,  860],
        [1620,  760],
        [1820,  420],
        [1520,  160],
        [1240,  100],
        [1180, -220],
        [1480, -520],
        [1240, -880],
        [ 760, -900],
        [ 440, -520],
        [ 140, -400],
        [-140, -760],
        [-580, -920],
        [-1020,-680],
        [-1060,-280],
        [-1440,-160],
        [-1680, 180],
        [-1460, 620],
        [-1140, 820],
      ],
      drsZones: [[0.01, 0.13], [0.57, 0.69]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "spa",
      round: 7,
      name: "Spa-Francorchamps",
      country: "Belgium",
      lengthLabel: "7.00 km",
      style: "Ardennes Forest",
      trackWidth: 162,
      runoffWidth: 112,
      theme: {
        ground: "#1d3b24",
        groundAlt: "#19331f",
        asphalt: "#292e36",
        asphaltEdge: "#4a5361",
        gravel: "#9a958b",
        curbA: "#e10600",
        curbB: "#ffd600",
        wall: "#cbd5e1",
        accent: "#ffd600",
        water: null,
        treeA: "#163d1e",
        treeB: "#20522a",
        standRoof: "#d6dbe3",
      },
      controlPoints: [
        [-940,  780],
        [   0,  780],
        [ 980,  780],
        [1680,  720],
        [1920,  380],
        [1660,  -40],
        [1780, -420],
        [1360, -820],
        [ 740, -880],
        [ 220, -640],
        [-280, -840],
        [-880, -760],
        [-1440,-560],
        [-1740,-160],
        [-1400,  80],
        [-1520, 440],
        [-1320, 720],
      ],
      drsZones: [[0.01, 0.15], [0.46, 0.60]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "monza",
      round: 8,
      name: "Monza Royale",
      country: "Italy",
      lengthLabel: "5.79 km",
      style: "High-Speed",
      trackWidth: 168,
      runoffWidth: 110,
      theme: {
        ground: "#244729",
        groundAlt: "#1f3e24",
        asphalt: "#2c313a",
        asphaltEdge: "#444c59",
        gravel: "#b59b72",
        curbA: "#e10600",
        curbB: "#f5f7fa",
        wall: "#c8d0da",
        accent: "#00b460",
        water: null,
        treeA: "#1b5e20",
        treeB: "#2e7d32",
        standRoof: "#d6dbe3",
      },
      controlPoints: [
        [-900,  720],
        [   0,  720],
        [ 980,  720],
        [1680,  710],
        [1880,  510],
        [1760,  220],
        [1460,  160],
        [1300,  -40],
        [1140, -410],
        [ 860, -760],
        [ 320, -820],
        [ -20, -640],
        [-340, -760],
        [-840, -780],
        [-1380,-620],
        [-1520,-260],
        [-1260, -40],
        [-1340, 260],
        [-1560, 480],
        [-1420, 700],
      ],
      drsZones: [[0.01, 0.14], [0.44, 0.57]],
      pitSide: -1,
      pitRange: [0.89, 0.11],
    },
    {
      id: "interlagos",
      round: 9,
      name: "Interlagos GP",
      country: "Brazil",
      lengthLabel: "4.31 km",
      style: "Samba Infield",
      trackWidth: 162,
      runoffWidth: 100,
      theme: {
        ground: "#2b522c",
        groundAlt: "#254726",
        asphalt: "#2c3138",
        asphaltEdge: "#4e5662",
        gravel: "#a5967d",
        curbA: "#00c853",
        curbB: "#ffd600",
        wall: "#e2e8f0",
        accent: "#00e676",
        water: null,
        treeA: "#1c5725",
        treeB: "#2b7334",
        standRoof: "#e5e9f0",
      },
      controlPoints: [
        [-820,  760],
        [   0,  760],
        [ 880,  760],
        [1420,  620],
        [1520,  260],
        [1200,  -40],
        [ 880,  -80],
        [ 960, -420],
        [1280, -680],
        [ 840, -820],
        [ 240, -760],
        [-220, -480],
        [-640, -760],
        [-1180,-680],
        [-1420,-320],
        [-1180,  80],
        [-1420, 420],
        [-1180, 720],
      ],
      drsZones: [[0.01, 0.14], [0.49, 0.61]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
    {
      id: "abudhabi",
      round: 10,
      name: "Abu Dhabi GP",
      country: "Yas Marina",
      lengthLabel: "5.28 km",
      style: "Twilight Finale",
      trackWidth: 166,
      runoffWidth: 96,
      theme: {
        ground: "#242c3c",
        groundAlt: "#1e2533",
        asphalt: "#242a34",
        asphaltEdge: "#495466",
        gravel: "#7e7366",
        curbA: "#00d4ff",
        curbB: "#f8fafc",
        wall: "#d6e2f0",
        accent: "#00d4ff",
        water: "#0f3f63",
        treeA: "#2a5244",
        treeB: "#386b59",
        standRoof: "#dce6f2",
      },
      controlPoints: [
        [-900,  760],
        [   0,  760],
        [ 960,  760],
        [1620,  680],
        [1760,  340],
        [1420,   80],
        [1560, -280],
        [1360, -660],
        [ 820, -820],
        [ 200, -780],
        [-420, -780],
        [-1020,-740],
        [-1460,-460],
        [-1420, -60],
        [-1160, 120],
        [-1420, 420],
        [-1280, 720],
      ],
      drsZones: [[0.01, 0.14], [0.46, 0.62]],
      pitSide: -1,
      pitRange: [0.90, 0.10],
    },
  ];

  // Uniform Catmull-Rom interpolation helper
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ];
  }

  function isNormInRange(u, a, b) {
    if (a <= b) return u >= a && u <= b;
    return u >= a || u <= b;
  }

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function buildTrack(def) {
    const cps = def.controlPoints;
    const nCp = cps.length;
    const dense = [];
    const subSteps = 28;

    for (let i = 0; i < nCp; i++) {
      const p0 = cps[(i - 1 + nCp) % nCp];
      const p1 = cps[i];
      const p2 = cps[(i + 1) % nCp];
      const p3 = cps[(i + 2) % nCp];
      for (let j = 0; j < subSteps; j++) {
        dense.push(catmullRom(p0, p1, p2, p3, j / subSteps));
      }
    }

    // Arc length table
    const arc = [0];
    let totalLen = 0;
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1];
      const b = dense[i % dense.length];
      totalLen += Math.hypot(b[0] - a[0], b[1] - a[1]);
      arc.push(totalLen);
    }

    // Resample uniformly every ~26px
    const spacing = 26;
    const count = Math.round(totalLen / spacing);
    const points = [];
    let denseIdx = 0;

    for (let i = 0; i < count; i++) {
      const targetS = (i / count) * totalLen;
      while (denseIdx < dense.length - 1 && arc[denseIdx + 1] < targetS) {
        denseIdx++;
      }
      const segLen = Math.max(0.0001, arc[denseIdx + 1] - arc[denseIdx]);
      const frac = (targetS - arc[denseIdx]) / segLen;
      const a = dense[denseIdx];
      const b = dense[(denseIdx + 1) % dense.length];
      points.push({
        x: a[0] + (b[0] - a[0]) * frac,
        y: a[1] + (b[1] - a[1]) * frac,
        s: targetS,
        u: i / count,
        tx: 1,
        ty: 0,
        nx: 0,
        ny: 1,
        curvature: 0,
        raceOffset: 0,
        targetSpeed: 800,
        width: def.trackWidth,
        inDrs: false,
        inPitRange: false,
        curbSide: 0,
      });
    }

    // Tangents, normals & bounds
    const n = points.length;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (let i = 0; i < n; i++) {
      const p = points[i];
      const prev = points[(i - 2 + n) % n];
      const next = points[(i + 2) % n];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      p.tx = dx / len;
      p.ty = dy / len;
      p.nx = -p.ty;
      p.ny = p.tx;
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }

    // Curvature via turning angle
    const win = 5;
    for (let i = 0; i < n; i++) {
      const a = points[(i - win + n) % n];
      const b = points[(i + win) % n];
      const cross = a.tx * b.ty - a.ty * b.tx;
      const dot = Math.max(-1, Math.min(1, a.tx * b.tx + a.ty * b.ty));
      const ang = Math.atan2(cross, dot);
      const dist = (2 * win * totalLen) / n;
      points[i].curvature = ang / dist;
    }

    // Racing line lateral offset
    const maxOffset = def.trackWidth * 0.27;
    const rawOffsets = points.map((p) => {
      const clamped = Math.max(-1, Math.min(1, p.curvature * 420));
      return clamped * maxOffset;
    });
    for (let i = 0; i < n; i++) {
      let sum = 0;
      const sw = 10;
      for (let j = -sw; j <= sw; j++) {
        sum += rawOffsets[(i + j + n) % n];
      }
      points[i].raceOffset = sum / (sw * 2 + 1);
    }

    // Mark DRS zones, pit range & curbs
    for (let i = 0; i < n; i++) {
      const p = points[i];
      p.inDrs = def.drsZones.some(([a, b]) => isNormInRange(p.u, a, b));
      p.inPitRange = isNormInRange(p.u, def.pitRange[0], def.pitRange[1]);
      if (Math.abs(p.curvature) > 0.00145) {
        p.curbSide = p.curvature > 0 ? 1 : -1;
      }
    }

    // AI target speed profile (backward braking pass)
    const vMax = 945;
    const latGripA = 565;
    const brakeDecel = 720;
    for (let i = 0; i < n; i++) {
      const absK = Math.abs(points[i].curvature);
      const cornerV = absK > 0.00025 ? Math.sqrt(latGripA / absK) : vMax;
      points[i].targetSpeed = Math.min(vMax, Math.max(255, cornerV));
    }
    const ds = totalLen / n;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const next = points[(i + 1) % n];
        const maxBrakeV = Math.sqrt(next.targetSpeed * next.targetSpeed + 2 * brakeDecel * ds);
        if (points[i].targetSpeed > maxBrakeV) points[i].targetSpeed = maxBrakeV;
      }
    }

    // Pit lane centerline
    const pitOffsetDist = def.trackWidth * 0.5 + 78;
    const pitPoints = [];
    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (!p.inPitRange) continue;
      const rel = p.u > 0.5 ? p.u - 1 : p.u;
      const taper = Math.max(0, Math.min(1, 1 - Math.max(0, Math.abs(rel) - 0.068) / 0.035));
      const smooth = taper * taper * (3 - 2 * taper);
      const lat = def.pitSide * pitOffsetDist * smooth;
      pitPoints.push({
        idx: i,
        u: p.u,
        rel,
        x: p.x + p.nx * lat,
        y: p.y + p.ny * lat,
        tx: p.tx,
        ty: p.ty,
        nx: p.nx,
        ny: p.ny,
        lat,
        isBox: Math.abs(rel - 0.015) < 0.018,
      });
    }
    pitPoints.sort((a, b) => a.rel - b.rel);

    // Scenery props
    const rng = seededRandom(def.id.length * 1337 + def.round * 97);
    const trees = [];
    const stands = [];
    const boards = [];

    function isClear(x, y, margin) {
      for (let i = 0; i < n; i += 3) {
        const p = points[i];
        const minClear = p.width * 0.5 + def.runoffWidth + margin;
        const dx = x - p.x;
        const dy = y - p.y;
        if (dx * dx + dy * dy < minClear * minClear) return false;
      }
      return true;
    }

    for (let i = 0; i < n; i += 14) {
      const p = points[i];
      if (p.u > 0.92 || p.u < 0.09) {
        const side = -def.pitSide;
        const d = p.width * 0.5 + def.runoffWidth + 68;
        stands.push({
          x: p.x + p.nx * side * d,
          y: p.y + p.ny * side * d,
          angle: Math.atan2(p.ty, p.tx) + (side < 0 ? Math.PI : 0),
          len: 280,
          depth: 62,
        });
      }
    }

    for (let i = 0; i < n; i += 24) {
      const p = points[i];
      if (Math.abs(p.curvature) > 0.0022 && p.u > 0.16 && p.u < 0.85) {
        const side = p.curvature > 0 ? -1 : 1;
        const d = p.width * 0.5 + def.runoffWidth + 56;
        const sx = p.x + p.nx * side * d;
        const sy = p.y + p.ny * side * d;
        if (isClear(sx, sy, 20)) {
          stands.push({
            x: sx,
            y: sy,
            angle: Math.atan2(p.ty, p.tx) + (side < 0 ? Math.PI : 0),
            len: 190,
            depth: 48,
          });
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const p = points[i];
      const next = points[(i + 6) % n];
      if (p.targetSpeed > 660 && next.targetSpeed < 440 && !p.inPitRange) {
        const side = p.curvature > 0 ? -1 : 1;
        const d = p.width * 0.5 + 34;
        boards.push({
          x: p.x + p.nx * side * d,
          y: p.y + p.ny * side * d,
          angle: Math.atan2(p.ty, p.tx),
          label: "100",
        });
        const p2 = points[(i + 3) % n];
        boards.push({
          x: p2.x + p2.nx * side * d,
          y: p2.y + p2.ny * side * d,
          angle: Math.atan2(p2.ty, p2.tx),
          label: "50",
        });
        i += 12;
      }
    }

    const treeCount = (def.id === "monaco" || def.id === "bahrain" || def.id === "jeddah") ? 70 : 210;
    const pad = 420;
    for (let k = 0; k < treeCount * 3 && trees.length < treeCount; k++) {
      const x = minX - pad + rng() * (maxX - minX + pad * 2);
      const y = minY - pad + rng() * (maxY - minY + pad * 2);
      if (isClear(x, y, 18)) {
        let nearStand = false;
        for (const st of stands) {
          if (Math.hypot(x - st.x, y - st.y) < 160) {
            nearStand = true;
            break;
          }
        }
        if (!nearStand) {
          trees.push({ x, y, r: 18 + rng() * 20, shade: rng() > 0.5 ? 0 : 1 });
        }
      }
    }

    const bounds = {
      minX: minX - def.trackWidth - 180,
      maxX: maxX + def.trackWidth + 180,
      minY: minY - def.trackWidth - 180,
      maxY: maxY + def.trackWidth + 180,
    };

    return {
      ...def,
      points,
      totalLength: totalLen,
      spacing: totalLen / n,
      bounds,
      pitPoints,
      pitOffsetDist,
      pitBoxIndex: Math.floor(pitPoints.length * 0.58),
      stands,
      trees,
      boards,
      sectorIndices: [0, Math.floor(n / 3), Math.floor((2 * n) / 3)],
      findClosest(x, y, hintIdx) {
        let bestIdx = 0;
        let bestD2 = Infinity;
        if (hintIdx !== undefined && hintIdx >= 0 && hintIdx < n) {
          const searchR = 26;
          for (let j = -searchR; j <= searchR; j++) {
            const idx = (hintIdx + j + n) % n;
            const p = points[idx];
            const dx = x - p.x;
            const dy = y - p.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestIdx = idx;
            }
          }
          if (bestD2 > (def.trackWidth * 2.5) ** 2) {
            for (let i = 0; i < n; i++) {
              const p = points[i];
              const dx = x - p.x;
              const dy = y - p.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < bestD2) {
                bestD2 = d2;
                bestIdx = i;
              }
            }
          }
        } else {
          for (let i = 0; i < n; i++) {
            const p = points[i];
            const dx = x - p.x;
            const dy = y - p.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestIdx = i;
            }
          }
        }
        const cp = points[bestIdx];
        const dx = x - cp.x;
        const dy = y - cp.y;
        const lateral = dx * cp.nx + dy * cp.ny;
        return { index: bestIdx, point: cp, lateral, dist: Math.sqrt(bestD2) };
      },
    };
  }

  window.F1Tracks = {
    defs: TRACK_DEFS,
    build: buildTrack,
  };
})();
