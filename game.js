/* =====================================================================
 * APEX GP — Core Formula 1 Game Engine
 * Physics, DRS/ERS, Tire Wear, Pit Stops, AI Racing, Rendering & HUD
 * ===================================================================== */

(function () {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const minimapCanvas = document.getElementById("minimap-canvas");
  const mctx = minimapCanvas.getContext("2d");
  const r3d = window.F1Renderer3D ? new window.F1Renderer3D(document.getElementById("game-canvas-3d")) : null;
  let gantryState = { onCount: 0, go: false };

  // Speed conversion: world px/s -> display KM/H
  const PX_TO_KMH = 0.365;
  const GEAR_RATIOS = [0, 72, 118, 162, 206, 248, 286, 322, 368]; // km/h tops

  const TIRE_SPECS = {
    soft:   { label: "S", name: "Soft",   color: "#ff2b2b", grip: 1.12, wear: 1.65 },
    medium: { label: "M", name: "Medium", color: "#ffd600", grip: 1.03, wear: 1.05 },
    hard:   { label: "H", name: "Hard",   color: "#f0f4f8", grip: 0.95, wear: 0.65 },
  };

  const DIFF_SPECS = {
    rookie: { aiPace: 0.80, aiAggro: 0.7 },
    pro:    { aiPace: 0.92, aiAggro: 0.9 },
    legend: { aiPace: 1.01, aiAggro: 1.0 },
  };

  const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const CAREER_KEY = "apexgp_career_v1";
  const UNLOCK_KEY = "apexgp_unlocked_v1";
  const CAREER_CALENDAR = window.F1Tracks.defs.map((d, i) => ({
    round: i + 1,
    trackId: d.id,
    name: d.name,
    country: d.country,
    laps: i >= 6 ? 3 : 3,
  }));
  let unlockedCount = 1; // Starts with Round 1 (Bahrain GP); each finished race unlocks the next!
  let lastUnlockedTrackName = null;
  let careerState = null;
  let activeSessionIsCareer = false;
  let returnToCareerAfterSetup = false;
  let tutorialActive = false;
  let tutStep = 0;
  let tutHold = 0;
  let maxLeader = null;
  let toastTimer = 0;

  const TUT_STEPS = [
    {
      title: "Accelerate Behind Max!",
      desc: "Hold <strong>W</strong> or <strong>&uarr;</strong> to follow <strong>Max Verstappen (#1)</strong> down the main straight.",
      check: (p) => p.throttle > 0.5 && p.speed * PX_TO_KMH > 130,
      goal: 1.4,
    },
    {
      title: "Steer & Follow Max's Line",
      desc: "Use <strong>A / D</strong> or <strong>&larr; / &rarr;</strong> to follow the glowing yellow guide trail behind Max.",
      check: (p) => Math.abs(p.steerAngle) > 0.14 && p.speed * PX_TO_KMH > 90,
      goal: 1.3,
    },
    {
      title: "Hit the Brakes for the Corner",
      desc: "Hold <strong>S</strong> or <strong>&darr;</strong> to slow smoothly into the turn — watch Max's red brake lights!",
      check: (p) => p.brake > 0.5 && p.speed * PX_TO_KMH > 60,
      goal: 0.75,
    },
    {
      title: "Fire Your ERS Overtake Boost",
      desc: "Hold <strong>Space</strong> (or <strong>Shift</strong>) while accelerating for an electric hybrid speed surge!",
      check: (p) => p.ersActive,
      goal: 0.9,
    },
    {
      title: "Open DRS Wing & Catch Max!",
      desc: "In a green <strong>DRS ZONE</strong>, press <strong>E</strong> to open your rear wing (or catch up to Max!).",
      check: (p) => p.drsActive || (maxLeader && Math.hypot(p.x - maxLeader.x, p.y - maxLeader.y) < 130),
      goal: 0.6,
    },
  ];

  // Game settings (bound to menu)
  const settings = {
    trackId: window.F1Tracks.defs[0].id,
    teamId: "redbull",
    driverIdx: 0,
    mode: "race", // "race" | "tt"
    gridSize: 10, // 10 or 20
    laps: 3,
    difficulty: "pro",
    startTire: "soft",
    pitTire: "medium",
  };

  // State machine
  let phase = "menu"; // "menu" | "countdown" | "racing" | "paused" | "finished"
  let track = null;
  let trackCanvas = null;
  let trackCacheInfo = null;
  let tarmacPattern = null;

  let cars = [];
  let player = null;
  let particles = [];
  let skidMarks = [];
  let bannerTimer = 0;
  let pitCrew = null;
  let pitReleaseTimer = 0;
  let safetyCar = null;
  let scCooldown = 14;
  let raceTime = 0;
  let countdownTimer = 0;
  let countdownLights = 0;
  let lastCountdownBeep = -1;
  let globalBestLap = null;
  let lastPlayerPos = 1;
  let lastTick = 0;
  let uiAccum = 0;
  let standingsCache = [];

  // Camera
  const cam = {
    x: 0,
    y: 0,
    zoom: 0.92,
    shake: 0,
  };

  // Input state
  const keys = Object.create(null);
  const touch = { left: false, right: false, gas: false, brake: false, ers: false };
  let drsRequested = false;

  // Build RPM LEDs in DOM
  const rpmStripEl = document.getElementById("rpm-strip");
  const rpmLeds = [];
  for (let i = 0; i < 15; i++) {
    const led = document.createElement("div");
    led.className = "rpm-led";
    rpmStripEl.appendChild(led);
    rpmLeds.push(led);
  }

  // DOM refs
  const el = {
    homeOverlay: document.getElementById("home-overlay"),
    homePickTeamBtn: document.getElementById("home-pick-team-btn"),
    homeTeamSwatch: document.getElementById("home-team-swatch"),
    homeTeamName: document.getElementById("home-team-name"),
    homeTeamSub: document.getElementById("home-team-sub"),
    homePickPlayerBtn: document.getElementById("home-pick-player-btn"),
    homeDriverHelmet: document.getElementById("home-driver-helmet"),
    homeDriverName: document.getElementById("home-driver-name"),
    homeDriverSub: document.getElementById("home-driver-sub"),
    homePlayMeta: document.getElementById("home-play-meta"),
    homeCareerMeta: document.getElementById("home-career-meta"),
    homeToast: document.getElementById("home-toast"),
    teamPickerOverlay: document.getElementById("team-picker-overlay"),
    playerPickerOverlay: document.getElementById("player-picker-overlay"),
    pickerTeamGrid: document.getElementById("picker-team-grid"),
    pickerAllPlayersGrid: document.getElementById("picker-all-players-grid"),
    careerOverlay: document.getElementById("career-overlay"),
    careerSub: document.getElementById("career-sub"),
    careerDriverBanner: document.getElementById("career-driver-banner"),
    careerCalendar: document.getElementById("career-calendar"),
    careerStandings: document.getElementById("career-standings"),
    careerRaceBtn: document.getElementById("career-race-btn"),
    careerRaceBtnLabel: document.getElementById("career-race-btn-label"),
    tutorialHud: document.getElementById("tutorial-hud"),
    tutProgress: document.getElementById("tut-progress"),
    tutTitle: document.getElementById("tut-title"),
    tutDesc: document.getElementById("tut-desc"),
    tutBarFill: document.getElementById("tut-bar-fill"),
    menuOverlay: document.getElementById("menu-overlay"),
    pauseOverlay: document.getElementById("pause-overlay"),
    resultsOverlay: document.getElementById("results-overlay"),
    hud: document.getElementById("hud"),
    trackSelector: document.getElementById("track-selector"),
    teamSelector: document.getElementById("team-selector"),
    driverSelector: document.getElementById("driver-selector"),
    selectedTeamInfo: document.getElementById("selected-team-info"),
    hudDriverHelmet: document.getElementById("hud-driver-helmet"),
    hudDriverName: document.getElementById("hud-driver-name"),
    hudDriverMeta: document.getElementById("hud-driver-meta"),
    lapsSection: document.getElementById("laps-section"),
    gridSection: document.getElementById("grid-section"),
    bestLapBadge: document.getElementById("best-lap-badge"),
    menuBestLap: document.getElementById("menu-best-lap"),
    hudPosBox: document.getElementById("hud-pos-box"),
    hudPos: document.getElementById("hud-pos"),
    hudPosTotal: document.getElementById("hud-pos-total"),
    hudLap: document.getElementById("hud-lap"),
    hudLapTime: document.getElementById("hud-lap-time"),
    hudBestTime: document.getElementById("hud-best-time"),
    hudSectors: document.getElementById("hud-sectors").querySelectorAll(".sector-pill"),
    hudStandings: document.getElementById("hud-standings"),
    startGantry: document.getElementById("start-gantry"),
    eventBanner: document.getElementById("event-banner"),
    scBadge: document.getElementById("sc-badge"),
    scTimer: document.getElementById("sc-timer"),
    wrongWayBanner: document.getElementById("wrong-way-banner"),
    pitBanner: document.getElementById("pit-banner"),
    pitBarFill: document.getElementById("pit-bar-fill"),
    pitSub: document.getElementById("pit-sub"),
    hudGear: document.getElementById("hud-gear"),
    hudSpeed: document.getElementById("hud-speed"),
    hudTireRing: document.getElementById("hud-tire-ring"),
    hudTireWear: document.getElementById("hud-tire-wear"),
    hudErsPct: document.getElementById("hud-ers-pct"),
    hudErsFill: document.getElementById("hud-ers-fill"),
    hudDrsBadge: document.getElementById("hud-drs-badge"),
    deltaPill: document.getElementById("delta-pill"),
    btnCam: document.getElementById("btn-cam"),
    btnMute: document.getElementById("btn-mute"),
    resEyebrow: document.getElementById("results-eyebrow"),
    resTitle: document.getElementById("results-title"),
    resSubtitle: document.getElementById("results-subtitle"),
    resTotalTime: document.getElementById("res-total-time"),
    resBestLap: document.getElementById("res-best-lap"),
    resPosition: document.getElementById("res-position"),
    resTable: document.getElementById("results-table"),
  };

  /* -------------------- HELPERS -------------------- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return "--:--.---";
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const whole = Math.floor(rem);
    const ms = Math.floor((rem - whole) * 1000);
    return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
  }

  function loadRecord(trackId) {
    try {
      const val = parseFloat(localStorage.getItem(`apexgp_best_${trackId}`));
      return Number.isFinite(val) && val > 5 ? val : null;
    } catch { return null; }
  }

  function saveRecord(trackId, sec) {
    try {
      const cur = loadRecord(trackId);
      if (!cur || sec < cur) {
        localStorage.setItem(`apexgp_best_${trackId}`, sec.toFixed(3));
        return true;
      }
    } catch {}
    return false;
  }

  function showBanner(text, tone = "", duration = 2.0) {
    el.eventBanner.textContent = text;
    el.eventBanner.className = `event-banner ${tone}`;
    el.eventBanner.classList.remove("hidden");
    bannerTimer = duration;
  }

  function hexToRgba(hex, a) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }

  function renderHelmetSvg(drv, w = 44, h = 40) {
    const base = drv.helmet || "#ff2b2b";
    const stripe = drv.helmetStripe || "#ffd600";
    const top = drv.helmetTop || "#111";
    const visor = drv.visor || "#00e5ff";
    return `
      <svg width="${w}" height="${h}" viewBox="0 0 64 56" fill="none" aria-hidden="true">
        <ellipse cx="32" cy="50" rx="20" ry="4" fill="rgba(0,0,0,0.45)"/>
        <path d="M12 31C12 16 21 6 34 6C47 6 55 15 55 29C55 40 49 47 36 47H20C14 47 12 41 12 31Z" fill="${base}" stroke="#0b0e14" stroke-width="2.5"/>
        <path d="M16 20C21 11 30 7 40 7C46 7 50 11 52 16L36 22L16 20Z" fill="${top}"/>
        <path d="M13 33L42 29L54 34C53 38 50 42 46 44L14 39C13 37 13 35 13 33Z" fill="${stripe}"/>
        <path d="M29 18L54 20C55 24 55 29 53 33L31 31C27 28 27 21 29 18Z" fill="#0b0f17" stroke="${visor}" stroke-width="2.2"/>
        <path d="M33 21L49 22.5" stroke="rgba(255,255,255,0.48)" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M14 37L27 40L24 45H17C14 44 13 41 14 37Z" fill="#181c24"/>
      </svg>`;
  }

  function renderDriverCards() {
    if (!el.driverSelector) return;
    const team = window.F1Teams.byId(settings.teamId);
    const accent = team.uiAccent || team.primary;
    el.driverSelector.innerHTML = "";

    team.drivers.forEach((drv, idx) => {
      const btn = document.createElement("button");
      btn.className = "driver-card" + (idx === settings.driverIdx ? " active" : "");
      btn.style.setProperty("--team-primary", accent);
      btn.style.setProperty("--team-glow", hexToRgba(accent, 0.36));
      btn.innerHTML = `
        <div class="driver-helmet-wrap">${renderHelmetSvg(drv, 44, 40)}</div>
        <div class="driver-info">
          <div class="driver-top-line">
            <span class="driver-name">${drv.name}</span>
            <span class="driver-num">#${drv.num}</span>
          </div>
          <div class="driver-meta">${drv.code} &bull; ${drv.country || "F1"} &bull; ${team.short.toUpperCase()}</div>
          <div class="driver-stats">
            <div class="driver-stat"><span>PACE</span><div class="dstat-bar"><i style="width:${drv.pace || 94}%"></i></div></div>
            <div class="driver-stat"><span>CRAFT</span><div class="dstat-bar"><i style="width:${drv.racecraft || 92}%"></i></div></div>
          </div>
        </div>
      `;
      btn.addEventListener("click", () => {
        settings.driverIdx = idx;
        renderDriverCards();
        updateTeamInfoLabel();
      });
      el.driverSelector.appendChild(btn);
    });
  }

  /* -------------------- UNLOCKS, PICKER, CAREER & FRONT PAGE -------------------- */
  function loadUnlocks() {
    try {
      const val = parseInt(localStorage.getItem(UNLOCK_KEY), 10);
      if (Number.isFinite(val) && val >= 1) {
        unlockedCount = Math.min(window.F1Tracks.defs.length, val);
      }
    } catch {}
  }

  function saveUnlocks() {
    try { localStorage.setItem(UNLOCK_KEY, String(unlockedCount)); } catch {}
  }

  function isTrackUnlocked(trackId) {
    const idx = window.F1Tracks.defs.findIndex((d) => d.id === trackId);
    return idx >= 0 && idx < unlockedCount;
  }

  function unlockNextCircuitAfterRace(trackId) {
    const idx = window.F1Tracks.defs.findIndex((d) => d.id === trackId);
    if (idx === unlockedCount - 1 && unlockedCount < window.F1Tracks.defs.length) {
      unlockedCount += 1;
      saveUnlocks();
      const newly = window.F1Tracks.defs[unlockedCount - 1];
      lastUnlockedTrackName = newly ? newly.name : null;
      return lastUnlockedTrackName;
    }
    lastUnlockedTrackName = null;
    return null;
  }

  function openTeamPicker() {
    hideAllMenus();
    el.teamPickerOverlay.classList.remove("hidden");
    renderTeamPicker();
  }

  function renderTeamPicker() {
    if (!el.pickerTeamGrid) return;
    el.pickerTeamGrid.innerHTML = "";
    window.F1Teams.list.forEach((team) => {
      const btn = document.createElement("button");
      btn.className = "team-card" + (team.id === settings.teamId ? " active" : "");
      btn.style.setProperty("--team-primary", team.uiAccent || team.primary);
      btn.style.setProperty("--team-accent", team.accent);
      btn.style.setProperty("--team-glow", hexToRgba(team.uiAccent || team.primary, 0.36));
      btn.innerHTML = `
        <div class="tc-top">
          <span class="tc-name">${team.name}</span>
          <span class="tc-swatch">
            <i style="background:${team.primary}"></i>
            <i style="background:${team.accent}"></i>
          </span>
        </div>
        <div class="tc-drivers">${team.drivers[0].name} &middot; ${team.drivers[1].name}</div>
      `;
      btn.addEventListener("click", () => {
        settings.teamId = team.id;
        settings.driverIdx = 0;
        syncDriverSelectionAcrossUI();
        renderTeamPicker();
      });
      el.pickerTeamGrid.appendChild(btn);
    });
  }

  function openPlayerPicker() {
    hideAllMenus();
    el.playerPickerOverlay.classList.remove("hidden");
    renderPlayerPicker();
  }

  function renderPlayerPicker() {
    if (!el.pickerAllPlayersGrid) return;
    el.pickerAllPlayersGrid.innerHTML = "";
    window.F1Teams.list.forEach((team) => {
      const accent = team.uiAccent || team.primary;
      team.drivers.forEach((drv, idx) => {
        const isSel = team.id === settings.teamId && idx === settings.driverIdx;
        const btn = document.createElement("button");
        btn.className = "driver-card" + (isSel ? " active" : "");
        btn.style.setProperty("--team-primary", accent);
        btn.style.setProperty("--team-glow", hexToRgba(accent, 0.36));
        btn.innerHTML = `
          <div class="driver-helmet-wrap">${renderHelmetSvg(drv, 46, 42)}</div>
          <div class="driver-info">
            <div class="driver-top-line">
              <span class="driver-name">${drv.name}</span>
              <span class="driver-num">#${drv.num}</span>
            </div>
            <div class="driver-meta">${drv.code} &bull; ${drv.country || "F1"} &bull; ${team.short.toUpperCase()}</div>
            <div class="driver-stats">
              <div class="driver-stat"><span>PACE</span><div class="dstat-bar"><i style="width:${drv.pace || 94}%"></i></div></div>
              <div class="driver-stat"><span>CRAFT</span><div class="dstat-bar"><i style="width:${drv.racecraft || 92}%"></i></div></div>
            </div>
          </div>
        `;
        btn.addEventListener("click", () => {
          settings.teamId = team.id;
          settings.driverIdx = idx;
          syncDriverSelectionAcrossUI();
          renderPlayerPicker();
        });
        el.pickerAllPlayersGrid.appendChild(btn);
      });
    });
  }

  function syncDriverSelectionAcrossUI() {
    el.teamSelector.querySelectorAll(".team-card").forEach((c) => c.classList.toggle("active", c.dataset.team === settings.teamId));
    renderDriverCards();
    updateTeamInfoLabel();
    refreshHomeMeta();
  }

  function renderTrackSelector() {
    el.trackSelector.innerHTML = "";
    window.F1Tracks.defs.forEach((def, idx) => {
      const unlocked = idx < unlockedCount;
      const btn = document.createElement("button");
      btn.className = "chip track-chip" + (def.id === settings.trackId ? " active" : "") + (unlocked ? "" : " locked");
      btn.dataset.track = def.id;
      btn.style.setProperty("--trk-accent", def.theme.accent || "#e10600");
      btn.innerHTML = `
        <div class="t-top">
          <span class="t-rnd">R${def.round || idx + 1}</span>
          <span class="t-lock">${unlocked ? "OPEN" : "&#128274; LOCKED"}</span>
        </div>
        <span class="t-name">${def.name}</span>
        <span class="t-meta">${unlocked ? def.country : `Finish R${idx} to unlock`}</span>
      `;
      btn.addEventListener("click", () => {
        if (!unlocked) return;
        settings.trackId = def.id;
        renderTrackSelector();
        loadTrack(def.id);
        spawnCars(true);
        updateMenuBestLap();
        refreshHomeMeta();
      });
      el.trackSelector.appendChild(btn);
    });
  }

  function createFreshCareer() {
    const team = window.F1Teams.byId(settings.teamId);
    const drv = team.drivers[settings.driverIdx] || team.drivers[0];
    const points = {};
    window.F1Teams.list.forEach((t) => {
      const d = (t.id === team.id) ? drv : t.drivers[0];
      points[d.code] = {
        code: d.code,
        name: d.short || d.name,
        teamId: t.id,
        teamShort: t.short,
        color: t.uiAccent || t.primary,
        pts: 0,
        wins: 0,
      };
    });
    return {
      teamId: team.id,
      driverIdx: settings.driverIdx,
      playerCode: drv.code,
      roundIdx: 0, // 0, 1, 2; 3 = season complete
      results: [], // [{ round, pos, pts }]
      points,
    };
  }

  function loadCareer() {
    try {
      const raw = localStorage.getItem(CAREER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.points && typeof parsed.roundIdx === "number") {
          careerState = parsed;
          return;
        }
      }
    } catch {}
    careerState = null;
  }

  function saveCareer() {
    try {
      if (careerState) localStorage.setItem(CAREER_KEY, JSON.stringify(careerState));
    } catch {}
  }

  function refreshHomeMeta() {
    const team = window.F1Teams.byId(settings.teamId);
    const drv = team.drivers[settings.driverIdx] || team.drivers[0];
    const def = window.F1Tracks.defs.find((d) => d.id === settings.trackId) || window.F1Tracks.defs[0];
    const accent = team.uiAccent || team.primary;
    if (el.homePickTeamBtn) el.homePickTeamBtn.style.setProperty("--plate-accent", accent);
    if (el.homeTeamSwatch) el.homeTeamSwatch.style.background = `linear-gradient(135deg, ${team.primary} 55%, ${team.accent} 55%)`;
    if (el.homeTeamName) el.homeTeamName.textContent = team.name;
    if (el.homeTeamSub) el.homeTeamSub.textContent = `${team.code} • 10 Teams Available`;
    if (el.homePickPlayerBtn) el.homePickPlayerBtn.style.setProperty("--plate-accent", drv.helmetStripe || accent);
    if (el.homeDriverHelmet) el.homeDriverHelmet.innerHTML = renderHelmetSvg(drv, 44, 38);
    if (el.homeDriverName) {
      el.homeDriverName.innerHTML = `${drv.name} <span style="color:${accent};font-family:var(--mono)">#${drv.num}</span>`;
    }
    if (el.homeDriverSub) el.homeDriverSub.textContent = `${drv.code} • Pace ${drv.pace || 95} • 20 Drivers`;
    if (el.homePlayMeta) el.homePlayMeta.textContent = `${team.short} • ${drv.code} • ${def.name}`;
    if (el.homeCareerMeta) {
      const total = window.F1Tracks.defs.length;
      if (careerState && careerState.roundIdx >= CAREER_CALENDAR.length) {
        el.homeCareerMeta.textContent = `Champion Complete • ${unlockedCount}/${total} Unlocked`;
      } else {
        el.homeCareerMeta.textContent = `${unlockedCount} / ${total} Circuits Unlocked`;
      }
    }
  }

  function hideAllMenus() {
    el.homeOverlay.classList.add("hidden");
    el.careerOverlay.classList.add("hidden");
    el.menuOverlay.classList.add("hidden");
    if (el.teamPickerOverlay) el.teamPickerOverlay.classList.add("hidden");
    if (el.playerPickerOverlay) el.playerPickerOverlay.classList.add("hidden");
    el.pauseOverlay.classList.add("hidden");
    el.resultsOverlay.classList.add("hidden");
  }

  function openHome() {
    phase = "menu";
    activeSessionIsCareer = false;
    returnToCareerAfterSetup = false;
    clearSafetyCar();
    window.F1Audio.silenceEngine();
    el.hud.classList.add("hidden");
    el.startGantry.classList.add("hidden");
    hideAllMenus();
    el.homeOverlay.classList.remove("hidden");
    refreshHomeMeta();
    spawnCars(true);
  }

  function openSetup(fromCareer = false) {
    returnToCareerAfterSetup = fromCareer;
    hideAllMenus();
    el.menuOverlay.classList.remove("hidden");
    renderTrackSelector();
    renderDriverCards();
    updateTeamInfoLabel();
    updateMenuBestLap();
  }

  function openCareer() {
    if (!careerState) {
      careerState = createFreshCareer();
      saveCareer();
    }
    hideAllMenus();
    el.careerOverlay.classList.remove("hidden");
    renderCareerHub();
  }

  function renderCareerHub() {
    if (!careerState) return;
    const team = window.F1Teams.byId(careerState.teamId);
    const drv = team.drivers[careerState.driverIdx] || team.drivers[0];
    const pEntry = careerState.points[careerState.playerCode] || { pts: 0, wins: 0 };
    const seasonDone = careerState.roundIdx >= CAREER_CALENDAR.length;

    el.careerSub.textContent = seasonDone
      ? "SEASON COMPLETE — FINAL CLASSIFICATION"
      : `ROUND ${careerState.roundIdx + 1} OF ${CAREER_CALENDAR.length} • WORLD CHAMPIONSHIP`;

    el.careerDriverBanner.innerHTML = `
      <div>${renderHelmetSvg(drv, 52, 46)}</div>
      <div class="cdb-info">
        <strong>${drv.name} <span style="color:${team.uiAccent || team.primary};font-family:var(--mono)">#${drv.num}</span></strong>
        <span>${team.name} &bull; ${pEntry.wins} WIN${pEntry.wins === 1 ? "" : "S"}</span>
      </div>
      <div class="cdb-pts">
        <b>${pEntry.pts}</b>
        <span>PTS</span>
      </div>
    `;

    el.careerCalendar.innerHTML = CAREER_CALENDAR.map((rnd, i) => {
      const res = careerState.results.find((r) => r.round === rnd.round);
      const isNext = i === careerState.roundIdx;
      const locked = i >= unlockedCount && !res && !isNext;
      const cls = res ? "done" : isNext ? "next" : locked ? "locked" : "";
      const status = res ? `P${res.pos} (+${res.pts})` : isNext ? "NEXT" : locked ? "🔒 LOCKED" : "OPEN";
      return `
        <div class="cal-round ${cls}">
          <span class="cal-num">R${rnd.round}</span>
          <div class="cal-info">
            <strong>${rnd.name}</strong>
            <span>${rnd.country} &bull; ${rnd.laps} Laps</span>
          </div>
          <span class="cal-status">${status}</span>
        </div>
      `;
    }).join("");

    const sorted = Object.values(careerState.points).sort((a, b) => b.pts - a.pts || b.wins - a.wins);
    el.careerStandings.innerHTML = sorted.map((row, idx) => `
      <div class="cstand-row${row.code === careerState.playerCode ? " player" : ""}">
        <span>P${idx + 1}</span>
        <span style="width:4px;height:14px;border-radius:2px;background:${row.color}"></span>
        <strong>${row.code}</strong>
        <span>${row.name}</span>
        <span class="cstand-pts">${row.pts}</span>
      </div>
    `).join("");

    el.careerRaceBtnLabel.textContent = seasonDone
      ? "START NEW SEASON"
      : `RACE ROUND ${careerState.roundIdx + 1}: ${CAREER_CALENDAR[careerState.roundIdx].name.toUpperCase()}`;
  }

  function recordCareerResult() {
    if (!careerState || careerState.roundIdx >= CAREER_CALENDAR.length) return;
    const rnd = CAREER_CALENDAR[careerState.roundIdx];
    standingsCache.forEach((c, idx) => {
      const pts = F1_POINTS[idx] || 0;
      const entry = careerState.points[c.driver.code];
      if (entry) {
        entry.pts += pts;
        if (idx === 0) entry.wins += 1;
      }
    });
    const pPos = standingsCache.findIndex((c) => c === player) + 1;
    const pPts = F1_POINTS[pPos - 1] || 0;
    careerState.results.push({ round: rnd.round, pos: pPos, pts: pPts });
    careerState.roundIdx += 1;
    saveCareer();
  }

  /* -------------------- MENU SETUP -------------------- */
  function buildMenus() {
    // Tracks (all 10 circuits with lock/unlock status)
    renderTrackSelector();

    // Teams (all 10 constructors)
    el.teamSelector.innerHTML = "";
    window.F1Teams.list.forEach((team) => {
      const btn = document.createElement("button");
      btn.className = "team-card" + (team.id === settings.teamId ? " active" : "");
      btn.dataset.team = team.id;
      btn.style.setProperty("--team-primary", team.uiAccent || team.primary);
      btn.style.setProperty("--team-accent", team.accent);
      btn.style.setProperty("--team-glow", hexToRgba(team.uiAccent || team.primary, 0.36));
      btn.innerHTML = `
        <div class="tc-top">
          <span class="tc-name">${team.short}</span>
          <span class="tc-swatch">
            <i style="background:${team.primary}"></i>
            <i style="background:${team.accent}"></i>
          </span>
        </div>
        <div class="tc-drivers">${team.drivers[0].code} &middot; ${team.drivers[1].code}</div>
      `;
      btn.addEventListener("click", () => {
        if (settings.teamId !== team.id) {
          settings.teamId = team.id;
          settings.driverIdx = 0;
        }
        el.teamSelector.querySelectorAll(".team-card").forEach((c) => c.classList.toggle("active", c.dataset.team === settings.teamId));
        renderDriverCards();
        updateTeamInfoLabel();
      });
      el.teamSelector.appendChild(btn);
    });
    renderDriverCards();
    updateTeamInfoLabel();

    // Mode selector
    document.getElementById("mode-selector").querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        settings.mode = btn.dataset.mode;
        document.getElementById("mode-selector").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
        const isTT = settings.mode === "tt";
        el.lapsSection.classList.toggle("hidden", isTT);
        el.gridSection.classList.toggle("hidden", isTT);
      });
    });

    // Grid size
    document.getElementById("grid-selector").querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        settings.gridSize = parseInt(btn.dataset.grid, 10);
        document.getElementById("grid-selector").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      });
    });

    // Laps
    document.getElementById("laps-selector").querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        settings.laps = parseInt(btn.dataset.laps, 10);
        document.getElementById("laps-selector").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      });
    });

    // Difficulty
    document.getElementById("difficulty-selector").querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        settings.difficulty = btn.dataset.diff;
        document.getElementById("difficulty-selector").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      });
    });

    // Starting tire
    document.getElementById("tire-selector").querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        settings.startTire = btn.dataset.tire;
        document.getElementById("tire-selector").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      });
    });

    // Next pit tire quick buttons
    document.querySelectorAll(".mini-tire").forEach((btn) => {
      btn.addEventListener("click", () => setPitTire(btn.dataset.pitTire));
    });
    setPitTire(settings.pitTire);

    // Buttons
    document.getElementById("start-btn").addEventListener("click", () => {
      if (returnToCareerAfterSetup) {
        careerState = createFreshCareer();
        saveCareer();
        returnToCareerAfterSetup = false;
        openCareer();
        return;
      }
      activeSessionIsCareer = false;
      tutorialActive = false;
      startRace();
    });
    document.getElementById("home-play-btn").addEventListener("click", () => {
      activeSessionIsCareer = false;
      tutorialActive = false;
      settings.mode = "race";
      startRace();
    });
    document.getElementById("home-pick-team-btn").addEventListener("click", () => openTeamPicker());
    document.getElementById("team-picker-close-btn").addEventListener("click", () => openHome());
    document.getElementById("home-pick-player-btn").addEventListener("click", () => openPlayerPicker());
    document.getElementById("player-picker-close-btn").addEventListener("click", () => openHome());
    document.getElementById("home-career-btn").addEventListener("click", () => openCareer());
    document.getElementById("home-setup-btn").addEventListener("click", () => openSetup(false));
    document.getElementById("home-tutorial-btn").addEventListener("click", () => startTutorial());
    document.getElementById("home-online-btn").addEventListener("click", () => {
      el.homeToast.classList.remove("hidden");
      toastTimer = 2.6;
    });
    document.getElementById("setup-back-btn").addEventListener("click", () => {
      if (returnToCareerAfterSetup) openCareer();
      else openHome();
    });
    document.getElementById("career-back-btn").addEventListener("click", () => openHome());
    document.getElementById("career-change-driver-btn").addEventListener("click", () => openSetup(true));
    document.getElementById("career-reset-btn").addEventListener("click", () => {
      careerState = createFreshCareer();
      saveCareer();
      renderCareerHub();
      refreshHomeMeta();
    });
    document.getElementById("career-race-btn").addEventListener("click", () => {
      if (!careerState || careerState.roundIdx >= CAREER_CALENDAR.length) {
        careerState = createFreshCareer();
        saveCareer();
        renderCareerHub();
        return;
      }
      const rnd = CAREER_CALENDAR[careerState.roundIdx];
      settings.trackId = rnd.trackId;
      settings.laps = rnd.laps;
      settings.mode = "race";
      settings.gridSize = 10;
      settings.teamId = careerState.teamId;
      settings.driverIdx = careerState.driverIdx;
      activeSessionIsCareer = true;
      tutorialActive = false;
      startRace();
    });
    document.getElementById("tut-skip-btn").addEventListener("click", () => openHome());

    document.getElementById("resume-btn").addEventListener("click", () => togglePause(false));
    document.getElementById("restart-btn").addEventListener("click", () => {
      if (tutorialActive) startTutorial();
      else startRace();
    });
    document.getElementById("menu-btn").addEventListener("click", () => returnToMenu());
    document.getElementById("res-restart-btn").addEventListener("click", () => {
      if (activeSessionIsCareer) {
        if (careerState && careerState.roundIdx < CAREER_CALENDAR.length) {
          const rnd = CAREER_CALENDAR[careerState.roundIdx];
          settings.trackId = rnd.trackId;
          settings.laps = rnd.laps;
          startRace();
        } else {
          openCareer();
        }
      } else {
        startRace();
      }
    });
    document.getElementById("res-menu-btn").addEventListener("click", () => {
      if (activeSessionIsCareer) openCareer();
      else openHome();
    });
    document.getElementById("btn-pause").addEventListener("click", () => togglePause());
    if (el.btnCam) el.btnCam.addEventListener("click", () => cycleCameraMode());
    el.btnMute.addEventListener("click", toggleMute);

    updateMenuBestLap();
    refreshHomeMeta();
  }

  function updateTeamInfoLabel() {
    const team = window.F1Teams.byId(settings.teamId);
    const drv = team.drivers[settings.driverIdx] || team.drivers[0];
    el.selectedTeamInfo.innerHTML = `${team.name} &bull; #${drv.num} ${drv.name}`;
    el.selectedTeamInfo.style.color = team.uiAccent || team.primary;
    el.hudPosBox.style.borderLeftColor = team.uiAccent || team.primary;
    if (el.hudDriverHelmet) el.hudDriverHelmet.innerHTML = renderHelmetSvg(drv, 34, 30);
    if (el.hudDriverName) el.hudDriverName.textContent = drv.name;
    if (el.hudDriverMeta) el.hudDriverMeta.textContent = `#${drv.num} ${drv.code} • ${team.short}`;
  }

  function updateMenuBestLap() {
    const rec = loadRecord(settings.trackId);
    if (rec) {
      el.bestLapBadge.classList.remove("hidden");
      el.menuBestLap.textContent = formatTime(rec);
    } else {
      el.bestLapBadge.classList.add("hidden");
    }
  }

  function setPitTire(compound) {
    if (!TIRE_SPECS[compound]) return;
    settings.pitTire = compound;
    document.querySelectorAll(".mini-tire").forEach((b) => {
      b.classList.toggle("active", b.dataset.pitTire === compound);
    });
  }

  function cycleCameraMode() {
    if (!r3d || !r3d.enabled) return;
    const mode = r3d.cycleCamera();
    if (el.btnCam) el.btnCam.textContent = mode.toUpperCase();
    showBanner(`CAMERA: ${mode === "tcam" ? "T-CAM ONBOARD" : mode === "heli" ? "TV HELICOPTER" : "3D CHASE"}`, "", 1.2);
  }

  function toggleMute() {
    window.F1Audio.init();
    const next = !window.F1Audio.muted;
    window.F1Audio.setMuted(next);
    el.btnMute.textContent = next ? "OFF" : "SND";
  }

  /* -------------------- TRACK CACHING -------------------- */
  function createTarmacPattern() {
    if (tarmacPattern) return tarmacPattern;
    const p = document.createElement("canvas");
    p.width = 64;
    p.height = 64;
    const g = p.getContext("2d");
    g.fillStyle = "#2b3039";
    g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 240; i++) {
      const x = Math.random() * 64;
      const y = Math.random() * 64;
      const a = 0.04 + Math.random() * 0.06;
      g.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a + 0.04})`;
      g.fillRect(x, y, 2, 2);
    }
    tarmacPattern = ctx.createPattern(p, "repeat");
    return tarmacPattern;
  }

  function loadTrack(id) {
    const def = window.F1Tracks.defs.find((d) => d.id === id) || window.F1Tracks.defs[0];
    track = window.F1Tracks.build(def);
    bakeTrackCanvas();
    initPitCrew();
    skidMarks = [];
    particles = [];
    globalBestLap = loadRecord(id);
  }

  function initPitCrew() {
    if (!track.pitPoints || !track.pitPoints.length) {
      pitCrew = null;
      return;
    }
    const bp = track.pitPoints[track.pitBoxIndex];
    const side = track.pitSide; // -1 = inside garage edge
    // Mechanics positioned in pit-box local coords (x = forward along lane, y = across lane)
    const members = [
      // 4 wheel gunners
      { role: "gun", homeX: -12, homeY: side * 34, workX: 13, workY: -17, side: -1, spark: true },
      { role: "gun", homeX:  12, homeY: side * 34, workX: 13, workY:  17, side:  1, spark: true },
      { role: "gun", homeX: -28, homeY: side * 34, workX: -15, workY: -18, side: -1, spark: true },
      { role: "gun", homeX:  28, homeY: side * 34, workX: -15, workY:  18, side:  1, spark: true },
      // 2 fresh tire carriers
      { role: "tire", homeX: -18, homeY: side * 44, workX: 11, workY: -26, carry: true },
      { role: "tire", homeX:  18, homeY: side * 44, workX: -15, workY: 26, carry: true },
      // Front & rear jack operators
      { role: "jack", homeX:  34, homeY: side * 32, workX: 30, workY: 0 },
      { role: "jack", homeX: -36, homeY: side * 32, workX: -30, workY: 0 },
      // Lollipop / release controller
      { role: "lollipop", homeX: 46, homeY: side * 30, workX: 40, workY: side * 14 },
    ].map((m) => ({
      ...m,
      x: m.homeX,
      y: m.homeY,
      ang: -side * Math.PI * 0.5,
    }));

    pitCrew = {
      x: bp.x,
      y: bp.y,
      angle: Math.atan2(bp.ty, bp.tx),
      side,
      state: "idle", // "idle" | "ready" | "work" | "release"
      members,
      gunSparkTimer: 0,
    };
    pitReleaseTimer = 0;
  }

  function updatePitCrew(dt) {
    if (!pitCrew || !player) return;
    const dist = Math.hypot(player.x - pitCrew.x, player.y - pitCrew.y);

    if (player.pitServicing) {
      pitCrew.state = "work";
      pitReleaseTimer = 1.6;
    } else if (pitReleaseTimer > 0) {
      pitReleaseTimer -= dt;
      pitCrew.state = "release";
    } else if (player.inPit && dist < 340 && !player.pitDoneThisLap) {
      pitCrew.state = "ready";
    } else {
      pitCrew.state = "idle";
    }

    const working = pitCrew.state === "work";
    const ready = pitCrew.state === "ready";
    const speed = working ? 9.5 : ready ? 5.5 : 3.2;

    for (const m of pitCrew.members) {
      const tx = (working || (ready && m.role !== "lollipop")) ? (working ? m.workX : lerp(m.homeX, m.workX, 0.55)) : m.homeX;
      const ty = (working || (ready && m.role !== "lollipop")) ? (working ? m.workY : lerp(m.homeY, m.workY, 0.55)) : m.homeY;
      m.x = lerp(m.x, tx, clamp(dt * speed, 0, 1));
      m.y = lerp(m.y, ty, clamp(dt * speed, 0, 1));
      // Face toward center of pit box
      m.ang = Math.atan2(-m.y, -m.x);
    }

    // Wheel-gun sparks during active tire swap!
    if (working) {
      pitCrew.gunSparkTimer -= dt;
      if (pitCrew.gunSparkTimer <= 0) {
        pitCrew.gunSparkTimer = 0.08;
        const c = Math.cos(pitCrew.angle);
        const s = Math.sin(pitCrew.angle);
        for (const m of pitCrew.members) {
          if (m.spark && Math.random() < 0.72) {
            const wx = pitCrew.x + m.workX * c - m.workY * s;
            const wy = pitCrew.y + m.workX * s + m.workY * c;
            spawnSparks(wx, wy, 2, Math.random() > 0.35 ? "#ffd600" : "#00e5ff");
          }
        }
      }
    }
  }

  function drawPitCrew() {
    if (!pitCrew) return;
    const team = player ? player.team : window.F1Teams.byId(settings.teamId);
    const suit = team.primary;
    const accent = team.accent;
    const nextTireCol = TIRE_SPECS[settings.pitTire].color;
    const working = pitCrew.state === "work";
    const releasing = pitCrew.state === "release";
    const side = pitCrew.side;

    ctx.save();
    ctx.translate(pitCrew.x, pitCrew.y);
    ctx.rotate(pitCrew.angle);

    // 1. Team Garage Canopy along the pit wall
    const gY = side * 52;
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.fillRect(-58, gY - 13, 120, 30);
    ctx.fillStyle = "#181d25";
    ctx.fillRect(-60, gY - 15, 120, 26);
    ctx.fillStyle = suit;
    ctx.fillRect(-60, gY - (side < 0 ? -7 : 15), 120, 5);
    ctx.fillStyle = accent;
    ctx.fillRect(-60, gY + (side < 0 ? 5 : -8), 120, 2.5);
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = "900 9px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${team.code} GARAGE`, 0, gY - 1);

    // 2. Fresh tire rack stacks waiting beside garage
    const rackColors = ["#ff2b2b", "#ffd600", "#f0f4f8"];
    rackColors.forEach((col, i) => {
      const rx = -48 + i * 14;
      const ry = side * 34;
      ctx.fillStyle = "#14181e";
      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    // 3. Overhead gantry light bar during stop
    if (working || releasing) {
      const lightColor = releasing ? "#00e676" : "#ff1717";
      ctx.fillStyle = lightColor;
      ctx.shadowColor = lightColor;
      ctx.shadowBlur = 12;
      ctx.fillRect(-20, side * 30, 40, 3.5);
      ctx.shadowBlur = 0;
    }

    // 4. Individual pit crew mechanics!
    const tNow = performance.now() * 0.025;
    for (let i = 0; i < pitCrew.members.length; i++) {
      const m = pitCrew.members[i];
      const jitter = working && m.spark ? Math.sin(tNow + i * 2) * 1.4 : 0;

      ctx.save();
      ctx.translate(m.x + jitter, m.y);
      ctx.rotate(m.ang);

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.beginPath();
      ctx.ellipse(1.5, 2, 5.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Mechanic shoulders / race suit
      ctx.fillStyle = suit;
      ctx.beginPath();
      ctx.roundRect(-4.5, -6.5, 9, 13, 3.5);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-1.5, -6, 2.5, 12);

      // Fresh tire carried by tire carrier
      if (m.carry && (pitCrew.state === "work" || pitCrew.state === "ready")) {
        ctx.fillStyle = "#14171c";
        ctx.beginPath();
        ctx.roundRect(4.2, -5.2, 6, 10.4, 2);
        ctx.fill();
        ctx.strokeStyle = working ? nextTireCol : "#ffd600";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Front/rear jack pole reaching under car nose/diffuser
      if (m.role === "jack" && working) {
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(14, 0);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.fillRect(12, -3.5, 4, 7);
      }

      // Lollipop STOP / GO disc!
      if (m.role === "lollipop" && (working || releasing)) {
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.fillStyle = releasing ? "#00e676" : "#ff1717";
        ctx.beginPath();
        ctx.arc(17, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Helmet
      ctx.fillStyle = "#f4f6fa";
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0e131b";
      ctx.fillRect(1.5, -2.5, 2.2, 5);

      ctx.restore();
    }

    ctx.restore();
  }

  function bakeTrackCanvas() {
    const b = track.bounds;
    const worldW = b.maxX - b.minX;
    const worldH = b.maxY - b.minY;
    const maxDim = 4000;
    const scale = Math.min(1, maxDim / Math.max(worldW, worldH));

    trackCanvas = document.createElement("canvas");
    trackCanvas.width = Math.ceil(worldW * scale);
    trackCanvas.height = Math.ceil(worldH * scale);
    trackCacheInfo = { minX: b.minX, minY: b.minY, scale };

    const g = trackCanvas.getContext("2d");
    g.scale(scale, scale);
    g.translate(-b.minX, -b.minY);

    const pts = track.points;
    const n = pts.length;
    const th = track.theme;

    function strokePath(width, color, dash) {
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < n; i++) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
      g.lineWidth = width;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.strokeStyle = color;
      if (dash) g.setLineDash(dash);
      else g.setLineDash([]);
      g.stroke();
      g.setLineDash([]);
    }

    // 1. Background ground with mowed lawn / plaza stripes
    g.fillStyle = th.ground;
    g.fillRect(b.minX, b.minY, worldW, worldH);
    const stripe = 130;
    g.fillStyle = th.groundAlt;
    for (let x = b.minX; x < b.maxX; x += stripe * 2) {
      g.fillRect(x, b.minY, stripe, worldH);
    }

    // Monaco harbour water along bottom & right edge
    if (th.water) {
      g.fillStyle = th.water;
      g.beginPath();
      g.moveTo(b.minX, b.maxY);
      g.lineTo(b.minX, b.maxY - 460);
      g.quadraticCurveTo(0, b.maxY - 380, b.maxX - 380, b.maxY - 440);
      g.lineTo(b.maxX, b.maxY - 120);
      g.lineTo(b.maxX, b.maxY);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.28)";
      g.lineWidth = 10;
      g.stroke();
    }

    // 2. Gravel / run-off traps & outer barrier wall
    const wallWidth = track.trackWidth + track.runoffWidth * 2;
    strokePath(wallWidth + 18, th.wall);
    strokePath(wallWidth, th.gravel);

    // Subtle stipple on gravel traps
    g.save();
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.lineWidth = wallWidth - 10;
    g.lineJoin = "round";
    g.strokeStyle = "rgba(255,255,255,0.06)";
    g.setLineDash([8, 22]);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    // 3. Pit lane tarmac apron & pit wall
    if (track.pitPoints.length > 2) {
      const pp = track.pitPoints;
      g.beginPath();
      g.moveTo(pp[0].x, pp[0].y);
      for (let i = 1; i < pp.length; i++) g.lineTo(pp[i].x, pp[i].y);
      g.lineWidth = 66;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = "#3a414d";
      g.stroke();

      g.lineWidth = 54;
      g.strokeStyle = "#242932";
      g.stroke();

      // Pit box highlighted markings
      const boxPt = pp[track.pitBoxIndex];
      if (boxPt) {
        g.save();
        g.translate(boxPt.x, boxPt.y);
        g.rotate(Math.atan2(boxPt.ty, boxPt.tx));
        g.fillStyle = "rgba(255, 214, 0, 0.22)";
        g.strokeStyle = "#ffd600";
        g.lineWidth = 3;
        g.fillRect(-44, -22, 88, 44);
        g.strokeRect(-44, -22, 88, 44);
        g.fillStyle = "#ffd600";
        g.font = "900 13px sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("PIT BOX", 0, 0);
        g.restore();
      }
      // Pit lane entry dashed chevron cue
      const entryPt = pp[2];
      if (entryPt) {
        g.save();
        g.translate(entryPt.x, entryPt.y);
        g.rotate(Math.atan2(entryPt.ty, entryPt.tx));
        g.fillStyle = "#ffd600";
        g.font = "900 13px sans-serif";
        g.textAlign = "center";
        g.fillText("PIT IN", 0, 4);
        g.restore();
      }
    }

    // 4. Asphalt edge shoulder & main tarmac surface
    strokePath(track.trackWidth + 24, th.asphaltEdge);
    const pat = createTarmacPattern();
    strokePath(track.trackWidth, pat || th.asphalt);

    // 5. Rubbered optimal racing line (adds huge visual realism + teaches player apexes!)
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const rx = p.x + p.nx * p.raceOffset;
      const ry = p.y + p.ny * p.raceOffset;
      if (i === 0) g.moveTo(rx, ry);
      else g.lineTo(rx, ry);
    }
    g.closePath();
    g.lineWidth = 36;
    g.strokeStyle = "rgba(10, 12, 16, 0.24)";
    g.lineJoin = "round";
    g.stroke();

    // 6. Track white boundary lines
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const wx = p.x + p.nx * side * (p.width * 0.5 - 3);
        const wy = p.y + p.ny * side * (p.width * 0.5 - 3);
        if (i === 0) g.moveTo(wx, wy);
        else g.lineTo(wx, wy);
      }
      g.closePath();
      g.lineWidth = 4;
      g.strokeStyle = "rgba(255,255,255,0.88)";
      g.stroke();
    }

    // 7. Red/White Apex Curbs on corners
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (p.curbSide === 0) continue;
      const side = p.curbSide;
      const next = pts[(i + 1) % n];
      const x1 = p.x + p.nx * side * (p.width * 0.5 + 3);
      const y1 = p.y + p.ny * side * (p.width * 0.5 + 3);
      const x2 = next.x + next.nx * side * (next.width * 0.5 + 3);
      const y2 = next.y + next.ny * side * (next.width * 0.5 + 3);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.lineWidth = 14;
      g.lineCap = "butt";
      g.strokeStyle = (i % 2 === 0) ? th.curbA : th.curbB;
      g.stroke();
    }

    // 8. DRS zone painted edge strips + DRS text
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (!p.inDrs) continue;
      const next = pts[(i + 1) % n];
      if (!next.inDrs) continue;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(p.x + p.nx * side * (p.width * 0.5 - 12), p.y + p.ny * side * (p.width * 0.5 - 12));
        g.lineTo(next.x + next.nx * side * (next.width * 0.5 - 12), next.y + next.ny * side * (next.width * 0.5 - 12));
        g.lineWidth = 4;
        g.strokeStyle = "rgba(0, 230, 118, 0.55)";
        g.stroke();
      }
      if (i > 0 && !pts[(i - 1 + n) % n].inDrs) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(Math.atan2(p.ty, p.tx));
        g.fillStyle = "rgba(0, 230, 118, 0.85)";
        g.font = "900 18px monospace";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("DRS ZONE", 45, 0);
        g.restore();
      }
    }

    // 9. Start / Finish checkered line & starting grid boxes
    const s0 = pts[0];
    g.save();
    g.translate(s0.x, s0.y);
    g.rotate(Math.atan2(s0.ty, s0.tx));
    const halfW = s0.width * 0.5 - 4;
    const sq = 12;
    const rows = Math.ceil((halfW * 2) / sq);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 2; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? "#ffffff" : "#111317";
        g.fillRect(c * sq - sq, -halfW + r * sq, sq, Math.min(sq, halfW - (-halfW + r * sq)));
      }
    }
    g.restore();

    // Paint 20 grid boxes behind start line
    for (let slot = 0; slot < 20; slot++) {
      const idx = (n - 3 - Math.floor(slot / 2) * 2 + n) % n;
      const gp = pts[idx];
      const lat = (slot % 2 === 0 ? -1 : 1) * (gp.width * 0.23);
      const bx = gp.x + gp.nx * lat;
      const by = gp.y + gp.ny * lat;
      g.save();
      g.translate(bx, by);
      g.rotate(Math.atan2(gp.ty, gp.tx));
      g.strokeStyle = "rgba(255,255,255,0.5)";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(22, -16);
      g.lineTo(22, 16);
      g.moveTo(22, -16);
      g.lineTo(8, -16);
      g.moveTo(22, 16);
      g.lineTo(8, 16);
      g.stroke();
      g.restore();
    }

    // 10. Grandstands
    for (const st of track.stands) {
      g.save();
      g.translate(st.x, st.y);
      g.rotate(st.angle);
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(-st.len / 2 + 8, -st.depth / 2 + 8, st.len, st.depth);
      g.fillStyle = th.standRoof;
      g.fillRect(-st.len / 2, -st.depth / 2, st.len, st.depth);
      // Colored seat ribs
      g.fillStyle = "rgba(30,40,56,0.22)";
      for (let x = -st.len / 2 + 12; x < st.len / 2; x += 22) {
        g.fillRect(x, -st.depth / 2, 4, st.depth);
      }
      g.fillStyle = th.accent;
      g.fillRect(-st.len / 2, -st.depth / 2, st.len, 7);
      g.restore();
    }

    // 11. Braking distance boards
    for (const br of track.boards) {
      g.save();
      g.translate(br.x, br.y);
      g.rotate(br.angle);
      g.fillStyle = "#111";
      g.fillRect(-16, -9, 32, 18);
      g.strokeStyle = "#fff";
      g.lineWidth = 2;
      g.strokeRect(-16, -9, 32, 18);
      g.fillStyle = "#ffd600";
      g.font = "900 10px monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(br.label, 0, 1);
      g.restore();
    }

    // 12. Trees
    for (const tr of track.trees) {
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.beginPath();
      g.arc(tr.x + 5, tr.y + 6, tr.r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = tr.shade === 0 ? th.treeA : th.treeB;
      g.beginPath();
      g.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.08)";
      g.beginPath();
      g.arc(tr.x - tr.r * 0.25, tr.y - tr.r * 0.25, tr.r * 0.45, 0, Math.PI * 2);
      g.fill();
    }

    // 13. Subtle night-race floodlight towers along straights (Bahrain, Jeddah, Abu Dhabi)
    const isNight = track.id === "bahrain" || track.id === "jeddah" || track.id === "abudhabi";
    if (isNight) {
      for (let i = 0; i < n; i += 22) {
        const p = pts[i];
        const side = i % 44 === 0 ? -1 : 1;
        const d = p.width * 0.5 + track.runoffWidth + 28;
        const lx = p.x + p.nx * side * d;
        const ly = p.y + p.ny * side * d;
        const lg = g.createRadialGradient(lx, ly, 4, lx, ly, 165);
        lg.addColorStop(0, "rgba(255, 244, 214, 0.34)");
        lg.addColorStop(0.5, "rgba(255, 232, 180, 0.11)");
        lg.addColorStop(1, "rgba(255, 232, 180, 0)");
        g.fillStyle = lg;
        g.beginPath();
        g.arc(lx, ly, 165, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#fff8e1";
        g.beginPath();
        g.arc(lx, ly, 4.5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  /* -------------------- SAFETY CAR SYSTEM -------------------- */
  function clearSafetyCar() {
    safetyCar = null;
    if (el.scBadge) el.scBadge.classList.add("hidden");
  }

  function deploySafetyCar(manual = false) {
    if (!track || safetyCar || phase !== "racing") return;
    computeStandings();
    const leader = standingsCache[0] || player;
    const n = track.points.length;
    const spawnIdx = (leader.trackIdx + 7) % n;
    const sp = track.points[spawnIdx];
    safetyCar = {
      active: true,
      x: sp.x,
      y: sp.y,
      angle: Math.atan2(sp.ty, sp.tx),
      speed: 340,
      trackIdx: spawnIdx,
      timer: 11.5,
      inThisLapShown: false,
      flashPhase: 0,
      leaving: false,
    };
    scCooldown = 28;
    if (el.scBadge) el.scBadge.classList.remove("hidden");
    showBanner(manual ? "SAFETY CAR DEPLOYED!" : "INCIDENT — SAFETY CAR DEPLOYED!", "yellow", 2.8);
    window.F1Audio.playStartBeep();
  }

  function updateSafetyCar(dt) {
    if (scCooldown > 0 && !safetyCar && phase === "racing") scCooldown -= dt;
    if (!safetyCar || !track) return;

    safetyCar.flashPhase += dt * 9.5;
    safetyCar.timer -= dt;
    if (el.scTimer) el.scTimer.textContent = `${Math.max(0, Math.ceil(safetyCar.timer))}s`;

    if (safetyCar.timer <= 3.0 && !safetyCar.inThisLapShown) {
      safetyCar.inThisLapShown = true;
      safetyCar.leaving = true;
      showBanner("SAFETY CAR IN THIS LAP — GET READY!", "yellow", 2.2);
    }

    const n = track.points.length;
    const targetIdx = (safetyCar.trackIdx + 5) % n;
    const tp = track.points[targetIdx];
    const leaveOffset = safetyCar.leaving ? track.pitSide * track.trackWidth * 0.42 : 0;
    const tx = tp.x + tp.nx * (tp.raceOffset * 0.5 + leaveOffset);
    const ty = tp.y + tp.ny * (tp.raceOffset * 0.5 + leaveOffset);

    const desiredAng = Math.atan2(ty - safetyCar.y, tx - safetyCar.x);
    const err = wrapAngle(desiredAng - safetyCar.angle);
    safetyCar.angle = wrapAngle(safetyCar.angle + clamp(err * 3.8, -3.2, 3.2) * dt);

    const targetSpd = Math.min(410, tp.targetSpeed * 0.65);
    safetyCar.speed = lerp(safetyCar.speed, targetSpd, clamp(dt * 3, 0, 1));
    safetyCar.x += Math.cos(safetyCar.angle) * safetyCar.speed * dt;
    safetyCar.y += Math.sin(safetyCar.angle) * safetyCar.speed * dt;
    safetyCar.trackIdx = track.findClosest(safetyCar.x, safetyCar.y, safetyCar.trackIdx).index;

    if (safetyCar.timer <= 0) {
      clearSafetyCar();
      showBanner("GREEN FLAG — RACING RESUMES!", "green", 2.4);
      window.F1Audio.playLightsOut();
    }
  }

  function drawSafetyCar() {
    if (!safetyCar) return;
    const sc = safetyCar;
    const blink = Math.sin(sc.flashPhase) > 0;
    const lightCol = sc.leaving ? "#00e676" : (blink ? "#ffaa00" : "#ff4500");

    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.rotate(sc.angle);

    // Pulsing amber/green roof light halo
    ctx.fillStyle = sc.leaving ? "rgba(0, 230, 118, 0.22)" : (blink ? "rgba(255, 196, 0, 0.28)" : "rgba(255, 85, 0, 0.16)");
    ctx.beginPath();
    ctx.arc(0, 0, 38 + Math.sin(sc.flashPhase * 2) * 6, 0, Math.PI * 2);
    ctx.fill();

    // Contact shadow
    ctx.fillStyle = "rgba(0,0,0,0.40)";
    ctx.beginPath();
    ctx.roundRect(-21, -9, 46, 22, 7);
    ctx.fill();

    // GT Safety Car body
    ctx.fillStyle = "#d8dee9";
    ctx.beginPath();
    ctx.roundRect(-23, -10.5, 46, 21, 7);
    ctx.fill();

    // Official green stripe & cabin roof
    ctx.fillStyle = "#00a896";
    ctx.fillRect(-19, -3.5, 38, 7);
    ctx.fillStyle = "#11161f";
    ctx.beginPath();
    ctx.roundRect(-10, -7.8, 22, 15.6, 4);
    ctx.fill();

    // Windshield reflection
    ctx.fillStyle = "rgba(180, 225, 255, 0.42)";
    ctx.fillRect(6, -6.5, 5, 13);

    // Headlight beams
    const beam = ctx.createLinearGradient(22, 0, 95, 0);
    beam.addColorStop(0, "rgba(255, 248, 210, 0.42)");
    beam.addColorStop(1, "rgba(255, 248, 210, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(22, -9);
    ctx.lineTo(95, -26);
    ctx.lineTo(95, 26);
    ctx.lineTo(22, 9);
    ctx.closePath();
    ctx.fill();

    // Flashing Safety Car roof light bar
    ctx.fillStyle = "#1e242e";
    ctx.fillRect(-4, -8.5, 6, 17);
    ctx.fillStyle = lightCol;
    ctx.shadowColor = lightCol;
    ctx.shadowBlur = 16;
    ctx.fillRect(-3, -7.5, 4, 6);
    ctx.fillRect(-3, 1.5, 4, 6);
    ctx.shadowBlur = 0;

    // Rear brake lights
    ctx.fillStyle = "#ff1717";
    ctx.fillRect(-23.5, -8.5, 1.8, 5);
    ctx.fillRect(-23.5, 3.5, 1.8, 5);

    ctx.restore();

    ctx.save();
    ctx.font = "900 10px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = sc.leaving ? "#00e676" : "#ffd600";
    ctx.beginPath();
    ctx.roundRect(sc.x - 16, sc.y - 29, 32, 13, 3);
    ctx.fill();
    ctx.fillStyle = "#0b0e14";
    ctx.fillText("SC", sc.x, sc.y - 19.5);
    ctx.restore();
  }

  /* -------------------- CAR FACTORY & GRID -------------------- */
  function createCar(team, driver, slot, isPlayer, isAttract = false) {
    const n = track.points.length;
    const idx = (n - 3 - Math.floor(slot / 2) * 2 + n) % n;
    const gp = track.points[idx];
    const lat = (slot % 2 === 0 ? -1 : 1) * (gp.width * 0.23);
    const x = gp.x + gp.nx * lat;
    const y = gp.y + gp.ny * lat;
    const angle = Math.atan2(gp.ty, gp.tx);
    const tire = isPlayer ? settings.startTire : (["soft", "medium", "hard"][slot % 3]);

    return {
      team,
      driver,
      isPlayer,
      isAI: !isPlayer || isAttract,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      speed: 0,
      steerAngle: 0,
      throttle: 0,
      brake: 0,
      slip: 0,
      gear: 1,
      rpmNorm: 0.15,
      surface: "asphalt",
      ers: 100,
      ersActive: false,
      drsAvailable: false,
      drsActive: false,
      tireCompound: tire,
      tireWear: 100,
      inPit: false,
      pitServicing: false,
      pitDoneThisLap: false,
      pitTimer: 0,
      pitDuration: 2.3,
      trackIdx: idx,
      lateral: lat,
      lap: 1,
      maxIdxInLap: 0,
      passedS1: false,
      passedS2: false,
      lapStartTime: 0,
      sectorStartTime: 0,
      currentLapTime: 0,
      bestLap: null,
      totalProgress: -slot * 0.0005,
      finished: false,
      finishTime: null,
      wrongWay: false,
      aiOffset: (Math.random() - 0.5) * 24,
      aiTargetOffset: 0,
      aiPassCooldown: 0,
      aiSkill: driver.rating * (0.97 + Math.random() * 0.05),
      lastSkidX: null,
      lastSkidY: null,
    };
  }

  function spawnCars(attractMode = false) {
    cars = [];
    const teams = window.F1Teams.list;
    const selTeam = window.F1Teams.byId(settings.teamId);
    const selDriver = selTeam.drivers[settings.driverIdx] || selTeam.drivers[0];

    if (!attractMode && settings.mode === "tt") {
      // Solo Time Trial: start rolling near the straight for quick hotlap!
      const pCar = createCar(selTeam, selDriver, 0, true, false);
      const n = track.points.length;
      const startIdx = n - 16;
      const sp = track.points[startIdx];
      pCar.x = sp.x;
      pCar.y = sp.y;
      pCar.angle = Math.atan2(sp.ty, sp.tx);
      pCar.trackIdx = startIdx;
      pCar.vx = sp.tx * 500;
      pCar.vy = sp.ty * 500;
      pCar.speed = 500;
      pCar.lap = 0; // out-lap until crossing line
      cars.push(pCar);
      player = pCar;
      cam.x = pCar.x;
      cam.y = pCar.y;
      return;
    }

    // Build rival pool from all 10 teams
    const gridEntries = [];
    if (settings.gridSize === 20 && !attractMode) {
      // Full 20-car F1 grid (all 20 drivers)
      teams.forEach((t) => {
        t.drivers.forEach((d) => {
          if (t.id === selTeam.id && d.code === selDriver.code) return;
          gridEntries.push({ team: t, driver: d });
        });
      });
    } else {
      // 10-car grid: 1 car from EVERY F1 team!
      teams.forEach((t) => {
        if (!attractMode && t.id === selTeam.id) return;
        gridEntries.push({ team: t, driver: t.drivers[0] });
      });
    }

    // Sort rivals strongest first for authentic F1 starting order
    gridEntries.sort((a, b) => b.driver.rating - a.driver.rating);

    if (attractMode) {
      gridEntries.forEach((entry, i) => {
        cars.push(createCar(entry.team, entry.driver, i, false, true));
      });
      player = cars[0];
      cam.x = player.x;
      cam.y = player.y;
      // Give cars a rolling start in attract mode for instant action
      cars.forEach((c) => {
        const p = track.points[c.trackIdx];
        c.vx = p.tx * 480;
        c.vy = p.ty * 480;
        c.speed = 480;
      });
      return;
    }

    // Insert player in the midfield pack for immediate wheel-to-wheel fun!
    const playerSlot = Math.min(gridEntries.length, settings.gridSize === 20 ? 11 : 5);
    const fullOrder = [...gridEntries];
    fullOrder.splice(playerSlot, 0, { team: selTeam, driver: selDriver, isPlayer: true });

    fullOrder.forEach((entry, i) => {
      const car = createCar(entry.team, entry.driver, i, !!entry.isPlayer, false);
      cars.push(car);
      if (entry.isPlayer) player = car;
    });

    cam.x = player.x;
    cam.y = player.y;
    lastPlayerPos = playerSlot + 1;
    el.hudPosTotal.textContent = `/ ${cars.length}`;
  }

  /* -------------------- TUTORIAL (MAX VERSTAPPEN LEAD) -------------------- */
  function startTutorial() {
    window.F1Audio.init();
    tutorialActive = true;
    activeSessionIsCareer = false;
    tutStep = 0;
    tutHold = 0;
    settings.mode = "tt";
    const tutTrack = isTrackUnlocked(settings.trackId) ? settings.trackId : window.F1Tracks.defs[0].id;
    settings.trackId = tutTrack;
    loadTrack(tutTrack);

    // Pick player's chosen team/driver (if player chose VER, give them Hamilton vs Max? Let's keep Max #1 as Lead Coach!)
    const selTeam = window.F1Teams.byId(settings.teamId);
    const selDrv = selTeam.drivers[settings.driverIdx] || selTeam.drivers[0];
    const rbr = window.F1Teams.byId("redbull");
    const ver = rbr.drivers[0]; // Max Verstappen #1

    cars = [];
    const n = track.points.length;
    const pIdx = n - 18;
    const mIdx = n - 12;

    const pCar = createCar(selTeam, selDrv, 0, true, false);
    const pPt = track.points[pIdx];
    pCar.x = pPt.x;
    pCar.y = pPt.y;
    pCar.angle = Math.atan2(pPt.ty, pPt.tx);
    pCar.trackIdx = pIdx;
    pCar.vx = 0;
    pCar.vy = 0;
    pCar.speed = 0;
    pCar.lap = 0;
    cars.push(pCar);
    player = pCar;

    maxLeader = createCar(rbr, ver, 0, false, true);
    const mPt = track.points[mIdx];
    maxLeader.x = mPt.x;
    maxLeader.y = mPt.y;
    maxLeader.angle = Math.atan2(mPt.ty, mPt.tx);
    maxLeader.trackIdx = mIdx;
    maxLeader.isCoach = true;
    maxLeader.aiSkill = 0.78; // Friendly pace so the player can easily follow Max!
    cars.push(maxLeader);

    cam.x = pCar.x;
    cam.y = pCar.y;

    hideAllMenus();
    el.hud.classList.remove("hidden");
    el.startGantry.classList.add("hidden");
    el.pitBanner.classList.add("hidden");
    el.wrongWayBanner.classList.add("hidden");
    el.deltaPill.classList.add("hidden");
    el.tutorialHud.classList.remove("hidden");
    el.hudPosTotal.textContent = "/ 2";
    updateTeamInfoLabel();
    renderTutorialStep();

    phase = "racing";
    raceTime = 0;
    drsRequested = false;
    showBanner("FOLLOW MAX VERSTAPPEN (#1)!", "yellow", 2.4);
  }

  function renderTutorialStep() {
    const st = TUT_STEPS[tutStep];
    if (!st) return;
    el.tutProgress.textContent = `${tutStep + 1} / ${TUT_STEPS.length}`;
    el.tutTitle.textContent = st.title;
    el.tutDesc.innerHTML = st.desc;
    el.tutBarFill.style.width = "0%";
  }

  function updateTutorial(dt) {
    if (!tutorialActive || !player || phase !== "racing") return;
    // Dynamically pace Max Verstappen so he always stays ~120-260px ahead leading the player!
    if (maxLeader) {
      const n = track.points.length;
      let deltaIdx = maxLeader.trackIdx - player.trackIdx;
      if (deltaIdx < -n / 2) deltaIdx += n;
      if (deltaIdx > n / 2) deltaIdx -= n;
      if (deltaIdx > 14) maxLeader.aiSkill = 0.48;
      else if (deltaIdx > 8) maxLeader.aiSkill = 0.68;
      else if (deltaIdx < 2) maxLeader.aiSkill = 0.96;
      else maxLeader.aiSkill = 0.80;
    }

    const st = TUT_STEPS[tutStep];
    if (!st) return;
    if (st.check(player)) {
      tutHold += dt;
    } else {
      tutHold = Math.max(0, tutHold - dt * 0.25);
    }
    el.tutBarFill.style.width = `${Math.round(clamp(tutHold / st.goal, 0, 1) * 100)}%`;

    if (tutHold >= st.goal) {
      tutHold = 0;
      tutStep += 1;
      window.F1Audio.playLapChime(true);
      if (tutStep >= TUT_STEPS.length) {
        tutorialActive = false;
        el.tutorialHud.classList.add("hidden");
        showBanner("TUTORIAL COMPLETE! READY FOR GRAND PRIX!", "green", 3.4);
      } else {
        showBanner(`STEP ${tutStep} COMPLETE!`, "green", 1.3);
        renderTutorialStep();
      }
    }
  }

  function drawTutorialGuide() {
    if (!tutorialActive || !maxLeader || !player) return;
    // Draw glowing golden chevron racing guide between Player and Max Verstappen
    const dx = maxLeader.x - player.x;
    const dy = maxLeader.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 60 && dist < 900) {
      ctx.save();
      const steps = 6;
      const pulse = (performance.now() * 0.004) % 1;
      for (let i = 1; i < steps; i++) {
        const f = clamp((i + pulse * 0.8) / steps, 0.08, 0.94);
        const gx = lerp(player.x, maxLeader.x, f);
        const gy = lerp(player.y, maxLeader.y, f);
        ctx.fillStyle = `rgba(255, 214, 0, ${0.22 + (1 - f) * 0.45})`;
        ctx.beginPath();
        ctx.arc(gx, gy, 5.5 - f * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Highlight ring + "LEAD" pill around Max Verstappen!
    ctx.save();
    ctx.strokeStyle = "rgba(255, 214, 0, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(maxLeader.x, maxLeader.y, 30 + Math.sin(performance.now() * 0.008) * 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = "900 10px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd600";
    ctx.beginPath();
    ctx.roundRect(maxLeader.x - 42, maxLeader.y - 44, 84, 15, 4);
    ctx.fill();
    ctx.fillStyle = "#0b0e14";
    ctx.fillText("MAX • FOLLOW", maxLeader.x, maxLeader.y - 33.5);
    ctx.restore();
  }

  /* -------------------- RACE LIFECYCLE -------------------- */
  function startRace() {
    window.F1Audio.init();
    tutorialActive = false;
    maxLeader = null;
    clearSafetyCar();
    scCooldown = 12;
    loadTrack(settings.trackId);
    if (r3d && r3d.enabled) r3d.buildTrack(track);
    spawnCars(false);
    updateTeamInfoLabel();

    hideAllMenus();
    el.hud.classList.remove("hidden");
    el.pitBanner.classList.add("hidden");
    el.wrongWayBanner.classList.add("hidden");
    el.deltaPill.classList.add("hidden");
    el.tutorialHud.classList.add("hidden");
    el.hudSectors.forEach((s) => (s.className = "sector-pill"));

    raceTime = 0;
    drsRequested = false;

    if (settings.mode === "tt") {
      phase = "racing";
      el.startGantry.classList.add("hidden");
      showBanner("TIME TRIAL — FLYING LAP", "purple", 2.2);
    } else {
      phase = "countdown";
      countdownTimer = 0;
      countdownLights = 0;
      lastCountdownBeep = -1;
      el.startGantry.classList.remove("hidden");
      updateGantryLights(0, false);
    }
    updateHud(0.016);
  }

  function returnToMenu() {
    if (activeSessionIsCareer) {
      openCareer();
    } else {
      openHome();
    }
  }

  function togglePause(force) {
    if (phase !== "racing" && phase !== "paused" && phase !== "countdown") return;
    const shouldPause = force !== undefined ? force : phase !== "paused";
    if (shouldPause) {
      phase = "paused";
      window.F1Audio.silenceEngine();
      el.pauseOverlay.classList.remove("hidden");
    } else {
      phase = countdownTimer < 3.6 && settings.mode === "race" && raceTime === 0 ? "countdown" : "racing";
      el.pauseOverlay.classList.add("hidden");
    }
  }

  function updateGantryLights(onCount, go) {
    gantryState = { onCount, go };
    const pods = el.startGantry.querySelectorAll(".light-pod");
    pods.forEach((pod, idx) => {
      pod.classList.toggle("on", !go && idx < onCount);
      pod.classList.toggle("go", go);
    });
  }

  /* -------------------- PHYSICS & AI -------------------- */
  function samplePitLane(car) {
    if (!track.pitPoints.length) return false;
    let bestD = Infinity;
    let bestPt = null;
    for (let i = 0; i < track.pitPoints.length; i++) {
      const pp = track.pitPoints[i];
      const d = Math.hypot(car.x - pp.x, car.y - pp.y);
      if (d < bestD) {
        bestD = d;
        bestPt = pp;
      }
    }
    if (bestD < 36 && bestPt && Math.abs(bestPt.lat) > track.trackWidth * 0.3) {
      car.inPit = true;
      if (bestPt.isBox && !car.pitDoneThisLap && !car.pitServicing && (car.tireWear < 96 || car.speed < 280)) {
        // Trigger pit service stop & align squarely in pit box!
        car.pitServicing = true;
        car.pitTimer = 0;
        car.pitDuration = 2.15 + Math.random() * 0.55;
        car.vx = 0;
        car.vy = 0;
        car.speed = 0;
        if (car.isPlayer && pitCrew) {
          car.x = pitCrew.x;
          car.y = pitCrew.y;
          car.angle = pitCrew.angle;
          car.steerAngle = 0;
          window.F1Audio.playPitGun();
          el.pitBanner.classList.remove("hidden");
          el.pitSub.textContent = `CREW FITTING ${TIRE_SPECS[settings.pitTire].name.toUpperCase()} TIRES...`;
        }
      }
      return true;
    }
    car.inPit = false;
    return false;
  }

  function computeAiInput(car, dt) {
    const n = track.points.length;
    const diff = DIFF_SPECS[settings.difficulty] || DIFF_SPECS.pro;
    const paceScale = (phase === "menu" ? 0.90 : diff.aiPace) * car.aiSkill;

    // Lookahead scales with speed
    const lookSteps = Math.round(clamp(5 + car.speed * 0.015, 5, 16));
    const targetIdx = (car.trackIdx + lookSteps) % n;
    const tp = track.points[targetIdx];

    // Lateral traffic avoidance, overtaking & defensive blocking!
    car.aiPassCooldown -= dt;
    let passPush = 0;
    let chasingAhead = false;
    let defendInside = 0;
    for (let i = 0; i < cars.length; i++) {
      const other = cars[i];
      if (other === car || other.pitServicing) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const d = Math.hypot(dx, dy);
      if (d < 175 && d > 1) {
        const fwd = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
        const side = dx * -Math.sin(car.angle) + dy * Math.cos(car.angle);
        if (fwd > 14 && fwd < 145) {
          if (Math.abs(side) < 34) {
            passPush = (side >= 0 ? -1 : 1) * 48;
            chasingAhead = true;
          }
        } else if (fwd < -16 && fwd > -105 && Math.abs(side) < 38 && phase === "racing") {
          // Defend the racing line gently when a rival closes behind
          defendInside = tp.curvature >= 0 ? 18 : -18;
        }
      }
    }
    if (passPush !== 0) {
      car.aiTargetOffset = clamp(tp.raceOffset + passPush, -tp.width * 0.37, tp.width * 0.37);
    } else if (defendInside !== 0) {
      car.aiTargetOffset = clamp(tp.raceOffset + defendInside, -tp.width * 0.34, tp.width * 0.34);
    } else if (car.aiPassCooldown <= 0) {
      car.aiTargetOffset = clamp(tp.raceOffset + (Math.random() - 0.5) * 18, -tp.width * 0.32, tp.width * 0.32);
      car.aiPassCooldown = 0.75 + Math.random() * 1.25;
    }
    car.aiOffset = lerp(car.aiOffset, car.aiTargetOffset, clamp(dt * 3.8, 0, 1));

    const tx = tp.x + tp.nx * car.aiOffset;
    const ty = tp.y + tp.ny * car.aiOffset;
    const desiredAng = Math.atan2(ty - car.y, tx - car.x);
    const err = wrapAngle(desiredAng - car.angle);
    const steer = clamp(err * 2.55, -1, 1);

    // Braking & throttle from precomputed curvature speed profile
    const lookSpeedIdx = (car.trackIdx + 4) % n;
    const lookFarIdx = (car.trackIdx + 9) % n;
    const minTarget = Math.min(track.points[lookSpeedIdx].targetSpeed, track.points[lookFarIdx].targetSpeed);
    let desiredSpeed = minTarget * paceScale * (car.drsActive ? 1.07 : 1.0);
    if (safetyCar && phase === "racing") {
      desiredSpeed = Math.min(desiredSpeed, safetyCar.speed * 0.96);
    }

    let throttle = 0;
    let brake = 0;
    if (car.speed < desiredSpeed - 12) {
      throttle = clamp((desiredSpeed - car.speed) / 90 + 0.35, 0, 1);
    } else if (car.speed > desiredSpeed + 20) {
      brake = clamp((car.speed - desiredSpeed) / 140, 0, 1);
    } else {
      throttle = 0.5;
    }

    // AI deploys ERS on straights when chasing a rival ahead or defending!
    const wantErs = phase === "racing" && !car.isCoach && car.ers > 28 && throttle > 0.8 && Math.abs(err) < 0.16 && (chasingAhead || defendInside !== 0 || car.ers > 82);
    // AI opens DRS in zones on straights
    const wantDrs = car.drsAvailable && Math.abs(err) < 0.25 && brake < 0.1;
    return { steer, throttle, brake, ers: wantErs, drsToggle: wantDrs && !car.drsActive };
  }

  function stepCar(car, dt, canDrive) {
    // Handle active pit stop service
    if (car.pitServicing) {
      car.pitTimer += dt;
      if (car.isPlayer) {
        const pct = clamp(car.pitTimer / car.pitDuration, 0, 1);
        el.pitBarFill.style.width = `${Math.round(pct * 100)}%`;
      }
      if (car.pitTimer >= car.pitDuration) {
        car.pitServicing = false;
        car.pitDoneThisLap = true;
        car.tireWear = 100;
        if (car.isPlayer) {
          car.tireCompound = settings.pitTire;
          el.pitBanner.classList.add("hidden");
          showBanner(`PIT COMPLETE ${car.pitTimer.toFixed(1)}S — ${TIRE_SPECS[car.tireCompound].name.toUpperCase()}`, "green", 2.4);
        }
      }
      return;
    }

    let steerIn = 0;
    let throttleIn = 0;
    let brakeIn = 0;
    let ersIn = false;

    if (canDrive) {
      if (car.isAI || car.finished) {
        const ai = computeAiInput(car, dt);
        steerIn = ai.steer;
        throttleIn = ai.throttle;
        brakeIn = ai.brake;
        ersIn = !!ai.ers;
        if (ai.drsToggle) car.drsActive = true;
      } else {
        if (keys.ArrowLeft || keys.KeyA || touch.left) steerIn -= 1;
        if (keys.ArrowRight || keys.KeyD || touch.right) steerIn += 1;
        if (keys.ArrowUp || keys.KeyW || touch.gas) throttleIn = 1;
        if (keys.ArrowDown || keys.KeyS || touch.brake) brakeIn = 1;
        ersIn = !!(keys.Space || keys.ShiftLeft || keys.ShiftRight || touch.ers);
        if (drsRequested) {
          drsRequested = false;
          if (car.drsAvailable) {
            car.drsActive = !car.drsActive;
            window.F1Audio.playDrsToggle(car.drsActive);
            if (car.drsActive) showBanner("DRS OPEN", "green", 1.1);
          }
        }
      }
    }

    car.throttle = throttleIn;
    car.brake = brakeIn;
    car.steerAngle = lerp(car.steerAngle, steerIn * 0.42, clamp(dt * 12, 0, 1));

    // Closest point on track spline
    const closest = track.findClosest(car.x, car.y, car.trackIdx);
    const prevIdx = car.trackIdx;
    const tp = closest.point;
    car.trackIdx = closest.index;
    car.lateral = closest.lateral;

    // Check pit lane
    const onPit = samplePitLane(car);

    // Determine surface
    const halfW = tp.width * 0.5;
    const absLat = Math.abs(closest.lateral);
    if (onPit) {
      car.surface = "pit";
    } else if (absLat <= halfW - 2) {
      car.surface = "asphalt";
    } else if (absLat <= halfW + 14) {
      car.surface = "curb";
    } else if (absLat <= halfW + track.runoffWidth - 6) {
      car.surface = track.id === "monaco" ? "asphalt" : "gravel";
    } else {
      car.surface = "grass";
    }

    // DRS availability
    const wasAvail = car.drsAvailable;
    car.drsAvailable = !onPit && tp.inDrs && (settings.mode === "tt" || car.lap >= 1);
    if (car.isPlayer && car.drsAvailable && !wasAvail) {
      showBanner("DRS AVAILABLE — PRESS E", "yellow", 1.4);
    }
    if (!car.drsAvailable || brakeIn > 0.12) {
      car.drsActive = false;
    }

    // ERS battery boost & regen
    car.ersActive = ersIn && car.ers > 2 && throttleIn > 0.1 && !onPit;
    if (car.ersActive) {
      car.ers = Math.max(0, car.ers - 26 * dt);
    } else {
      const regen = brakeIn > 0.1 ? 16 : 6.5;
      car.ers = Math.min(100, car.ers + regen * dt);
    }

    // Decompose velocity into forward & lateral components
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    let vFwd = car.vx * fx + car.vy * fy;
    let vLat = car.vx * rx + car.vy * ry;

    // Tire grip & wear
    const tSpec = TIRE_SPECS[car.tireCompound] || TIRE_SPECS.soft;
    const wearMult = 0.68 + 0.32 * (car.tireWear / 100);
    let surfaceGrip = 1.0;
    let dragExtra = 0;
    if (car.surface === "curb") { surfaceGrip = 0.94; dragExtra = 0.08; }
    else if (car.surface === "gravel") { surfaceGrip = 0.48; dragExtra = 2.15; }
    else if (car.surface === "grass") { surfaceGrip = 0.56; dragExtra = 1.45; }

    // Downforce gives extra high-speed grip
    const speedNorm = clamp(Math.abs(vFwd) / 960, 0, 1.2);
    const downforce = 1.0 + speedNorm * 0.55;
    const grip = tSpec.grip * wearMult * surfaceGrip * downforce;

    // Slipstream / drafting behind another car on a straight!
    let inDraft = false;
    if (car.speed > 320 && !onPit) {
      for (let i = 0; i < cars.length; i++) {
        const other = cars[i];
        if (other === car || other.pitServicing) continue;
        const dx = other.x - car.x;
        const dy = other.y - car.y;
        const fwd = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
        if (fwd > 42 && fwd < 210) {
          const side = Math.abs(dx * -Math.sin(car.angle) + dy * Math.cos(car.angle));
          if (side < 28) {
            inDraft = true;
            break;
          }
        }
      }
    }

    // Engine thrust & top speed
    const pitCap = onPit ? 265 : Infinity;
    let accel = 625 * throttleIn;
    if (car.ersActive) accel += 235;
    if (car.drsActive) accel += 75;
    if (inDraft) accel += 52;

    const baseDrag = (car.drsActive ? 0.49 : 0.62) - (inDraft ? 0.055 : 0);
    vFwd += accel * dt;

    // Braking / Reverse
    if (brakeIn > 0) {
      if (vFwd > 15) {
        vFwd = Math.max(0, vFwd - 920 * brakeIn * Math.max(0.55, surfaceGrip) * dt);
      } else {
        vFwd = Math.max(-180, vFwd - 240 * brakeIn * dt);
      }
    }

    // Aero & surface drag
    vFwd -= vFwd * (baseDrag + dragExtra) * dt;
    if (vFwd > pitCap) vFwd = lerp(vFwd, pitCap, clamp(dt * 8, 0, 1));
    if (car.ersActive && vFwd > 890) vFwd = Math.min(1045, vFwd + 30 * dt);

    // Steering angular velocity (responsive at all speeds, stable at high speed)
    const dirSign = vFwd >= -5 ? 1 : -1;
    const steerScale = clamp(Math.abs(vFwd) / 145, 0, 1) * (1.0 - speedNorm * 0.24);
    const turnRate = 3.05 * steerIn * steerScale * dirSign * Math.min(1.12, Math.max(0.75, surfaceGrip));
    car.angle = wrapAngle(car.angle + turnRate * dt);

    // Lateral tire scrub / drift grip
    const latKill = clamp(grip * 6.8 * dt, 0, 0.96);
    vLat *= (1 - latKill);

    // Tire wear accumulation (higher under lateral slip & heavy braking)
    const slip = clamp(Math.abs(vLat) / 210, 0, 1.5);
    car.slip = slip;
    if (canDrive && !car.isAI && phase === "racing" && settings.mode === "race") {
      const wearRate = tSpec.wear * (0.18 + slip * 0.95 + brakeIn * 0.45) * speedNorm;
      car.tireWear = Math.max(12, car.tireWear - wearRate * dt);
    }

    // Reconstruct world velocity
    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    const nrx = -nfy;
    const nry = nfx;
    car.vx = nfx * vFwd + nrx * vLat;
    car.vy = nfy * vFwd + nry * vLat;
    car.speed = Math.hypot(car.vx, car.vy);

    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Barrier collision (keeps cars smoothly inside the circuit walls)
    const barrierR = halfW + track.runoffWidth - 14;
    const post = track.findClosest(car.x, car.y, car.trackIdx);
    const postLat = post.lateral;
    if (Math.abs(postLat) > barrierR && !onPit) {
      const side = Math.sign(postLat);
      car.x = post.point.x + post.point.nx * side * barrierR;
      car.y = post.point.y + post.point.ny * side * barrierR;
      const vn = car.vx * post.point.nx + car.vy * post.point.ny;
      if (vn * side > 0) {
        car.vx -= post.point.nx * vn * 1.25;
        car.vy -= post.point.ny * vn * 1.25;
        car.vx *= 0.80;
        car.vy *= 0.80;
        const hitStr = clamp(Math.abs(vn) / 280, 0.15, 1);
        spawnSparks(car.x, car.y, Math.round(4 + hitStr * 6), "#ffcf40");
        if (car.isPlayer && hitStr > 0.25) {
          cam.shake = Math.max(cam.shake, hitStr * 7);
          window.F1Audio.playImpact(hitStr);
        }
      }
    }

    // Wrong way detection
    const dotHeading = Math.cos(car.angle) * tp.tx + Math.sin(car.angle) * tp.ty;
    car.wrongWay = car.speed > 75 && dotHeading < -0.45 && !onPit;

    // Gear & RPM telemetry
    const kmh = car.speed * PX_TO_KMH;
    let g = 1;
    for (let i = 1; i < GEAR_RATIOS.length; i++) {
      if (kmh > GEAR_RATIOS[i] * 0.96) g = Math.min(8, i + 1);
    }
    car.gear = kmh < 5 && throttleIn < 0.05 ? 0 : g;
    const prevTop = car.gear <= 1 ? 0 : GEAR_RATIOS[car.gear - 1] * 0.72;
    const curTop = GEAR_RATIOS[Math.max(1, car.gear)];
    car.rpmNorm = clamp((kmh - prevTop) / Math.max(1, curTop - prevTop), 0.12, 1.0);

    // Visual effects: skid marks, curb sparks, gravel plumes, ERS sparks
    if ((slip > 0.34 || brakeIn > 0.7) && car.speed > 120 && car.surface === "asphalt") {
      if (car.lastSkidX !== null && Math.hypot(car.x - car.lastSkidX, car.y - car.lastSkidY) < 60) {
        skidMarks.push({
          x1: car.lastSkidX, y1: car.lastSkidY, x2: car.x, y2: car.y,
          nx: nrx * 7, ny: nry * 7,
          alpha: clamp(0.18 + slip * 0.24, 0.12, 0.42),
        });
        if (skidMarks.length > 900) skidMarks.splice(0, 120);
      }
      car.lastSkidX = car.x;
      car.lastSkidY = car.y;
    } else {
      car.lastSkidX = null;
      car.lastSkidY = null;
    }

    if (car.surface === "curb" && car.speed > 320 && Math.random() < 0.35) {
      spawnSparks(car.x - nfx * 14, car.y - nfy * 14, 1, "#ffdb58");
      if (car.isPlayer) cam.shake = Math.max(cam.shake, 1.8);
    }
    if ((car.surface === "gravel" || car.surface === "grass") && car.speed > 80 && Math.random() < 0.55) {
      particles.push({
        x: car.x - nfx * 16 + (Math.random() - 0.5) * 14,
        y: car.y - nfy * 16 + (Math.random() - 0.5) * 14,
        vx: -car.vx * 0.12 + (Math.random() - 0.5) * 45,
        vy: -car.vy * 0.12 + (Math.random() - 0.5) * 45,
        r: 4 + Math.random() * 6,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color: car.surface === "gravel" ? "#c2a878" : "#3a7d44",
      });
    }
    if (car.ersActive && Math.random() < 0.6) {
      spawnSparks(car.x - nfx * 21, car.y - nfy * 21, 1, "#00e5ff");
    }
    // Realistic front-tire lockup smoke under heavy braking!
    if (brakeIn > 0.72 && car.speed > 260 && car.surface === "asphalt" && Math.random() < 0.55) {
      for (const side of [-1, 1]) {
        particles.push({
          x: car.x + nfx * 12 + nrx * side * 9,
          y: car.y + nfy * 12 + nry * side * 9,
          vx: -car.vx * 0.08 + (Math.random() - 0.5) * 28,
          vy: -car.vy * 0.08 + (Math.random() - 0.5) * 28,
          r: 4 + Math.random() * 5,
          life: 0.38 + Math.random() * 0.22,
          maxLife: 0.6,
          color: "rgba(235, 240, 246, 0.85)",
        });
      }
    }
    // Exhaust shift-pop flame under full throttle at high speed
    if (throttleIn > 0.85 && car.speed > 560 && Math.random() < 0.14) {
      spawnSparks(car.x - nfx * 24, car.y - nfy * 24, 1, "#ff9100");
    }

    // Lap & sector progression
    if (phase === "racing" || phase === "finished") {
      updateProgression(car, prevIdx, car.trackIdx);
    }
  }

  function updateProgression(car, prevIdx, curIdx) {
    const n = track.points.length;
    const s1 = track.sectorIndices[1];
    const s2 = track.sectorIndices[2];

    if (prevIdx < s1 && curIdx >= s1) {
      car.passedS1 = true;
      if (car.isPlayer && car.lap >= 1) markSector(0, raceTime - car.sectorStartTime);
      car.sectorStartTime = raceTime;
    }
    if (prevIdx < s2 && curIdx >= s2) {
      car.passedS2 = true;
      if (car.isPlayer && car.lap >= 1) markSector(1, raceTime - car.sectorStartTime);
      car.sectorStartTime = raceTime;
    }

    // Crossed start/finish line going forward
    if (prevIdx > n * 0.75 && curIdx < n * 0.25 && (car.passedS2 || car.lap === 0)) {
      if (car.lap === 0) {
        // Begin first flying lap (Time Trial)
        car.lap = 1;
        car.lapStartTime = raceTime;
        car.sectorStartTime = raceTime;
        car.passedS1 = false;
        car.passedS2 = false;
      } else {
        const lapT = raceTime - car.lapStartTime;
        if (car.isPlayer) markSector(2, raceTime - car.sectorStartTime);
        const isPB = !car.bestLap || lapT < car.bestLap;
        if (isPB) car.bestLap = lapT;

        const isGlobalBest = !globalBestLap || lapT < globalBestLap;
        if (isGlobalBest) {
          globalBestLap = lapT;
          if (car.isPlayer) saveRecord(track.id, lapT);
        }

        if (car.isPlayer && !car.finished) {
          window.F1Audio.playLapChime(isPB);
          if (isGlobalBest) showBanner(`NEW TRACK RECORD ${formatTime(lapT)}`, "purple", 2.6);
          else if (isPB) showBanner(`PERSONAL BEST ${formatTime(lapT)}`, "green", 2.2);
        }

        car.lap += 1;
        car.lapStartTime = raceTime;
        car.sectorStartTime = raceTime;
        car.passedS1 = false;
        car.passedS2 = false;
        car.pitDoneThisLap = false;

        if (settings.mode === "race" && car.lap > settings.laps && !car.finished) {
          car.finished = true;
          car.finishTime = raceTime;
          if (car.isPlayer) {
            finishRace();
          }
        } else if (car.isPlayer && settings.mode === "race" && car.lap === settings.laps) {
          showBanner("FINAL LAP!", "red", 2.5);
        } else if (car.isPlayer && settings.mode === "race" && car.tireWear < 34) {
          showBanner("LOW TIRES — BOX THIS LAP", "yellow", 2.5);
        }
      }
    }

    car.currentLapTime = car.lap >= 1 ? raceTime - car.lapStartTime : 0;
    const normU = car.lap === 0 ? (curIdx / n) - 1 : curIdx / n;
    car.totalProgress = Math.max(0, car.lap - 1) + normU;
  }

  function markSector(idx, secTime) {
    const pill = el.hudSectors[idx];
    if (!pill) return;
    pill.className = "sector-pill " + (secTime < 28 ? "green" : "yellow");
  }

  function resolveCarCollisions() {
    const minDist = 30;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.pitServicing) continue;
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.pitServicing) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (minDist - d) * 0.52;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const relN = rvx * nx + rvy * ny;
          if (relN < 0) {
            const imp = -relN * 0.62;
            a.vx -= nx * imp;
            a.vy -= ny * imp;
            b.vx += nx * imp;
            b.vy += ny * imp;
            if (Math.abs(relN) > 75) {
              spawnSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 4, "#ffd54f");
              if (a.isPlayer || b.isPlayer) {
                const str = clamp(Math.abs(relN) / 300, 0.2, 0.9);
                cam.shake = Math.max(cam.shake, str * 5);
                window.F1Audio.playImpact(str);
              }
              // Heavy race collision can trigger a realistic Safety Car!
              if (Math.abs(relN) > 215 && scCooldown <= 0 && !safetyCar && phase === "racing" && settings.mode === "race") {
                deploySafetyCar(false);
              }
            }
          }
        }
      }
    }
  }

  function spawnSparks(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 1.8 + Math.random() * 2.2,
        life: 0.16 + Math.random() * 0.16,
        maxLife: 0.32,
        color,
      });
    }
  }

  function finishRace() {
    phase = "finished";
    computeStandings();
    if (activeSessionIsCareer) {
      recordCareerResult();
    }
    const unlockedName = unlockNextCircuitAfterRace(track.id);
    const pos = standingsCache.findIndex((c) => c === player) + 1;
    const earnedPts = activeSessionIsCareer ? (F1_POINTS[pos - 1] || 0) : null;
    window.F1Audio.playFinishFanfare(pos === 1);
    el.resEyebrow.textContent = unlockedName
      ? `UNLOCKED: ${unlockedName.toUpperCase()}!`
      : (pos === 1 ? "RACE WINNER!" : pos <= 3 ? "PODIUM FINISH!" : "CHECKERED FLAG");
    el.resTitle.textContent = earnedPts !== null ? `P${pos} FINISH (+${earnedPts} PTS)` : `P${pos} FINISH`;
    el.resSubtitle.textContent = `${track.name} • ${player.team.name} • ${settings.laps} Laps${unlockedName ? ` • Next circuit unlocked: ${unlockedName}!` : ""}`;
    if (unlockedName) {
      showBanner(`NEW CIRCUIT UNLOCKED: ${unlockedName.toUpperCase()}!`, "purple", 4.0);
    }
    document.getElementById("res-restart-btn").textContent = activeSessionIsCareer
      ? (careerState && careerState.roundIdx < CAREER_CALENDAR.length ? "NEXT ROUND" : "SEASON STANDINGS")
      : "RACE AGAIN";
    document.getElementById("res-menu-btn").textContent = activeSessionIsCareer ? "CAREER HUB" : "MAIN MENU";
    el.resTotalTime.textContent = formatTime(player.finishTime || raceTime);
    el.resBestLap.textContent = formatTime(player.bestLap);
    el.resPosition.textContent = `P${pos} / ${cars.length}`;

    el.resTable.innerHTML = "";
    standingsCache.forEach((c, idx) => {
      const row = document.createElement("div");
      row.className = "res-row" + (c.isPlayer ? " player" : "");
      const gap = idx === 0
        ? "LEADER"
        : c.finished
          ? `+${((c.finishTime - standingsCache[0].finishTime)).toFixed(2)}s`
          : `LAP ${Math.min(c.lap, settings.laps)}`;
      row.innerHTML = `
        <span>P${idx + 1}</span>
        <span style="width:4px;height:14px;border-radius:2px;background:${c.team.uiAccent || c.team.primary}"></span>
        <strong>${c.driver.code}</strong>
        <span style="display:flex;align-items:center;gap:6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${renderHelmetSvg(c.driver, 20, 18)} ${c.driver.short || c.driver.name}</span>
        <span style="color:#b886ff">${formatTime(c.bestLap)}</span>
        <span style="text-align:right;color:var(--text-dim)">${gap}</span>
      `;
      el.resTable.appendChild(row);
    });

    el.resultsOverlay.classList.remove("hidden");
  }

  function computeStandings() {
    standingsCache = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  /* -------------------- RENDERING -------------------- */
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (r3d && r3d.enabled) r3d.resize();
  }

  function drawCar(c) {
    const t = c.team;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);

    // Contact shadow offset for crisp sunlight depth
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.beginPath();
    ctx.roundRect(-22 + 3, -10 + 4, 46, 20, 6);
    ctx.fill();

    // Rear slick tires
    ctx.fillStyle = "#16181c";
    ctx.beginPath();
    ctx.roundRect(-19, -12.5, 11, 5.5, 1.5);
    ctx.roundRect(-19, 7, 11, 5.5, 1.5);
    ctx.fill();

    // Tire compound sidewall rings on rear
    const tireCol = TIRE_SPECS[c.tireCompound].color;
    ctx.fillStyle = tireCol;
    ctx.fillRect(-16, -12.5, 5, 1.4);
    ctx.fillRect(-16, 11.1, 5, 1.4);

    // Front slick tires (steerable!)
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(12, side * 9.8);
      ctx.rotate(c.steerAngle);
      ctx.fillStyle = "#16181c";
      ctx.beginPath();
      ctx.roundRect(-5, -2.6, 10, 5.2, 1.5);
      ctx.fill();
      // Glowing brake disc under heavy braking
      if (c.brake > 0.35 && c.speed > 140) {
        ctx.fillStyle = "rgba(255, 80, 0, 0.85)";
        ctx.fillRect(-2, -1.5, 4, 3);
      }
      ctx.restore();
    }

    // Suspension wishbones
    ctx.strokeStyle = "#1f242c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(11, -8); ctx.lineTo(13, 8);
    ctx.moveTo(-14, -8); ctx.lineTo(-14, 8);
    ctx.stroke();

    // Main sculpted body (sidepods + tapered nose)
    ctx.fillStyle = t.primary;
    ctx.beginPath();
    ctx.moveTo(23, 0);
    ctx.lineTo(18, -3.5);
    ctx.lineTo(7, -4.5);
    ctx.lineTo(3, -8.2);
    ctx.lineTo(-13, -7.8);
    ctx.lineTo(-18, -4.8);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-18, 4.8);
    ctx.lineTo(-13, 7.8);
    ctx.lineTo(3, 8.2);
    ctx.lineTo(7, 4.5);
    ctx.lineTo(18, 3.5);
    ctx.closePath();
    ctx.fill();

    // Livery stripe pattern
    if (t.stripe === "double") {
      ctx.fillStyle = t.secondary;
      ctx.fillRect(-13, -7.4, 15, 2.6);
      ctx.fillRect(-13, 4.8, 15, 2.6);
      ctx.fillStyle = t.accent;
      ctx.fillRect(6, -2.5, 11, 5);
    } else if (t.stripe === "teal") {
      ctx.fillStyle = t.secondary;
      ctx.fillRect(-14, -7.8, 16, 4);
      ctx.fillRect(-14, 3.8, 16, 4);
      ctx.fillStyle = t.accent;
      ctx.fillRect(-11, -3.8, 22, 1.4);
      ctx.fillRect(-11, 2.4, 22, 1.4);
    } else if (t.stripe === "center") {
      ctx.fillStyle = t.accent;
      ctx.fillRect(-16, -2.0, 30, 4.0);
      ctx.fillStyle = t.secondary;
      ctx.fillRect(-13, -7.8, 10, 2.5);
      ctx.fillRect(-13, 5.3, 10, 2.5);
    } else {
      ctx.fillStyle = t.secondary;
      ctx.fillRect(-14, -7.8, 16, 3.3);
      ctx.fillRect(-14, 4.5, 16, 3.3);
      ctx.fillStyle = t.accent;
      ctx.fillRect(-10, -7.8, 12, 1.8);
      ctx.fillRect(-10, 6.0, 12, 1.8);
    }

    // Front wing with endplates
    ctx.fillStyle = t.wing;
    ctx.beginPath();
    ctx.roundRect(18.5, -11.5, 6.5, 23, 1.5);
    ctx.fill();
    ctx.fillStyle = t.accent;
    ctx.fillRect(23.5, -11.5, 1.5, 4);
    ctx.fillRect(23.5, 7.5, 1.5, 4);

    // Rear wing with animated DRS flap!
    ctx.fillStyle = t.wing;
    ctx.fillRect(-23.5, -9.8, 5.5, 19.6);
    if (c.drsActive) {
      // Flap visibly opens showing bright green DRS slot gap
      ctx.fillStyle = "#00e676";
      ctx.fillRect(-22.2, -8.5, 2.2, 17);
      ctx.fillStyle = t.accent;
      ctx.fillRect(-24.8, -9.5, 2.2, 19);
    } else {
      ctx.fillStyle = t.accent;
      ctx.fillRect(-23.5, -9.8, 1.8, 19.6);
    }

    // Cockpit opening, halo & driver helmet
    ctx.fillStyle = "#0e1014";
    ctx.beginPath();
    ctx.ellipse(-2, 0, 6.5, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Driver helmet
    ctx.fillStyle = c.driver.helmet || "#fff";
    ctx.beginPath();
    ctx.arc(-2.5, 0, 2.9, 0, Math.PI * 2);
    ctx.fill();
    // Visor
    ctx.fillStyle = "#0a0c10";
    ctx.fillRect(-1.2, -1.9, 1.7, 3.8);

    // Halo arch
    ctx.strokeStyle = t.halo || "#111";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4.5, 0);
    ctx.quadraticCurveTo(-0.5, -3.6, -5.2, -2.5);
    ctx.moveTo(4.5, 0);
    ctx.quadraticCurveTo(-0.5, 3.6, -5.2, 2.5);
    ctx.stroke();

    // Brake/rain rear light (flashes red under heavy braking or ERS harvest)
    if (c.brake > 0.3) {
      ctx.fillStyle = "#ff1717";
      ctx.beginPath();
      ctx.arc(-24.2, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Compact 3-letter broadcast driver tag above cars (subtle & helpful!)
    if (phase !== "menu") {
      ctx.save();
      ctx.font = "800 9.5px monospace";
      ctx.textAlign = "center";
      const ty = c.y - 22;
      ctx.fillStyle = c.isPlayer ? "rgba(225,6,0,0.88)" : "rgba(10,14,20,0.72)";
      ctx.beginPath();
      ctx.roundRect(c.x - 16, ty - 7, 32, 12, 3);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(c.driver.code, c.x, ty + 2);
      ctx.restore();
    }
  }

  function render(dt = 0.016) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (r3d && r3d.enabled) {
      r3d.renderFrame({
        track,
        cars,
        player,
        pitCrew,
        safetyCar,
        particles,
        phase,
        tutorialActive,
        maxLeader,
        gantryLights: gantryState,
        dt,
      });
      ctx.clearRect(0, 0, w, h);
      // Subtle speed/ERS edge vignette on transparent overlay canvas
      if (player && phase === "racing" && (player.ersActive || player.speed > 860)) {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, player.ersActive ? "rgba(0, 212, 255, 0.24)" : "rgba(255, 255, 255, 0.10)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
      if (phase !== "menu") {
        renderMinimap();
      }
      return;
    }

    ctx.fillStyle = track && track.theme ? track.theme.ground : "#1d3d22";
    ctx.fillRect(0, 0, w, h);

    // Camera shake offset
    const sx = (Math.random() - 0.5) * cam.shake * 2;
    const sy = (Math.random() - 0.5) * cam.shake * 2;

    ctx.save();
    ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Draw cached track layer
    if (trackCanvas && trackCacheInfo) {
      const worldW = trackCanvas.width / trackCacheInfo.scale;
      const worldH = trackCanvas.height / trackCacheInfo.scale;
      ctx.drawImage(trackCanvas, trackCacheInfo.minX, trackCacheInfo.minY, worldW, worldH);
    }

    // Skid marks
    for (let i = 0; i < skidMarks.length; i++) {
      const sk = skidMarks[i];
      ctx.strokeStyle = `rgba(10,10,12,${sk.alpha})`;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(sk.x1 + sk.nx, sk.y1 + sk.ny);
      ctx.lineTo(sk.x2 + sk.nx, sk.y2 + sk.ny);
      ctx.moveTo(sk.x1 - sk.nx, sk.y1 - sk.ny);
      ctx.lineTo(sk.x2 - sk.nx, sk.y2 - sk.ny);
      ctx.stroke();
    }

    // Tutorial golden chevron guide trail & Max Verstappen beacon
    drawTutorialGuide();

    // Cars (draw player last so it sits cleanly on top visually)
    for (let i = 0; i < cars.length; i++) {
      if (!cars[i].isPlayer) drawCar(cars[i]);
    }
    if (player) drawCar(player);

    // Animated F1 Safety Car (amber/green flashing light bar!)
    drawSafetyCar();

    // Animated pit crew & team garage right beside the pit box!
    drawPitCrew();

    // Particles (sparks, dust, turf spray)
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Subtle speed-lines vignette during ERS or ultra-high speed
    if (player && phase === "racing" && (player.ersActive || player.speed > 860)) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, player.ersActive ? "rgba(0, 212, 255, 0.22)" : "rgba(255, 255, 255, 0.08)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    if (phase !== "menu") {
      renderMinimap();
    }
  }

  function renderMinimap() {
    const mw = minimapCanvas.width;
    const mh = minimapCanvas.height;
    mctx.clearRect(0, 0, mw, mh);

    const b = track.bounds;
    const pad = 14;
    const scale = Math.min((mw - pad * 2) / (b.maxX - b.minX), (mh - pad * 2) / (b.maxY - b.minY));
    const ox = (mw - (b.maxX - b.minX) * scale) * 0.5 - b.minX * scale;
    const oy = (mh - (b.maxY - b.minY) * scale) * 0.5 - b.minY * scale;
    const pts = track.points;

    const traceMain = () => {
      mctx.beginPath();
      mctx.moveTo(pts[0].x * scale + ox, pts[0].y * scale + oy);
      for (let i = 2; i < pts.length; i += 2) {
        mctx.lineTo(pts[i].x * scale + ox, pts[i].y * scale + oy);
      }
      mctx.closePath();
    };

    // Pit lane spur
    if (track.pitPoints && track.pitPoints.length > 2) {
      mctx.beginPath();
      const pp = track.pitPoints;
      mctx.moveTo(pp[0].x * scale + ox, pp[0].y * scale + oy);
      for (let i = 1; i < pp.length; i++) {
        mctx.lineTo(pp[i].x * scale + ox, pp[i].y * scale + oy);
      }
      mctx.lineWidth = 2.2;
      mctx.lineCap = "round";
      mctx.strokeStyle = "rgba(255,214,0,0.45)";
      mctx.stroke();
    }

    // Track dark outer casing + inner tarmac surface
    traceMain();
    mctx.lineJoin = "round";
    mctx.lineWidth = 8.5;
    mctx.strokeStyle = "rgba(0,0,0,0.65)";
    mctx.stroke();

    traceMain();
    mctx.lineWidth = 5.2;
    mctx.strokeStyle = "rgba(226,232,240,0.38)";
    mctx.stroke();

    // Highlight DRS zones in crisp neon green
    mctx.lineWidth = 3.2;
    mctx.strokeStyle = "#00e676";
    mctx.beginPath();
    let inSeg = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.inDrs) {
        const x = p.x * scale + ox;
        const y = p.y * scale + oy;
        if (!inSeg) { mctx.moveTo(x, y); inSeg = true; }
        else { mctx.lineTo(x, y); }
      } else {
        inSeg = false;
      }
    }
    mctx.stroke();

    // Start/finish checkered tick aligned to track normal
    const s0 = pts[0];
    const sx = s0.x * scale + ox;
    const sy = s0.y * scale + oy;
    mctx.save();
    mctx.translate(sx, sy);
    mctx.rotate(Math.atan2(s0.ty, s0.tx));
    mctx.fillStyle = "#fff";
    mctx.fillRect(-1.5, -5.5, 3, 11);
    mctx.fillStyle = "#111";
    mctx.fillRect(-1.5, -2.5, 3, 2.5);
    mctx.fillRect(-1.5, 2.5, 3, 2.5);
    mctx.restore();

    // Rivals
    for (const c of cars) {
      if (c.isPlayer) continue;
      mctx.fillStyle = c.team.uiAccent || c.team.primary;
      mctx.beginPath();
      mctx.arc(c.x * scale + ox, c.y * scale + oy, 3, 0, Math.PI * 2);
      mctx.fill();
    }
    // Safety Car dot on minimap
    if (safetyCar) {
      mctx.fillStyle = "#ffd600";
      mctx.beginPath();
      mctx.arc(safetyCar.x * scale + ox, safetyCar.y * scale + oy, 4.2, 0, Math.PI * 2);
      mctx.fill();
    }
    // Player directional chevron arrow
    if (player) {
      const px = player.x * scale + ox;
      const py = player.y * scale + oy;
      mctx.save();
      mctx.translate(px, py);
      mctx.rotate(player.angle);
      mctx.fillStyle = "#ff1e16";
      mctx.strokeStyle = "#fff";
      mctx.lineWidth = 1.6;
      mctx.beginPath();
      mctx.moveTo(7.5, 0);
      mctx.lineTo(-5, -4.8);
      mctx.lineTo(-2.5, 0);
      mctx.lineTo(-5, 4.8);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();
      mctx.restore();
    }
  }

  /* -------------------- HUD UPDATE -------------------- */
  function updateHud(dt) {
    if (!player || phase === "menu") return;
    computeStandings();
    const pos = standingsCache.indexOf(player) + 1;

    if (pos < lastPlayerPos && phase === "racing" && raceTime > 2) {
      showBanner(`OVERTAKE! NOW P${pos}`, "green", 1.5);
    }
    lastPlayerPos = pos;

    el.hudPos.textContent = pos;
    el.hudLap.textContent = settings.mode === "tt"
      ? (player.lap === 0 ? "OUT LAP" : `LAP ${player.lap}`)
      : `${Math.min(Math.max(1, player.lap), settings.laps)} / ${settings.laps}`;

    el.hudLapTime.textContent = formatTime(player.currentLapTime);
    el.hudBestTime.textContent = formatTime(player.bestLap || globalBestLap);
    el.wrongWayBanner.classList.toggle("hidden", !player.wrongWay);

    // Speed, gear & RPM lights
    const kmh = Math.round(player.speed * PX_TO_KMH);
    el.hudSpeed.textContent = kmh;
    el.hudGear.textContent = player.gear === 0 ? "N" : player.gear;

    const lit = Math.round(player.rpmNorm * 15);
    for (let i = 0; i < 15; i++) {
      const cls = i < 5 ? "g" : i < 10 ? "r" : "b";
      rpmLeds[i].className = "rpm-led" + (i < lit ? ` on ${cls}` : "");
    }

    // Tire wear & compound
    const tSpec = TIRE_SPECS[player.tireCompound];
    el.hudTireRing.className = `tire-ring ${player.tireCompound}`;
    el.hudTireRing.textContent = tSpec.label;
    el.hudTireWear.textContent = `${Math.round(player.tireWear)}%`;

    // ERS & DRS
    const ersPct = Math.round(player.ers);
    el.hudErsPct.textContent = `${ersPct}%`;
    el.hudErsFill.style.width = `${ersPct}%`;
    el.hudDrsBadge.className = "drs-badge" + (player.drsActive ? " active" : player.drsAvailable ? " available" : "");

    // Live delta vs best
    if (player.bestLap && player.lap >= 1) {
      el.deltaPill.classList.remove("hidden");
      const est = (player.trackIdx / track.points.length) * player.bestLap;
      const delta = player.currentLapTime - est;
      el.deltaPill.textContent = `${delta >= 0 ? "+" : ""}${delta.toFixed(2)}s`;
      el.deltaPill.className = `delta-pill ${delta <= 0 ? "ahead" : "behind"}`;
    } else {
      el.deltaPill.classList.add("hidden");
    }

    // Mini standings tower (shows top 5 + player if outside top 5)
    if (settings.mode === "tt") {
      el.hudStandings.classList.add("hidden");
    } else {
      el.hudStandings.classList.remove("hidden");
      const leaderProg = standingsCache[0].totalProgress;
      const showRows = [];
      for (let i = 0; i < Math.min(7, standingsCache.length); i++) showRows.push(i);
      const pIdx = standingsCache.indexOf(player);
      if (pIdx >= 7) showRows.push(pIdx);

      el.hudStandings.innerHTML = showRows.map((idx) => {
        const c = standingsCache[idx];
        const gapSec = idx === 0 ? "LDR" : `+${Math.max(0.1, (leaderProg - c.totalProgress) * 68).toFixed(1)}`;
        return `
          <div class="st-row${c.isPlayer ? " player" : ""}">
            <span class="st-pos">${idx + 1}</span>
            <span class="st-bar" style="background:${c.team.uiAccent || c.team.primary}"></span>
            <span class="st-code">${c.driver.code}</span>
            <span class="st-tire" style="border-color:${TIRE_SPECS[c.tireCompound].color}"></span>
            <span class="st-gap">${gapSec}</span>
          </div>
        `;
      }).join("");
    }
  }

  /* -------------------- MAIN LOOP -------------------- */
  function tick(ts) {
    if (!lastTick) lastTick = ts;
    const rawDt = (ts - lastTick) / 1000;
    lastTick = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) el.eventBanner.classList.add("hidden");
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0 && el.homeToast) el.homeToast.classList.add("hidden");
    }

    if (phase === "countdown") {
      countdownTimer += dt;
      const nextLights = Math.min(5, Math.floor(countdownTimer / 0.65) + 1);
      if (countdownTimer < 3.25) {
        if (nextLights > countdownLights) {
          countdownLights = nextLights;
          updateGantryLights(countdownLights, false);
          window.F1Audio.playStartBeep();
        }
      } else if (countdownTimer < 3.65) {
        if (lastCountdownBeep !== 99) {
          lastCountdownBeep = 99;
          updateGantryLights(0, true);
          window.F1Audio.playLightsOut();
          showBanner("LIGHTS OUT AND AWAY WE GO!", "green", 1.8);
          phase = "racing";
          setTimeout(() => el.startGantry.classList.add("hidden"), 900);
        }
      }
      // Rev engine during countdown!
      const rev = (keys.ArrowUp || keys.KeyW || touch.gas) ? 0.72 : 0.16;
      window.F1Audio.update(dt, {
        active: true, rpmNorm: rev, gear: 1, throttle: rev,
        slip: 0, surface: "asphalt", speedNorm: 0, ersActive: false, drsActive: false,
      });
    } else if (phase === "racing" || phase === "finished" || phase === "menu") {
      if (phase === "racing") raceTime += dt;

      for (let i = 0; i < cars.length; i++) {
        stepCar(cars[i], dt, true);
      }
      resolveCarCollisions();
      updatePitCrew(dt);
      updateSafetyCar(dt);
      updateTutorial(dt);

      // Particles update
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      // Audio update for player
      if (player && (phase === "racing" || phase === "finished")) {
        window.F1Audio.update(dt, {
          active: phase === "racing",
          rpmNorm: player.rpmNorm,
          gear: player.gear,
          throttle: player.throttle,
          slip: player.slip,
          surface: player.surface,
          speedNorm: clamp(player.speed / 920, 0, 1.1),
          ersActive: player.ersActive,
          drsActive: player.drsActive,
        });
      }
    }

    // Smooth camera follow with speed lookahead & dynamic zoom
    if (player) {
      const lookAhead = phase === "menu" ? 90 : clamp(player.speed * 0.22, 40, 190);
      const tx = player.x + Math.cos(player.angle) * lookAhead;
      const ty = player.y + Math.sin(player.angle) * lookAhead;
      cam.x = lerp(cam.x, tx, clamp(dt * 7.5, 0, 1));
      cam.y = lerp(cam.y, ty, clamp(dt * 7.5, 0, 1));
      const targetZoom = phase === "menu"
        ? 0.72
        : clamp(1.04 - (player.speed / 1000) * 0.30, 0.72, 1.05);
      cam.zoom = lerp(cam.zoom, targetZoom, clamp(dt * 3.0, 0, 1));
      cam.shake = Math.max(0, cam.shake - dt * 16);
    }

    render(dt);

    uiAccum += dt;
    if (uiAccum >= 0.05) {
      uiAccum = 0;
      updateHud(dt);
    }

    requestAnimationFrame(tick);
  }

  /* -------------------- INPUT BINDINGS -------------------- */
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys[e.code] = true;

    if (e.code === "KeyE" && phase === "racing") {
      drsRequested = true;
    } else if (e.code === "KeyC" && phase === "racing") {
      deploySafetyCar(true);
    } else if (e.code === "KeyV") {
      cycleCameraMode();
    } else if (e.code === "KeyP" || e.code === "Escape") {
      if (phase === "racing" || phase === "paused" || phase === "countdown") togglePause();
    } else if (e.code === "KeyM") {
      toggleMute();
    } else if (e.code === "KeyR" && phase === "racing" && player) {
      // Quick safe reset to center of track
      const p = track.points[player.trackIdx];
      player.x = p.x;
      player.y = p.y;
      player.angle = Math.atan2(p.ty, p.tx);
      player.vx = 0;
      player.vy = 0;
      player.speed = 0;
      showBanner("CAR RESET TO TRACK", "yellow", 1.2);
    } else if (e.code === "Digit1") setPitTire("soft");
    else if (e.code === "Digit2") setPitTire("medium");
    else if (e.code === "Digit3") setPitTire("hard");
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  // Touch controls
  function bindTouch(id, prop) {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); window.F1Audio.init(); touch[prop] = true; });
    btn.addEventListener("pointerup", () => { touch[prop] = false; });
    btn.addEventListener("pointerleave", () => { touch[prop] = false; });
    btn.addEventListener("pointercancel", () => { touch[prop] = false; });
  }
  bindTouch("t-left", "left");
  bindTouch("t-right", "right");
  bindTouch("t-gas", "gas");
  bindTouch("t-brake", "brake");
  bindTouch("t-ers", "ers");
  document.getElementById("t-drs")?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (phase === "racing") drsRequested = true;
  });

  window.addEventListener("resize", resizeCanvas);

  /* -------------------- BOOT -------------------- */
  resizeCanvas();
  loadUnlocks();
  loadCareer();
  loadTrack(settings.trackId);
  buildMenus();
  openHome();
  requestAnimationFrame(tick);
})();
