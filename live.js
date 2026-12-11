/* ============================================================
   Langit Karawang — Live Ambience & Interactive Scene
   Cuaca & Jam Waktu Nyata Karawang + Kanvas Interaktif + Web Audio
   ============================================================ */

(() => {
  "use strict";

  const PW = "2404";
  const LOCATIONS = {
    karawang: {
      id: "karawang",
      lat: -6.2192,
      lon: 107.2919,
      city: "Kalangsari, Rengasdengklok, Karawang",
      shortCity: "Kalangsari",
    },
    jebres: {
      id: "jebres",
      lat: -7.5594,
      lon: 110.8565,
      city: "Jebres, Surakarta",
      shortCity: "Jebres",
    },
  };
  const DEFAULT_UTC_OFFSET = 7 * 3600; // WIB (UTC+7)
  const WEATHER_REFRESH_MS = 10 * 60 * 1000;
  const CAT_SFX_PATHS = ["cat-1.mp3", "cat-2.mp3", "cat-3.mp3"];

  const TRACK_CATALOG_URL = "tracks.json";
  const FALLBACK_TRACK_CATALOG = {
    version: 1,
    defaultLoopGapMs: 4000,
    prefetchLeadSec: 25,
    tracks: [
      {
        id: "birthday-moon-halo",
        title: "Moon Halo",
        src: "moon_halo.flac",
        moods: ["birthdayHe"],
        baseVolume: 0.48,
      },
      {
        id: "rainy-cry",
        title: "Cry — Cigarettes After Sex",
        src: "cry-cigarettes-after-sex-128-ytshorts.savetube.me.mp3",
        moods: ["rainyNight"],
        baseVolume: 0.46,
      },
      {
        id: "night-anything-you-want",
        title: "Anything You Want — Reality Club",
        src: "reality-club-anything-you-want-official-lyric-video-128-ytshorts.savetube.me.mp3",
        moods: ["night"],
        baseVolume: 0.48,
      },
      {
        id: "day-morning-melody",
        title: "Morning Melody",
        src: "hbd.mp3",
        moods: ["day"],
        baseVolume: 0.44,
        loopGapMs: 9000,
      },
    ],
  };

  const POMO_DURATIONS = {
    focus: 25 * 60,
    short: 5 * 60,
    long: 15 * 60,
  };
  const POMO_LABELS = {
    focus: "Fokus",
    short: "Istirahat",
    long: "Istirahat Panjang",
  };

  const PENTATONIC_MIDI = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86]; // F mayor pentatonik
  const KEY_CHIME_MAP = {
    a: 0,
    s: 1,
    d: 2,
    f: 3,
    g: 4,
    h: 5,
    j: 6,
    k: 7,
    "1": 0,
    "2": 1,
    "3": 2,
    "4": 3,
    "5": 4,
    "6": 5,
    "7": 6,
    "8": 7,
  };
  const WEATHER_PRESETS = ["live", "clear", "drizzle", "rain", "storm"];

  // Keyframe 24 jam: [hour, topHex, midHex, horizonHex, glowHex, glowAlpha, starAlpha, sunAlpha, moonAlpha, daylight]
  const SKY_STOPS = [
    [0.0, "#050914", "#0c1526", "#18263d", "#8ba8d9", 0.14, 0.96, 0.0, 0.96, 0.0],
    [4.0, "#080f1e", "#142038", "#263552", "#9db4d8", 0.16, 0.86, 0.0, 0.88, 0.04],
    [5.25, "#16243f", "#364769", "#7f6a79", "#e2ab8e", 0.28, 0.28, 0.16, 0.34, 0.26],
    [6.25, "#264366", "#58779a", "#d69c77", "#ffd2a1", 0.42, 0.0, 0.74, 0.0, 0.64],
    [7.75, "#31679c", "#669ac6", "#c4dced", "#fff0cf", 0.36, 0.0, 0.96, 0.0, 0.92],
    [11.0, "#245f98", "#518cc2", "#b2d3e9", "#fff4d9", 0.34, 0.0, 1.0, 0.0, 1.0],
    [14.5, "#29659d", "#5d95c5", "#c3dced", "#fff0cf", 0.35, 0.0, 0.98, 0.0, 1.0],
    [16.75, "#2b527e", "#6882a3", "#d6bf9f", "#ffe0b2", 0.38, 0.0, 0.84, 0.0, 0.78],
    [17.75, "#1d2e4d", "#4e5b7a", "#cf8e6a", "#f4a97d", 0.44, 0.08, 0.38, 0.16, 0.42],
    [18.6, "#0d1629", "#21314d", "#56536a", "#9aa9cc", 0.22, 0.56, 0.0, 0.72, 0.1],
    [19.8, "#060b16", "#101a2e", "#1d2b44", "#8ba8d9", 0.16, 0.9, 0.0, 0.94, 0.0],
    [24.0, "#050914", "#0c1526", "#18263d", "#8ba8d9", 0.14, 0.96, 0.0, 0.96, 0.0],
  ];

  const OVERCAST_NIGHT = ["#06090f", "#111722", "#1c2533"];
  const OVERCAST_TWILIGHT = ["#1f2633", "#3a4352", "#596270"];
  const OVERCAST_DAY = ["#4b5a69", "#71818f", "#9aa8b4"];
  const STORM_DARK_DAY = "#24303b";
  const STORM_DARK_NIGHT = "#04060b";

  // Referensi DOM
  const canvas = document.getElementById("sceneCanvas");
  const ctx = canvas.getContext("2d");
  const metaThemeColor = document.getElementById("meta-theme-color");
  const modeLabel = document.getElementById("modeLabel");
  const locQuickToggle = document.getElementById("locQuickToggle");
  const weatherLocEl = document.getElementById("weatherLoc");
  const weatherTempEl = document.getElementById("weatherTemp");
  const liveClockEl = document.getElementById("liveClock");
  const tzBadgeEl = document.getElementById("tzBadge");
  const weatherLineEl = document.getElementById("weatherLine");
  const nowPlayingLine = document.getElementById("nowPlayingLine");
  const nowPlayingText = document.getElementById("nowPlayingText");
  const interactHintEl = document.getElementById("interactHint");
  const liveAnnouncer = document.getElementById("liveAnnouncer");

  const pinGate = document.getElementById("pinGate");
  const pinCard = document.getElementById("pinCard");
  const pinContainer = document.getElementById("pinContainer");
  const pinBoxes = Array.from(document.querySelectorAll(".pin-box"));
  const pinError = document.getElementById("pinError");
  const pinLocEl = document.getElementById("pinLoc");
  const pinClockEl = document.getElementById("pinClock");
  const pinTzEl = document.getElementById("pinTz");
  const lockedSections = [
    document.querySelector(".top-bar"),
    document.querySelector(".hero-readout"),
    document.querySelector(".control-dock"),
  ];

  const soundControl = document.getElementById("soundControl");
  const soundMenuBtn = document.getElementById("soundMenuBtn");
  const soundMenuIcon = document.getElementById("soundMenuIcon");
  const soundBtnLabel = document.getElementById("soundBtnLabel");
  const soundDropdown = document.getElementById("soundDropdown");
  const soundSwitchBtn = document.getElementById("soundSwitchBtn");
  const soundSwitchState = document.getElementById("soundSwitchState");
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeValue = document.getElementById("volumeValue");
  const soundDuckNote = document.getElementById("soundDuckNote");
  const zenToggleBtn = document.getElementById("zenToggleBtn");
  const lanternBtn = document.getElementById("lanternBtn");
  const starBtn = document.getElementById("starBtn");
  const catBtn = document.getElementById("catBtn");
  const pomoToggleBtn = document.getElementById("pomoToggleBtn");
  const pomoPanel = document.getElementById("pomoPanel");
  const pomoMiniPill = document.getElementById("pomoMiniPill");
  const pomoMiniPhaseEl = document.getElementById("pomoMiniPhase");
  const pomoMiniTimeEl = document.getElementById("pomoMiniTime");
  const pomoModeBtns = Array.from(document.querySelectorAll(".pomo-mode-btn"));
  const pomoCycleLabel = document.getElementById("pomoCycleLabel");
  const pomoClockEl = document.getElementById("pomoClock");
  const pomoProgressFill = document.getElementById("pomoProgressFill");
  const pomoStartBtn = document.getElementById("pomoStartBtn");
  const pomoResetBtn = document.getElementById("pomoResetBtn");
  const pomoSkipBtn = document.getElementById("pomoSkipBtn");
  const pomoDoneModal = document.getElementById("pomoDoneModal");
  const pomoDoneKicker = document.getElementById("pomoDoneKicker");
  const pomoDoneTitle = document.getElementById("pomoDoneTitle");
  const pomoDoneMessage = document.getElementById("pomoDoneMessage");
  const pomoDoneNext = document.getElementById("pomoDoneNext");
  const pomoConfirmBtn = document.getElementById("pomoConfirmBtn");
  const pomoConfirmStartBtn = document.getElementById("pomoConfirmStartBtn");

  const drawerToggleBtn = document.getElementById("drawerToggleBtn");
  const envDrawer = document.getElementById("envDrawer");
  const locBtns = Array.from(document.querySelectorAll(".loc-btn"));
  const liveResetBtn = document.getElementById("liveResetBtn");
  const timeSlider = document.getElementById("timeSlider");
  const simTimeLabel = document.getElementById("simTimeLabel");
  const windSlider = document.getElementById("windSlider");
  const windLabel = document.getElementById("windLabel");
  const presetBtns = Array.from(document.querySelectorAll(".preset-btn"));

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = motionQuery.matches;

  function createEmptyWeather() {
    return {
      utcOffsetSeconds: DEFAULT_UTC_OFFSET,
      tzLabel: "WIB",
      loaded: false,
      offline: false,
      current: {
        tempC: null,
        precipMm: 0,
        rainMm: 0,
        showersMm: 0,
        weatherCode: null,
        cloudPct: 24,
        windKmh: 8,
        probPct: null,
      },
      hourly: [],
    };
  }

  // State cuaca & waktu dual-lokasi (default: Karawang)
  const env = {
    activeLocationId: "karawang",
    weatherByLoc: {
      karawang: createEmptyWeather(),
      jebres: createEmptyWeather(),
    },
    isLiveTime: true,
    simQuarter: 48, // 0..95 (step 15 menit)
    weatherPreset: "live",
    windOverride: null, // null = live, 0..100 = override
  };

  // Snapshot scene tersinkron untuk renderer & audio
  let activeScene = null;
  let clockRenderKey = "";
  let hintHidden = false;
  let interactionCount = 0;
  let isZen = false;
  let locked = Boolean(pinGate);

  // Dimensi viewport dalam CSS px
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let waterY = Math.round(viewH * 0.76);

  // State pointer & interaksi kanvas
  const pointer = {
    x: viewW * 0.5,
    y: viewH * 0.4,
    active: false,
    down: false,
    lastX: viewW * 0.5,
    lastY: viewH * 0.4,
    vx: 0,
    vy: 0,
    windBoost: 0,
    lastWakeAt: 0,
    lastTrailAt: 0,
    lastSwipeStarAt: 0,
  };
  let lastTap = { time: 0, x: 0, y: 0 };

  // Geometri elemen interaktif di kanvas
  let sunGeom = { visible: false, x: 0, y: 0, r: 22 };
  let moonGeom = { visible: false, x: 0, y: 0, r: 20 };
  let catGeom = { x: 0, y: 0, pierX: 0, pierY: 0, scale: 1 };

  // Entitas visual
  let stars = [];
  let clouds = [];
  let fireflies = [];
  let raindrops = [];
  let ripples = [];
  let sparks = [];
  let lanterns = [];
  let shootingStars = [];
  let shorelineLights = [];
  let sunPulse = 0;
  let moonPulse = 0;
  let lightningAlpha = 0;
  let nextLightningAt = 0;

  const catState = {
    happyUntil: 0,
    tailPhase: 0,
    nextBlinkAt: 2.5,
    blinkUntil: 0,
    bubbleText: "",
    bubbleUntil: 0,
    petCount: 0,
  };

  // Loop animasi
  let rafId = null;
  let lastFrameNow = performance.now();
  let sceneClockSec = 0;

  // Audio state (default ON, aktif otomatis saat interaksi pertama)
  let soundEnabled = true;
  let userVolume = 0.8;
  let lastNonZeroVolume = 0.8;
  const POMO_DUCK_FACTOR = 0.25;
  let audioCtx = null;
  let programGain = null;
  let volumeGain = null;
  let dryGateGain = null;
  let dryGateOpen = false;
  let reverbSendGain = null;
  let reverbConvolver = null;
  let reverbWetGain = null;
  let sfxGain = null;
  let mutePauseTimer = null;
  let musicMasterGain = null;
  let noiseSource = null;
  let rainFilter = null;
  let rainGain = null;
  let windFilter = null;
  let windGain = null;
  let catArrayBuffers = [];
  let catAudioBuffers = [];
  let catBytesPromise = null;
  let catDecodePromise = null;
  let activeCatSource = null;
  let activeCatGain = null;

  function createMusicDeck(name) {
    const el = new Audio();
    el.crossOrigin = "anonymous";
    el.playsInline = true;
    el.preload = "metadata";
    el.loop = false;
    return {
      name,
      el,
      mediaSource: null,
      gainNode: null,
      trackId: null,
      fadingOutForLoop: false,
      loopStartedNext: false,
      prefetchedNext: false,
      playConfirmed: false,
      fadeInStarted: false,
      pauseTimer: null,
    };
  }

  let defaultLoopGapMs = FALLBACK_TRACK_CATALOG.defaultLoopGapMs;
  let prefetchLeadSec = FALLBACK_TRACK_CATALOG.prefetchLeadSec;
  let catalogLoaded = false;
  let trackCatalog = [];
  const trackById = new Map();
  let tracksByMood = { birthdayHe: [], rainyNight: [], night: [], day: [] };
  const moodQueues = { birthdayHe: [], rainyNight: [], night: [], day: [] };
  let queuedNext = { mood: null, track: null };
  let lastPlayedTrackId = null;

  const deckA = createMusicDeck("A");
  const deckB = createMusicDeck("B");
  let activeDeck = deckA;
  let musicMonitorId = null;
  let loopGapTimer = null;
  let pendingLoopMood = null;
  let pendingLoopTrackId = null;
  let currentScheduledTrack = null;
  const prefetchedTrackSrcs = new Set();
  let activePrefetchController = null;
  let activePrefetchSrc = null;

  // State Pomodoro Focus Timer
  const pomo = {
    phase: "focus",
    running: false,
    remainingSec: POMO_DURATIONS.focus,
    endTimeMs: 0,
    completedFocusCount: 0,
    hasStarted: false,
    awaitingConfirm: false,
  };

  /* ---------------- Utilitas ---------------- */

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    const toHex = (c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function lerpHex(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  }

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function announce(text) {
    if (liveAnnouncer) liveAnnouncer.textContent = text;
  }

  function recordInteraction() {
    interactionCount++;
    if (!hintHidden && interactionCount >= 2 && interactHintEl) {
      hintHidden = true;
      interactHintEl.classList.add("is-hidden");
    }
  }

  function formatOffsetTz(offsetSec) {
    if (offsetSec === 25200) return "WIB";
    if (offsetSec === 28800) return "WITA";
    if (offsetSec === 32400) return "WIT";
    const hours = offsetSec / 3600;
    const sign = hours >= 0 ? "+" : "";
    return `UTC${sign}${Number.isInteger(hours) ? hours : hours.toFixed(1)}`;
  }

  function getActiveLocation() {
    return LOCATIONS[env.activeLocationId] || LOCATIONS.karawang;
  }

  function getActiveLocWeather() {
    return env.weatherByLoc[env.activeLocationId] || env.weatherByLoc.karawang;
  }

  function getLocationClock(locWeather = getActiveLocWeather()) {
    const offset = locWeather ? locWeather.utcOffsetSeconds : DEFAULT_UTC_OFFSET;
    const shifted = new Date(Date.now() + offset * 1000);
    const month = shifted.getUTCMonth() + 1;
    const day = shifted.getUTCDate();
    const hours = shifted.getUTCHours();
    const minutes = shifted.getUTCMinutes();
    const seconds = shifted.getUTCSeconds();
    return {
      month,
      day,
      hours,
      minutes,
      seconds,
      fractionalHour: hours + minutes / 60 + seconds / 3600,
    };
  }

  function describeWeatherCode(code, probPct) {
    if (code === 0) return "Cerah";
    if (code === 1 || code === 2) return "Cerah Berawan";
    if (code === 3) return "Berawan";
    if (code === 45 || code === 48) return "Berkabut";
    if (code >= 51 && code <= 57) return "Gerimis";
    if (code === 61 || code === 80) return "Hujan Ringan";
    if (code === 63 || code === 81) return "Hujan Sedang";
    if (code === 65 || code === 66 || code === 67 || code === 82) return "Hujan Lebat";
    if (code >= 95) return "Badai Petir";
    if (typeof probPct === "number" && probPct >= 55) return "Berpotensi Hujan";
    return "Langit Tenang";
  }

  function computeRainIntensity({ precipMm, rainMm, showersMm, probPct, weatherCode }) {
    const activeMm = Math.max(precipMm || 0, rainMm || 0, showersMm || 0);
    let wmoFactor = 0;
    if (weatherCode >= 95) wmoFactor = 0.94;
    else if (weatherCode === 65 || weatherCode === 67 || weatherCode === 82) wmoFactor = 0.82;
    else if (weatherCode === 63 || weatherCode === 66 || weatherCode === 81) wmoFactor = 0.58;
    else if (weatherCode === 61 || weatherCode === 80) wmoFactor = 0.36;
    else if (weatherCode >= 51 && weatherCode <= 57) wmoFactor = 0.22;

    const gaugeFactor = activeMm > 0 ? clamp(0.2 + Math.sqrt(activeMm) * 0.36, 0, 1) : 0;
    const probFactor =
      typeof probPct === "number" && probPct >= 50
        ? clamp(((probPct - 45) / 55) * 0.24, 0, 0.24)
        : 0;

    return clamp(Math.max(wmoFactor, gaugeFactor, probFactor), 0, 1);
  }

  function sampleSkyByHour(hourFloat) {
    const h = ((hourFloat % 24) + 24) % 24;
    for (let i = 0; i < SKY_STOPS.length - 1; i++) {
      const a = SKY_STOPS[i];
      const b = SKY_STOPS[i + 1];
      if (h >= a[0] && h <= b[0]) {
        const span = Math.max(0.0001, b[0] - a[0]);
        const t = (h - a[0]) / span;
        return {
          top: lerpHex(a[1], b[1], t),
          mid: lerpHex(a[2], b[2], t),
          horizon: lerpHex(a[3], b[3], t),
          glow: lerpHex(a[4], b[4], t),
          glowAlpha: lerp(a[5], b[5], t),
          starAlpha: lerp(a[6], b[6], t),
          sunAlpha: lerp(a[7], b[7], t),
          moonAlpha: lerp(a[8], b[8], t),
          daylight: lerp(a[9], b[9], t),
        };
      }
    }
    return sampleSkyByHour(0);
  }

  function pickOvercastStops(daylight) {
    if (daylight < 0.45) {
      const t = daylight / 0.45;
      return [
        lerpHex(OVERCAST_NIGHT[0], OVERCAST_TWILIGHT[0], t),
        lerpHex(OVERCAST_NIGHT[1], OVERCAST_TWILIGHT[1], t),
        lerpHex(OVERCAST_NIGHT[2], OVERCAST_TWILIGHT[2], t),
      ];
    }
    const t = (daylight - 0.45) / 0.55;
    return [
      lerpHex(OVERCAST_TWILIGHT[0], OVERCAST_DAY[0], t),
      lerpHex(OVERCAST_TWILIGHT[1], OVERCAST_DAY[1], t),
      lerpHex(OVERCAST_TWILIGHT[2], OVERCAST_DAY[2], t),
    ];
  }

  function describeWind(windVal) {
    if (windVal < 15) return "Tenang";
    if (windVal < 40) return "Sepoi";
    if (windVal < 72) return "Sedang";
    return "Kencang";
  }

  /* ---------------- Sinkronisasi Cuaca & Jam Dual Lokasi ---------------- */

  function computeActiveSnapshot() {
    const locW = getActiveLocWeather();
    const clk = getLocationClock(locW);
    const hours = env.isLiveTime ? clk.hours : Math.floor(env.simQuarter / 4);
    const minutes = env.isLiveTime ? clk.minutes : (env.simQuarter % 4) * 15;
    const hourFloat = env.isLiveTime ? clk.fractionalHour : env.simQuarter * 0.25;

    const slot = locW.hourly[hours] || {};
    const cur = locW.current;

    let tempC = cur.tempC;
    let precipMm = Math.max(cur.precipMm || 0, cur.rainMm || 0, cur.showersMm || 0);
    let rainMm = cur.rainMm || 0;
    let showersMm = cur.showersMm || 0;
    let weatherCode = cur.weatherCode;
    let cloudPct = cur.cloudPct ?? 24;
    let probPct = cur.probPct ?? slot.probPct ?? null;
    let windKmh = cur.windKmh ?? slot.windKmh ?? 8;

    if (!env.isLiveTime && locW.loaded) {
      precipMm = slot.precipMm ?? precipMm;
      rainMm = slot.precipMm ?? rainMm;
      showersMm = 0;
      weatherCode = slot.weatherCode ?? weatherCode;
      cloudPct = slot.cloudPct ?? cloudPct;
      probPct = slot.probPct ?? probPct;
      windKmh = slot.windKmh ?? windKmh;
    }

    if (env.weatherPreset === "clear") {
      weatherCode = 0;
      precipMm = 0;
      rainMm = 0;
      showersMm = 0;
      cloudPct = 14;
      probPct = 5;
    } else if (env.weatherPreset === "drizzle") {
      weatherCode = 53;
      precipMm = 0.6;
      rainMm = 0.6;
      showersMm = 0;
      cloudPct = 76;
      probPct = 78;
    } else if (env.weatherPreset === "rain") {
      weatherCode = 63;
      precipMm = 3.2;
      rainMm = 3.2;
      showersMm = 0;
      cloudPct = 88;
      probPct = 92;
    } else if (env.weatherPreset === "storm") {
      weatherCode = 95;
      precipMm = 8.4;
      rainMm = 8.4;
      showersMm = 0;
      cloudPct = 98;
      probPct = 98;
      windKmh = Math.max(windKmh, 28);
    }

    const rainIntensity = computeRainIntensity({
      precipMm,
      rainMm,
      showersMm,
      probPct,
      weatherCode,
    });
    const isStorm = (weatherCode !== null && weatherCode >= 95) || env.weatherPreset === "storm";

    const liveWindScale = clamp((windKmh / 42) * 100, 6, 100);
    const windLevel = env.windOverride !== null ? env.windOverride : Math.round(liveWindScale);
    const windFactor = windLevel / 100;

    const clearSky = sampleSkyByHour(hourFloat);
    const cloudRatio = clamp(cloudPct / 100, 0, 1);
    const overcastFactor = clamp(cloudRatio * 0.72 + rainIntensity * 0.45, 0, 0.92);
    const overcastStops = pickOvercastStops(clearSky.daylight);

    let top = lerpHex(clearSky.top, overcastStops[0], overcastFactor);
    let mid = lerpHex(clearSky.mid, overcastStops[1], overcastFactor);
    let horizon = lerpHex(clearSky.horizon, overcastStops[2], overcastFactor);

    if (rainIntensity > 0.25) {
      const stormTarget = clearSky.daylight > 0.35 ? STORM_DARK_DAY : STORM_DARK_NIGHT;
      const stormAmount = (rainIntensity - 0.25) * 0.36;
      top = lerpHex(top, stormTarget, stormAmount);
      mid = lerpHex(mid, stormTarget, stormAmount * 0.78);
      horizon = lerpHex(horizon, stormTarget, stormAmount * 0.48);
    }

    const cloudDim = clamp(1 - cloudRatio * 0.76 - rainIntensity * 0.22, 0.1, 1);
    const starAlpha = clamp(clearSky.starAlpha * clamp(1 - cloudRatio * 0.88, 0, 1), 0, 1);
    const sunAlpha = clamp(clearSky.sunAlpha * cloudDim, 0, 1);
    const moonAlpha = clamp(clearSky.moonAlpha * cloudDim, 0, 1);

    return {
      month: clk.month,
      day: clk.day,
      hours,
      minutes,
      hourFloat,
      tempC,
      weatherCode,
      cloudPct,
      probPct,
      rainIntensity,
      isStorm,
      windLevel,
      windFactor,
      top,
      mid,
      horizon,
      glow: clearSky.glow,
      glowAlpha: clearSky.glowAlpha * (1 - overcastFactor * 0.65),
      daylight: clearSky.daylight,
      starAlpha,
      sunAlpha,
      moonAlpha,
      isNight: clearSky.daylight < 0.34,
    };
  }

  function isSimulationMode() {
    return !env.isLiveTime || env.weatherPreset !== "live" || env.windOverride !== null;
  }

  function syncEnvironmentUI() {
    const loc = getActiveLocation();
    const locW = getActiveLocWeather();
    activeScene = computeActiveSnapshot();
    const s = activeScene;

    const hh = String(s.hours).padStart(2, "0");
    const mm = String(s.minutes).padStart(2, "0");
    const clockStr = `${hh}:${mm}`;
    const key = `${env.activeLocationId}|${clockStr}|${locW.tzLabel}|${env.isLiveTime}|${env.weatherPreset}|${s.windLevel}|${locW.loaded}|${locW.offline}|${s.tempC}|${s.weatherCode}|${s.probPct}`;

    if (key !== clockRenderKey) {
      clockRenderKey = key;

      liveClockEl.textContent = clockStr;
      liveClockEl.dateTime = clockStr;
      tzBadgeEl.textContent = locW.tzLabel;
      simTimeLabel.textContent = clockStr;
      if (pinClockEl) {
        pinClockEl.textContent = clockStr;
        pinClockEl.dateTime = clockStr;
      }
      if (pinTzEl) pinTzEl.textContent = locW.tzLabel;

      const isSim = isSimulationMode();
      modeLabel.textContent = isSim ? "SIMULASI" : "LIVE";
      modeLabel.classList.toggle("is-sim", isSim);
      drawerToggleBtn.classList.toggle("has-override", isSim);

      liveResetBtn.classList.toggle("is-live", env.isLiveTime);
      liveResetBtn.textContent = env.isLiveTime ? "Live" : "Kembali Live";

      if (env.windOverride === null) {
        windSlider.value = String(s.windLevel);
      }
      windLabel.textContent = describeWind(s.windLevel);

      const locText = locW.offline ? `${loc.city} · Lokal` : loc.city;
      weatherLocEl.textContent = locText;
      if (locQuickToggle) locQuickToggle.title = `${loc.city} — klik untuk ganti lokasi`;
      if (pinLocEl) pinLocEl.textContent = locText;
      weatherTempEl.textContent = typeof s.tempC === "number" ? `${Math.round(s.tempC)}°C` : "--°C";

      let condText = "Langit Lokal";
      if (env.weatherPreset !== "live") {
        condText = `${describeWeatherCode(s.weatherCode, s.probPct)} (Simulasi)`;
      } else if (locW.loaded) {
        condText = describeWeatherCode(s.weatherCode, s.probPct);
      } else if (s.daylight >= 0.45) {
        condText = `Siang di ${loc.shortCity}`;
      } else {
        condText = `Malam di ${loc.shortCity}`;
      }

      const tempPart = typeof s.tempC === "number" ? ` · ${Math.round(s.tempC)}°C` : "";
      const probPart =
        typeof s.probPct === "number" ? ` · Peluang hujan ${Math.round(s.probPct)}%` : "";
      weatherLineEl.textContent = `${condText}${tempPart}${probPart}`;

      metaThemeColor.setAttribute("content", s.top);
      document.body.classList.toggle("is-night", s.isNight);
      document.body.classList.toggle("is-day", !s.isNight);
    }

    syncRainCount();
    syncAudioAmbience();
    syncMusicSchedule(false);

    if (reducedMotion) {
      renderFrame(0);
    }
  }

  function setActiveLocation(locId) {
    const nextId = LOCATIONS[locId] ? locId : "karawang";
    if (nextId === env.activeLocationId) return;
    env.activeLocationId = nextId;
    locBtns.forEach((btn) => {
      const active = btn.dataset.location === nextId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    clockRenderKey = "";
    syncEnvironmentUI();
    announce(`Lokasi beralih ke ${getActiveLocation().city}`);
  }

  async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchWeatherForLocation(locId) {
    const loc = LOCATIONS[locId];
    const target = env.weatherByLoc[locId];
    if (!loc || !target) return;

    const params = new URLSearchParams({
      latitude: String(loc.lat),
      longitude: String(loc.lon),
      current:
        "temperature_2m,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,is_day",
      hourly: "precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m",
      forecast_days: "1",
      timezone: "auto",
    });

    const data = await fetchJsonWithTimeout(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (typeof data.utc_offset_seconds === "number") {
      target.utcOffsetSeconds = data.utc_offset_seconds;
      target.tzLabel = formatOffsetTz(data.utc_offset_seconds);
    }

    const times = data.hourly?.time || [];
    const probs = data.hourly?.precipitation_probability || [];
    const precips = data.hourly?.precipitation || [];
    const codes = data.hourly?.weather_code || [];
    const cloudsHourly = data.hourly?.cloud_cover || [];
    const windsHourly = data.hourly?.wind_speed_10m || [];

    target.hourly = times.map((_, i) => ({
      probPct: typeof probs[i] === "number" ? probs[i] : null,
      precipMm: typeof precips[i] === "number" ? precips[i] : 0,
      weatherCode: typeof codes[i] === "number" ? codes[i] : 0,
      cloudPct: typeof cloudsHourly[i] === "number" ? cloudsHourly[i] : 24,
      windKmh: typeof windsHourly[i] === "number" ? windsHourly[i] : 8,
    }));

    const cur = data.current || {};
    const clk = getLocationClock(target);
    target.current = {
      tempC: typeof cur.temperature_2m === "number" ? cur.temperature_2m : null,
      precipMm: typeof cur.precipitation === "number" ? cur.precipitation : 0,
      rainMm: typeof cur.rain === "number" ? cur.rain : 0,
      showersMm: typeof cur.showers === "number" ? cur.showers : 0,
      weatherCode: typeof cur.weather_code === "number" ? cur.weather_code : null,
      cloudPct: typeof cur.cloud_cover === "number" ? cur.cloud_cover : 24,
      windKmh: typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : 8,
      probPct: target.hourly[clk.hours]?.probPct ?? null,
    };

    target.loaded = true;
    target.offline = false;
  }

  async function refreshAllLocationsWeather() {
    const ids = Object.keys(LOCATIONS);
    const results = await Promise.allSettled(ids.map((id) => fetchWeatherForLocation(id)));
    results.forEach((res, idx) => {
      if (res.status === "rejected") {
        const target = env.weatherByLoc[ids[idx]];
        if (target && !target.loaded) target.offline = true;
      }
    });
    syncEnvironmentUI();
  }

  /* ---------------- Inisialisasi Entitas Kanvas ---------------- */

  function initStars() {
    const count = viewW < 600 ? 90 : 165;
    const tints = [
      [246, 239, 226],
      [214, 229, 255],
      [255, 232, 186],
    ];
    stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * viewW,
        y: Math.random() * (waterY * 0.9),
        r: 0.45 + Math.random() * 1.35,
        baseAlpha: 0.28 + Math.random() * 0.72,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2.1,
        tint: tints[i % tints.length],
      });
    }
  }

  function initClouds() {
    const count = viewW < 600 ? 5 : 8;
    clouds = [];
    for (let i = 0; i < count; i++) {
      const puffs = [];
      const puffCount = 4 + (i % 3);
      for (let p = 0; p < puffCount; p++) {
        puffs.push({
          ox: (p - (puffCount - 1) / 2) * (24 + Math.random() * 14),
          oy: (Math.random() - 0.5) * 14,
          rx: 32 + Math.random() * 34,
          ry: 16 + Math.random() * 15,
        });
      }
      clouds.push({
        x: Math.random() * (viewW + 240) - 120,
        y: viewH * (0.1 + Math.random() * 0.36),
        speed: 6 + Math.random() * 11,
        scale: 0.8 + Math.random() * 0.75,
        opacity: 0.55 + Math.random() * 0.4,
        puffs,
      });
    }
  }

  function initFireflies() {
    const count = viewW < 600 ? 16 : 26;
    fireflies = [];
    for (let i = 0; i < count; i++) {
      fireflies.push({
        x: Math.random() * viewW,
        y: viewH * (0.18 + Math.random() * 0.62),
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 10,
        r: 1.3 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        warm: i % 3 !== 0,
      });
    }
  }

  function initShorelineLights() {
    const count = viewW < 600 ? 14 : 24;
    shorelineLights = [];
    for (let i = 0; i < count; i++) {
      shorelineLights.push({
        u: 0.05 + (i / count) * 0.9 + (Math.random() - 0.5) * 0.03,
        dy: -2 - Math.random() * 9,
        r: 1 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        warmth: Math.random(),
      });
    }
  }

  function makeRaindrop(scatterY) {
    const intensity = activeScene ? activeScene.rainIntensity : 0;
    const depth = 0.45 + Math.random() * 0.55;
    return {
      x: Math.random() * (viewW + 140) - 70,
      y: scatterY ? Math.random() * waterY : -Math.random() * 80,
      depth,
      len: 10 + depth * (9 + intensity * 16),
      speed: (380 + intensity * 520) * depth,
      alpha: (0.14 + intensity * 0.36) * depth,
    };
  }

  function syncRainCount() {
    const intensity = activeScene ? activeScene.rainIntensity : 0;
    if (intensity <= 0.02) {
      raindrops = [];
      return;
    }
    const maxDrops = viewW < 600 ? 95 : 185;
    const target = Math.max(12, Math.round(maxDrops * clamp(intensity, 0.08, 1)));
    while (raindrops.length < target) {
      raindrops.push(makeRaindrop(true));
    }
    if (raindrops.length > target) {
      raindrops.length = target;
    }
  }

  function updateLayoutGeometry() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(1, window.innerWidth);
    viewH = Math.max(1, window.innerHeight);
    waterY = Math.round(viewH * (viewH < 560 ? 0.72 : 0.76));

    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pierOffsetRight = clamp(viewW * 0.13, 86, 156);
    const pierX = Math.round(viewW - pierOffsetRight);
    const pierY = waterY + 8;
    const catScale = viewW < 480 ? 0.88 : 1;
    catGeom = {
      pierX,
      pierY,
      x: pierX - 24 * catScale,
      y: pierY - 22 * catScale,
      scale: catScale,
    };

    initStars();
    initClouds();
    initFireflies();
    initShorelineLights();
    syncRainCount();
  }

  /* ---------------- Aksi Interaktif ---------------- */

  function spawnRipple(x, y, strength = 1, isGold = false) {
    const clampedY = clamp(y, waterY + 2, viewH - 4);
    const rings = strength > 0.7 ? 2 : 1;
    for (let i = 0; i < rings; i++) {
      ripples.push({
        x,
        y: clampedY,
        r: 4 + i * 5,
        maxR: (22 + strength * 46) * (1 + i * 0.25),
        speed: 38 + strength * 32,
        alpha: 0.42 + strength * 0.35 - i * 0.12,
        isGold,
      });
    }
    if (ripples.length > 70) ripples.splice(0, ripples.length - 70);
  }

  function spawnSparkBurst(x, y, count = 12, colorHex = "#f5d78c") {
    const rgb = hexToRgb(colorHex);
    const n = reducedMotion ? Math.min(4, count) : count;
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
      const spd = 28 + Math.random() * 88;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        r: 1.4 + Math.random() * 2.2,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        rgb,
      });
    }
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  }

  function spawnTrailSpark(x, y, rgb) {
    sparks.push({
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 18,
      r: 1.2 + Math.random() * 1.4,
      life: 0,
      maxLife: 0.42 + Math.random() * 0.28,
      rgb,
    });
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  }

  function releaseLantern(startX, startY, withSound = true, countInteraction = true) {
    if (lanterns.length >= 24) lanterns.shift();
    const x =
      typeof startX === "number"
        ? clamp(startX, 34, viewW - 34)
        : clamp(viewW * (0.2 + Math.random() * 0.6), 40, viewW - 40);
    const y =
      typeof startY === "number"
        ? clamp(startY, 80, waterY - 12)
        : waterY - 16 - Math.random() * 34;

    lanterns.push({
      x,
      y,
      vy: 24 + Math.random() * 18,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 10 + Math.random() * 14,
      scale: 0.78 + Math.random() * 0.42,
      alpha: 0,
    });
    spawnSparkBurst(x, y, 10, "#ffcf7d");
    if (withSound) playLanternTone();
    if (countInteraction) recordInteraction();
    if (reducedMotion) renderFrame(0);
  }

  function launchShootingStar(startX, startY, vx, vy, withSound = true) {
    const sx = typeof startX === "number" ? startX : viewW * (0.18 + Math.random() * 0.58);
    const sy = typeof startY === "number" ? startY : viewH * (0.08 + Math.random() * 0.24);
    const dir = sx < viewW * 0.55 ? 1 : -1;
    const starVx = typeof vx === "number" ? vx : dir * (320 + Math.random() * 180);
    const starVy = typeof vy === "number" ? vy : 110 + Math.random() * 100;

    shootingStars.push({
      x: sx,
      y: sy,
      vx: starVx,
      vy: starVy,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.25,
    });
    if (shootingStars.length > 8) shootingStars.shift();
    spawnSparkBurst(sx, sy, 8, "#f7ebd2");
    if (withSound) playShootingStarSound();
    recordInteraction();
    if (reducedMotion) renderFrame(0);
  }

  function petCat() {
    const s = activeScene || computeActiveSnapshot();
    const loc = getActiveLocation();
    catState.happyUntil = sceneClockSec + 2.4;
    catState.petCount++;

    const phrases = s.isStorm
      ? ["petir!", "merapat dulu~", "meong!"]
      : s.rainIntensity > 0.25
        ? ["gerimis ya...", "dingin tapi tenang", "meong~"]
        : s.isNight
          ? [`malam, ${loc.shortCity}`, "bintangnya terang", "meong~"]
          : ["anginnya sepoi", "langitnya tenang", "meong~"];
    catState.bubbleText = phrases[catState.petCount % phrases.length];
    catState.bubbleUntil = sceneClockSec + 2.6;

    spawnSparkBurst(catGeom.x, catGeom.y - 16, 11, "#f7d486");
    playCatMeow();
    recordInteraction();
    announce(`Kucing di dermaga menyapa: ${catState.bubbleText}`);
    if (reducedMotion) renderFrame(0);
  }

  function triggerSkyChimeAt(x, y, withSound = true) {
    const ratio = clamp(x / Math.max(1, viewW), 0, 0.999);
    const idx = Math.floor(ratio * PENTATONIC_MIDI.length);
    const midi = PENTATONIC_MIDI[idx];
    const isDay = activeScene ? !activeScene.isNight : false;
    spawnSparkBurst(x, y, 12, isDay ? "#fff3cf" : "#e8c87a");
    if (withSound) playSkyChime(midi);
    recordInteraction();
    if (reducedMotion) renderFrame(0);
  }

  /* ---------------- Web Audio Soundscape & Musik Smooth Fade ---------------- */

  function preloadCatBytes() {
    if (catBytesPromise) return catBytesPromise;
    catBytesPromise = Promise.all(
      CAT_SFX_PATHS.map((url) =>
        fetch(url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null)
      )
    ).then((list) => {
      catArrayBuffers = list.filter(Boolean);
      return catArrayBuffers;
    });
    return catBytesPromise;
  }

  function decodeCatBuffers(context) {
    if (!context || catDecodePromise) return catDecodePromise;
    catDecodePromise = preloadCatBytes().then((rawList) =>
      Promise.all(
        rawList.map((raw) => context.decodeAudioData(raw.slice(0)).catch(() => null))
      ).then((decoded) => {
        catAudioBuffers = decoded.filter(Boolean);
        return catAudioBuffers;
      })
    );
    return catDecodePromise;
  }

  function attachDeckToAudio(deck) {
    if (!audioCtx || !musicMasterGain || deck.mediaSource) return;
    deck.mediaSource = audioCtx.createMediaElementSource(deck.el);
    deck.gainNode = audioCtx.createGain();
    deck.gainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    deck.mediaSource.connect(deck.gainNode).connect(musicMasterGain);
    deck.el.volume = 1;
  }

  function userVolumeToGain(vol) {
    const clamped = clamp(vol, 0, 1);
    if (clamped <= 0) return 0.0001;
    return Math.pow(clamped, 1.2);
  }

  function createReverbImpulse(context, durationSec = 2.8, decay = 2.7) {
    const rate = context.sampleRate;
    const len = Math.max(1, Math.floor(rate * durationSec));
    const impulse = context.createBuffer(2, len, rate);
    const preDelaySamples = Math.floor(rate * 0.024);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const t = (i - preDelaySamples) / Math.max(1, len - preDelaySamples);
        const attack = Math.min(1, (i - preDelaySamples) / (rate * 0.03));
        const env = Math.pow(1 - t, decay) * attack;
        const white = Math.random() * 2 - 1;
        lp += 0.22 * (white - lp);
        data[i] = lp * env * 0.65;
      }
    }
    return impulse;
  }

  function fadeParamDownToUp(param, target, durationSec) {
    if (!audioCtx || !param) return;
    const now = audioCtx.currentTime;
    const safeTarget = Math.max(0.0001, target);
    const curVal = clamp(param.value, 0.0001, Math.max(safeTarget, 1));
    const dur = Math.max(0.15, durationSec);

    param.cancelScheduledValues(now);
    param.setValueAtTime(curVal, now);

    if (curVal < safeTarget * 0.08) {
      param.linearRampToValueAtTime(Math.max(0.0001, safeTarget * 0.05), now + dur * 0.2);
      param.linearRampToValueAtTime(Math.max(0.0001, safeTarget * 0.22), now + dur * 0.45);
      param.linearRampToValueAtTime(Math.max(0.0001, safeTarget * 0.58), now + dur * 0.72);
      param.linearRampToValueAtTime(safeTarget, now + dur);
    } else {
      const remainFrac = clamp(1 - curVal / safeTarget, 0.15, 1);
      const remDur = Math.max(0.45, dur * remainFrac);
      param.linearRampToValueAtTime(curVal + (safeTarget - curVal) * 0.36, now + remDur * 0.5);
      param.linearRampToValueAtTime(safeTarget, now + remDur);
    }
  }

  function applyUserVolume(immediate = false) {
    if (!audioCtx || !volumeGain) return;
    const now = audioCtx.currentTime;
    const target = userVolumeToGain(userVolume);
    volumeGain.gain.cancelScheduledValues(now);
    if (immediate) {
      volumeGain.gain.setValueAtTime(target, now);
    } else {
      volumeGain.gain.setTargetAtTime(target, now, 0.04);
    }
    applySfxGain(immediate);
  }

  function applySfxGain(immediate = false) {
    if (!audioCtx || !sfxGain) return;
    const now = audioCtx.currentTime;
    const target = soundEnabled ? userVolumeToGain(userVolume) : 0.0001;
    sfxGain.gain.cancelScheduledValues(now);
    if (immediate) {
      sfxGain.gain.setValueAtTime(target, now);
    } else {
      sfxGain.gain.setTargetAtTime(target, now, 0.04);
    }
  }

  function applyProgramDucking(ducked) {
    if (!audioCtx || !programGain) return;
    const now = audioCtx.currentTime;
    const target = ducked ? POMO_DUCK_FACTOR : 1.0;
    const dur = ducked ? 0.6 : 1.1;
    const curVal = clamp(programGain.gain.value, 0.0001, 1.0);
    programGain.gain.cancelScheduledValues(now);
    programGain.gain.setValueAtTime(curVal, now);
    programGain.gain.linearRampToValueAtTime(target, now + dur);
  }

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();

      programGain = audioCtx.createGain();
      programGain.gain.value = pomo.awaitingConfirm ? POMO_DUCK_FACTOR : 1.0;

      volumeGain = audioCtx.createGain();
      volumeGain.gain.value = userVolumeToGain(userVolume);

      dryGateGain = audioCtx.createGain();
      dryGateGain.gain.value = 0.0001;

      reverbSendGain = audioCtx.createGain();
      reverbSendGain.gain.value = 0.0001;

      reverbConvolver = audioCtx.createConvolver();
      reverbConvolver.buffer = createReverbImpulse(audioCtx, 2.8, 2.7);

      const convolverMix = audioCtx.createGain();
      convolverMix.gain.value = 0.72;

      const echoDelay = audioCtx.createDelay(1.0);
      echoDelay.delayTime.value = 0.26;

      const echoFilter = audioCtx.createBiquadFilter();
      echoFilter.type = "lowpass";
      echoFilter.frequency.value = 1450;

      const echoFeedback = audioCtx.createGain();
      echoFeedback.gain.value = 0.42;

      const echoMix = audioCtx.createGain();
      echoMix.gain.value = 0.34;

      reverbWetGain = audioCtx.createGain();
      reverbWetGain.gain.value = 1.0;

      sfxGain = audioCtx.createGain();
      sfxGain.gain.value = soundEnabled ? userVolumeToGain(userVolume) : 0.0001;
      sfxGain.connect(audioCtx.destination);

      programGain.connect(volumeGain);
      volumeGain.connect(dryGateGain);
      dryGateGain.connect(audioCtx.destination);

      volumeGain.connect(reverbSendGain);
      reverbSendGain.connect(reverbConvolver);
      reverbConvolver.connect(convolverMix);
      convolverMix.connect(reverbWetGain);

      reverbSendGain.connect(echoDelay);
      echoDelay.connect(echoFilter);
      echoFilter.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoFilter.connect(echoMix);
      echoMix.connect(reverbWetGain);

      reverbWetGain.connect(audioCtx.destination);

      musicMasterGain = audioCtx.createGain();
      musicMasterGain.gain.value = 1.0;
      musicMasterGain.connect(programGain);

      attachDeckToAudio(deckA);
      attachDeckToAudio(deckB);

      // Bed suara hujan & angin berbasis pink/brown noise
      const len = audioCtx.sampleRate * 3;
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.018) * 1.4;
      }

      noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = buf;
      noiseSource.loop = true;

      rainFilter = audioCtx.createBiquadFilter();
      rainFilter.type = "lowpass";
      rainFilter.frequency.value = 1100;

      rainGain = audioCtx.createGain();
      rainGain.gain.value = 0;

      windFilter = audioCtx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.4;

      windGain = audioCtx.createGain();
      windGain.gain.value = 0;

      noiseSource.connect(rainFilter).connect(rainGain).connect(programGain);
      noiseSource.connect(windFilter).connect(windGain).connect(programGain);
      noiseSource.start();

      if (soundEnabled && audioCtx.state === "running") {
        fadeParamDownToUp(dryGateGain.gain, 1.0, 1.4);
        dryGateOpen = true;
      }

      if (typeof audioCtx.addEventListener === "function") {
        audioCtx.addEventListener("statechange", () => {
          if (audioCtx && audioCtx.state === "running" && soundEnabled) {
            syncAudioAmbience();
            syncMusicSchedule(false);
            ensureAudibleActiveDeck();
            maybeFinishAudioUnlock();
          }
        });
      }
    }

    if (audioCtx.state === "suspended" && soundEnabled) {
      audioCtx
        .resume()
        .then(() => {
          if (!soundEnabled) return;
          syncAudioAmbience();
          syncMusicSchedule(false);
          ensureAudibleActiveDeck();
          maybeFinishAudioUnlock();
        })
        .catch(() => {});
    }
    if (musicMonitorId === null) {
      musicMonitorId = setInterval(monitorMusicCrossfade, 250);
    }
    decodeCatBuffers(audioCtx);
    return audioCtx;
  }

  function syncAudioAmbience() {
    if (!audioCtx || !rainGain || !windGain) return;
    const now = audioCtx.currentTime;
    const s = activeScene;
    if (!soundEnabled || !s) return;

    const rainTarget = s.rainIntensity > 0.03 ? 0.03 + s.rainIntensity * 0.18 : 0;
    const rainCutoff = 700 + s.rainIntensity * 2200;
    rainGain.gain.setTargetAtTime(rainTarget, now, 0.25);
    rainFilter.frequency.setTargetAtTime(rainCutoff, now, 0.25);

    const windTarget = 0.012 + s.windFactor * 0.048;
    const windFreq = 260 + s.windFactor * 360;
    windGain.gain.setTargetAtTime(windTarget, now, 0.3);
    windFilter.frequency.setTargetAtTime(windFreq, now, 0.3);
  }

  function isDataSaverEnabled() {
    try {
      return Boolean(navigator && navigator.connection && navigator.connection.saveData);
    } catch {
      return false;
    }
  }

  function normalizeTrackEntry(raw, idx) {
    if (!raw || typeof raw !== "object" || typeof raw.src !== "string" || !raw.src.trim()) {
      return null;
    }
    const id =
      typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `track-${idx + 1}`;
    const title =
      typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : id;
    const rawMoods = Array.isArray(raw.moods)
      ? raw.moods
      : typeof raw.mood === "string"
        ? [raw.mood]
        : ["night"];
    const moods = rawMoods
      .map((m) => (typeof m === "string" ? m.trim() : ""))
      .filter(Boolean);
    const baseVolume =
      typeof raw.baseVolume === "number" && Number.isFinite(raw.baseVolume)
        ? clamp(raw.baseVolume, 0.05, 1.0)
        : 0.46;
    const loopGapMs =
      typeof raw.loopGapMs === "number" && Number.isFinite(raw.loopGapMs) && raw.loopGapMs >= 0
        ? raw.loopGapMs
        : undefined;
    return {
      id,
      title,
      src: raw.src.trim(),
      moods: moods.length ? moods : ["night"],
      baseVolume,
      loopGapMs,
    };
  }

  function applyTrackCatalog(rawCatalog) {
    const rawTracks = Array.isArray(rawCatalog)
      ? rawCatalog
      : rawCatalog && Array.isArray(rawCatalog.tracks)
        ? rawCatalog.tracks
        : [];
    const normalized = rawTracks.map(normalizeTrackEntry).filter(Boolean);
    if (!normalized.length) return false;

    if (
      rawCatalog &&
      typeof rawCatalog.defaultLoopGapMs === "number" &&
      Number.isFinite(rawCatalog.defaultLoopGapMs) &&
      rawCatalog.defaultLoopGapMs >= 0
    ) {
      defaultLoopGapMs = rawCatalog.defaultLoopGapMs;
    }
    if (
      rawCatalog &&
      typeof rawCatalog.prefetchLeadSec === "number" &&
      Number.isFinite(rawCatalog.prefetchLeadSec) &&
      rawCatalog.prefetchLeadSec >= 5
    ) {
      prefetchLeadSec = clamp(rawCatalog.prefetchLeadSec, 5, 90);
    }

    const activeTrackKeep = activeDeck && activeDeck.trackId ? trackById.get(activeDeck.trackId) : null;
    const uniqueTracks = [];
    const seenIds = new Set();
    trackById.clear();
    tracksByMood = { birthdayHe: [], rainyNight: [], night: [], day: [] };

    for (const entry of normalized) {
      let id = entry.id;
      let suffix = 2;
      while (seenIds.has(id)) {
        id = `${entry.id}-${suffix++}`;
      }
      seenIds.add(id);
      const t = id === entry.id ? entry : { ...entry, id };
      uniqueTracks.push(t);
      trackById.set(t.id, t);
      for (const mood of t.moods) {
        if (!tracksByMood[mood]) tracksByMood[mood] = [];
        tracksByMood[mood].push(t);
      }
    }
    trackCatalog = uniqueTracks;

    if (activeTrackKeep && !trackById.has(activeTrackKeep.id)) {
      trackById.set(activeTrackKeep.id, activeTrackKeep);
    }

    Object.keys(moodQueues).forEach((m) => {
      moodQueues[m] = [];
    });

    const playbackNotStarted = Boolean(!activeDeck.trackId && activeDeck.el.paused);
    if (playbackNotStarted) {
      queuedNext = { mood: null, track: null };
    } else if (queuedNext.track) {
      const refreshed = trackById.get(queuedNext.track.id);
      if (refreshed && trackMatchesMood(refreshed, queuedNext.mood)) {
        queuedNext.track = refreshed;
      } else {
        queuedNext = { mood: null, track: null };
      }
    }
    return true;
  }

  function loadTrackCatalog() {
    if (typeof fetch !== "function") {
      catalogLoaded = true;
      return Promise.resolve(false);
    }
    return fetch(TRACK_CATALOG_URL, { credentials: "same-origin" })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (data && applyTrackCatalog(data)) {
          return true;
        }
        return false;
      })
      .catch(() => false)
      .finally(() => {
        catalogLoaded = true;
        syncMusicSchedule(false);
      });
  }

  function selectScheduledMood(snap) {
    if (!snap) return "night";
    if (snap.month === 12 && snap.day === 26) {
      return "birthdayHe";
    }
    const isNightWindow = snap.hours >= 18 || snap.hours < 5;
    if (isNightWindow && typeof snap.probPct === "number" && snap.probPct > 70) {
      return "rainyNight";
    }
    if (isNightWindow) {
      return "night";
    }
    return "day";
  }

  function getTracksForMood(mood) {
    const list = tracksByMood[mood];
    if (list && list.length) return list;
    if (tracksByMood.night && tracksByMood.night.length) return tracksByMood.night;
    return trackCatalog;
  }

  function trackMatchesMood(track, mood) {
    return Boolean(track && Array.isArray(track.moods) && track.moods.includes(mood));
  }

  function shuffleIds(ids) {
    const arr = ids.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function drawNextTrackForMood(mood, excludeId = null) {
    const list = getTracksForMood(mood);
    if (!list.length) return null;
    if (list.length === 1) return list[0];

    if (!moodQueues[mood]) moodQueues[mood] = [];
    let queue = moodQueues[mood].filter((id) => trackById.has(id));

    if (!queue.length) {
      queue = shuffleIds(list.map((t) => t.id));
      if (excludeId && queue.length > 1 && queue[0] === excludeId) {
        const swapIdx = 1 + Math.floor(Math.random() * (queue.length - 1));
        const tmp = queue[0];
        queue[0] = queue[swapIdx];
        queue[swapIdx] = tmp;
      }
    } else if (excludeId && queue.length > 1 && queue[0] === excludeId) {
      const first = queue.shift();
      queue.push(first);
    }

    const nextId = queue.shift();
    moodQueues[mood] = queue;
    return trackById.get(nextId) || list[0];
  }

  function reserveNextTrackForMood(mood, excludeId = null) {
    const list = getTracksForMood(mood);
    if (!list.length) return null;
    if (
      queuedNext.track &&
      queuedNext.mood === mood &&
      trackById.has(queuedNext.track.id) &&
      (list.length <= 1 || !excludeId || queuedNext.track.id !== excludeId)
    ) {
      return queuedNext.track;
    }
    const picked = drawNextTrackForMood(mood, excludeId);
    queuedNext = { mood, track: picked };
    return picked;
  }

  function consumeNextTrackForMood(mood, excludeId = null) {
    const picked = reserveNextTrackForMood(mood, excludeId);
    queuedNext = { mood: null, track: null };
    if (picked) lastPlayedTrackId = picked.id;
    return picked;
  }

  function fadeDeckIn(deck, targetVol, durationSec) {
    if (!audioCtx || !deck.gainNode) return;
    fadeParamDownToUp(deck.gainNode.gain, targetVol, durationSec);
    if (audioCtx.state === "running") {
      deck.fadeInStarted = true;
    }
  }

  function clearLoopGap() {
    if (loopGapTimer !== null) {
      clearTimeout(loopGapTimer);
      loopGapTimer = null;
    }
    pendingLoopMood = null;
    pendingLoopTrackId = null;
  }

  function clearMutePauseTimer() {
    if (mutePauseTimer !== null) {
      clearTimeout(mutePauseTimer);
      mutePauseTimer = null;
    }
  }

  function getTrackById(trackId) {
    if (!trackId) return null;
    return trackById.get(trackId) || null;
  }

  function updateNowPlayingUI(fallbackTrack = null) {
    const playingTrack =
      activeDeck && (!activeDeck.el.paused || activeDeck.fadingOutForLoop)
        ? getTrackById(activeDeck.trackId)
        : null;
    const displayTrack = playingTrack || fallbackTrack || currentScheduledTrack;
    if (nowPlayingText && displayTrack) {
      nowPlayingText.textContent = displayTrack.title;
    }
    if (nowPlayingLine) {
      nowPlayingLine.hidden = !soundEnabled || !displayTrack;
    }
  }

  function pauseDeckPreservingPosition(deck) {
    if (!deck) return;
    if (deck.pauseTimer) {
      clearTimeout(deck.pauseTimer);
      deck.pauseTimer = null;
    }
    deck.fadingOutForLoop = false;
    deck.loopStartedNext = false;
    deck.el.pause();
    const dur = deck.el.duration;
    if (Number.isFinite(dur) && dur > 0 && deck.el.currentTime >= dur - 1.2) {
      deck.trackId = null;
    }
  }

  function getResumableTrack(deck) {
    if (!deck || !deck.trackId) return null;
    const track = getTrackById(deck.trackId);
    if (!track) return null;
    const resolvedSrc = new URL(track.src, window.location.href).href;
    if (deck.el.src !== resolvedSrc) return null;
    if (deck.el.ended) return null;
    const dur = deck.el.duration;
    if (Number.isFinite(dur) && dur > 0 && deck.el.currentTime >= dur - 1.0) return null;
    if (deck.el.currentTime > 0 || !deck.el.paused) return track;
    return null;
  }

  function fadeDeckOut(deck, durationSec, pauseAfter = true, onPaused = null) {
    if (deck.pauseTimer) {
      clearTimeout(deck.pauseTimer);
      deck.pauseTimer = null;
    }
    if (audioCtx && deck.gainNode) {
      const now = audioCtx.currentTime;
      const curVal = Math.max(0.0001, deck.gainNode.gain.value);
      deck.gainNode.gain.cancelScheduledValues(now);
      deck.gainNode.gain.setValueAtTime(curVal, now);
      deck.gainNode.gain.linearRampToValueAtTime(0.0001, now + durationSec);
    }
    if (pauseAfter) {
      deck.pauseTimer = setTimeout(() => {
        deck.pauseTimer = null;
        deck.el.pause();
        deck.trackId = null;
        deck.fadingOutForLoop = false;
        deck.loopStartedNext = false;
        deck.prefetchedNext = false;
        if (typeof onPaused === "function") onPaused();
      }, Math.round(durationSec * 1000) + 60);
    }
  }

  function abortActivePrefetch() {
    if (activePrefetchController) {
      try {
        activePrefetchController.abort();
      } catch {
        // Abaikan bila sudah selesai
      }
      activePrefetchController = null;
      activePrefetchSrc = null;
    }
  }

  function prefetchTrackCache(track) {
    if (!track || !track.src || isDataSaverEnabled()) return;
    if (prefetchedTrackSrcs.has(track.src) || activePrefetchSrc === track.src) return;
    if (typeof fetch !== "function") return;

    abortActivePrefetch();
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    activePrefetchController = ctrl;
    activePrefetchSrc = track.src;

    const opts = { credentials: "same-origin" };
    if (ctrl) opts.signal = ctrl.signal;

    fetch(track.src, opts)
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (buf) prefetchedTrackSrcs.add(track.src);
      })
      .catch(() => {
        // Dibatalkan atau jaringan offline
      })
      .finally(() => {
        if (activePrefetchController === ctrl) {
          activePrefetchController = null;
          activePrefetchSrc = null;
        }
      });
  }

  function primeTrackBuffer(deck, track) {
    if (!deck || !track || !deck.mediaSource) return;
    const resolvedSrc = new URL(track.src, window.location.href).href;
    deck.el.preload = "auto";
    if (deck.el.src !== resolvedSrc) {
      deck.el.src = track.src;
      deck.el.load();
    }
  }

  function ensureAudibleActiveDeck() {
    if (!soundEnabled || !audioCtx || audioCtx.state !== "running") return;
    if (dryGateGain && !dryGateOpen) {
      fadeParamDownToUp(dryGateGain.gain, 1.0, 1.4);
      dryGateOpen = true;
    }
    if (
      activeDeck &&
      !activeDeck.el.paused &&
      !activeDeck.fadingOutForLoop &&
      activeDeck.trackId &&
      activeDeck.gainNode &&
      !activeDeck.fadeInStarted
    ) {
      const track = getTrackById(activeDeck.trackId);
      if (track) {
        fadeDeckIn(activeDeck, track.baseVolume, 1.8);
      }
    }
  }

  function scheduleLoopAfterGap(finishedDeck) {
    if (!soundEnabled || finishedDeck !== activeDeck) return;
    clearLoopGap();
    const upcomingMood = selectScheduledMood(activeScene || computeActiveSnapshot());
    const upcoming = reserveNextTrackForMood(upcomingMood, lastPlayedTrackId);
    if (!upcoming) return;

    pendingLoopMood = upcomingMood;
    pendingLoopTrackId = upcoming.id;
    updateNowPlayingUI(upcoming);
    const standby = activeDeck === deckA ? deckB : deckA;
    if (!isDataSaverEnabled()) {
      primeTrackBuffer(standby, upcoming);
    }
    const gapMs = typeof upcoming.loopGapMs === "number" ? upcoming.loopGapMs : defaultLoopGapMs;
    loopGapTimer = setTimeout(() => {
      loopGapTimer = null;
      pendingLoopMood = null;
      pendingLoopTrackId = null;
      if (!soundEnabled) return;
      const finalMood = selectScheduledMood(activeScene || computeActiveSnapshot());
      const nextTrack = consumeNextTrackForMood(finalMood, lastPlayedTrackId);
      if (!nextTrack) return;
      activeDeck = activeDeck === deckA ? deckB : deckA;
      startDeckWithTrack(activeDeck, nextTrack, 2.6);
    }, gapMs);
  }

  function resumeDeck(deck, track) {
    clearLoopGap();
    if (deck.pauseTimer) {
      clearTimeout(deck.pauseTimer);
      deck.pauseTimer = null;
    }
    deck.fadingOutForLoop = false;
    deck.loopStartedNext = false;
    deck.prefetchedNext = false;
    deck.playConfirmed = false;
    deck.fadeInStarted = false;
    deck.trackId = track.id;
    lastPlayedTrackId = track.id;

    if (audioCtx && deck.gainNode) {
      const now = audioCtx.currentTime;
      const curVal = Math.max(0.0001, deck.gainNode.gain.value);
      deck.gainNode.gain.cancelScheduledValues(now);
      deck.gainNode.gain.setValueAtTime(curVal, now);
      deck.gainNode.gain.linearRampToValueAtTime(track.baseVolume, now + 0.08);
      if (audioCtx.state === "running") deck.fadeInStarted = true;
    }

    const playPromise = deck.el.play();
    updateNowPlayingUI(track);
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          if (!soundEnabled || deck.trackId !== track.id || deck.fadingOutForLoop || deck.el.paused) {
            return;
          }
          deck.playConfirmed = true;
          if (audioCtx && deck.gainNode && deck.gainNode.gain.value < track.baseVolume * 0.95) {
            const now = audioCtx.currentTime;
            deck.gainNode.gain.cancelScheduledValues(now);
            deck.gainNode.gain.setValueAtTime(Math.max(0.0001, deck.gainNode.gain.value), now);
            deck.gainNode.gain.linearRampToValueAtTime(track.baseVolume, now + 0.08);
            if (audioCtx.state === "running") deck.fadeInStarted = true;
          }
          ensureAudibleActiveDeck();
          maybeFinishAudioUnlock();
        })
        .catch(() => {
          deck.playConfirmed = false;
          attachAudioUnlockListeners();
        });
    } else if (soundEnabled && !deck.el.paused) {
      deck.playConfirmed = true;
      ensureAudibleActiveDeck();
      maybeFinishAudioUnlock();
    }
  }

  function startDeckWithTrack(deck, track, fadeInSec) {
    clearLoopGap();
    abortActivePrefetch();
    if (deck.pauseTimer) {
      clearTimeout(deck.pauseTimer);
      deck.pauseTimer = null;
    }
    deck.fadingOutForLoop = false;
    deck.loopStartedNext = false;
    deck.prefetchedNext = false;
    deck.playConfirmed = false;
    deck.fadeInStarted = false;
    deck.trackId = track.id;
    lastPlayedTrackId = track.id;

    deck.el.preload = "auto";
    const resolvedSrc = new URL(track.src, window.location.href).href;
    if (deck.el.src !== resolvedSrc) {
      deck.el.src = track.src;
    }
    try {
      if (deck.el.currentTime > 0) {
        deck.el.currentTime = 0;
      }
    } catch {
      // Abaikan bila metadata belum siap
    }

    if (audioCtx && deck.gainNode) {
      const now = audioCtx.currentTime;
      deck.gainNode.gain.cancelScheduledValues(now);
      deck.gainNode.gain.setValueAtTime(0.0001, now);
    }

    const playPromise = deck.el.play();
    updateNowPlayingUI(track);
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          if (!soundEnabled || deck.trackId !== track.id || deck.fadingOutForLoop || deck.el.paused) {
            return;
          }
          deck.playConfirmed = true;
          fadeDeckIn(deck, track.baseVolume, fadeInSec);
          ensureAudibleActiveDeck();
          maybeFinishAudioUnlock();
        })
        .catch(() => {
          deck.playConfirmed = false;
          if (deck.trackId === track.id && deck.el.paused) {
            deck.trackId = null;
          }
          attachAudioUnlockListeners();
        });
    } else if (soundEnabled && !deck.el.paused) {
      deck.playConfirmed = true;
      fadeDeckIn(deck, track.baseVolume, fadeInSec);
      ensureAudibleActiveDeck();
      maybeFinishAudioUnlock();
    }
  }

  function monitorMusicCrossfade() {
    if (!soundEnabled || !activeDeck || activeDeck.el.paused) return;
    const dur = activeDeck.el.duration;
    const cur = activeDeck.el.currentTime;
    if (!Number.isFinite(dur) || dur <= 5) return;

    const remaining = dur - cur;
    const fadeLead = Math.min(3.4, Math.max(1.0, dur * 0.2));

    // Just-in-time prefetch: hanya muat 1 lagu berikutnya ~25 detik sebelum lagu aktif habis
    if (remaining <= prefetchLeadSec && !activeDeck.prefetchedNext && !activeDeck.fadingOutForLoop) {
      if (isDataSaverEnabled()) {
        activeDeck.prefetchedNext = true;
      } else {
        const standby = activeDeck === deckA ? deckB : deckA;
        if (standby.el.paused && !standby.pauseTimer) {
          activeDeck.prefetchedNext = true;
          const upcomingMood = selectScheduledMood(activeScene || computeActiveSnapshot());
          const upcoming = reserveNextTrackForMood(upcomingMood, activeDeck.trackId);
          if (upcoming) {
            primeTrackBuffer(standby, upcoming);
          }
        }
      }
    }

    if (remaining <= fadeLead && !activeDeck.fadingOutForLoop) {
      const finishingDeck = activeDeck;
      finishingDeck.fadingOutForLoop = true;
      finishingDeck.loopStartedNext = true;
      fadeDeckOut(finishingDeck, Math.max(0.8, remaining - 0.12), true, () =>
        scheduleLoopAfterGap(finishingDeck)
      );
    }
  }

  [deckA, deckB].forEach((deck) => {
    deck.el.addEventListener("playing", () => {
      if (!soundEnabled || deck !== activeDeck) return;
      deck.playConfirmed = true;
      ensureAudibleActiveDeck();
      maybeFinishAudioUnlock();
    });

    deck.el.addEventListener("error", () => {
      deck.playConfirmed = false;
      if (deck.el.paused) {
        deck.trackId = null;
      }
    });

    deck.el.addEventListener("ended", () => {
      deck.playConfirmed = false;
      if (!soundEnabled) return;
      if (deck === activeDeck && !deck.loopStartedNext) {
        deck.loopStartedNext = true;
        deck.fadingOutForLoop = false;
        deck.prefetchedNext = false;
        deck.trackId = null;
        scheduleLoopAfterGap(deck);
      }
    });
  });

  function syncMusicSchedule(forceStart = false, options = {}) {
    const fromUnmute = Boolean(options && options.fromUnmute);
    const waitUntilFinish = !isSimulationMode();
    const s = activeScene || computeActiveSnapshot();
    const scheduledMood = selectScheduledMood(s);

    const activeTrack = getTrackById(activeDeck.trackId);
    const resumableTrack = getResumableTrack(activeDeck);
    const shouldResumeTrack = Boolean(
      fromUnmute && resumableTrack && (waitUntilFinish || trackMatchesMood(resumableTrack, scheduledMood))
    );

    const isPlayingMatchingMood = Boolean(
      !activeDeck.el.paused && activeTrack && trackMatchesMood(activeTrack, scheduledMood)
    );
    const previewTrack = isPlayingMatchingMood
      ? activeTrack
      : reserveNextTrackForMood(scheduledMood, activeDeck.trackId || lastPlayedTrackId);
    currentScheduledTrack = previewTrack;

    updateNowPlayingUI(shouldResumeTrack ? resumableTrack : currentScheduledTrack);

    if (!soundEnabled || !previewTrack) return;
    if (forceStart) ensureAudio();
    if (!audioCtx) {
      // Hangatkan cache HTTP hanya untuk 1 lagu pembuka setelah katalog tracks.json siap
      if (catalogLoaded) {
        prefetchTrackCache(previewTrack);
      }
      return;
    }

    const standby = activeDeck === deckA ? deckB : deckA;

    if (loopGapTimer !== null) {
      if (!forceStart && (waitUntilFinish || pendingLoopMood === scheduledMood)) {
        if (pendingLoopMood !== scheduledMood) {
          pendingLoopMood = scheduledMood;
          const updatedNext = reserveNextTrackForMood(scheduledMood, lastPlayedTrackId);
          pendingLoopTrackId = updatedNext ? updatedNext.id : null;
          if (updatedNext && !isDataSaverEnabled() && standby.el.paused && !standby.pauseTimer) {
            primeTrackBuffer(standby, updatedNext);
          }
        }
        return;
      }
      clearLoopGap();
    }

    if (
      !fromUnmute &&
      activeDeck.fadingOutForLoop &&
      activeTrack &&
      (waitUntilFinish || (!forceStart && trackMatchesMood(activeTrack, scheduledMood)))
    ) {
      if (
        !trackMatchesMood(activeTrack, scheduledMood) &&
        !isDataSaverEnabled() &&
        standby.el.paused &&
        !standby.pauseTimer
      ) {
        const upcoming = reserveNextTrackForMood(scheduledMood, activeTrack.id);
        if (upcoming) primeTrackBuffer(standby, upcoming);
      }
      return;
    }

    if (shouldResumeTrack) {
      resumeDeck(activeDeck, resumableTrack);
      return;
    }

    if (!activeDeck.el.paused && activeTrack) {
      if (trackMatchesMood(activeTrack, scheduledMood) && !activeDeck.fadingOutForLoop) {
        return;
      }
      if (waitUntilFinish) {
        // Mode LIVE: tunggu lagu aktif selesai; hanya pre-buffer jika sudah masuk jendela prefetch <= 25 detik
        const dur = activeDeck.el.duration;
        const remaining = Number.isFinite(dur) ? dur - activeDeck.el.currentTime : Infinity;
        if (
          remaining <= prefetchLeadSec &&
          !isDataSaverEnabled() &&
          standby.el.paused &&
          !standby.pauseTimer
        ) {
          const upcoming = reserveNextTrackForMood(scheduledMood, activeTrack.id);
          if (upcoming) primeTrackBuffer(standby, upcoming);
        }
        return;
      }
      const nextTrack = consumeNextTrackForMood(scheduledMood, activeTrack.id);
      if (!nextTrack) return;
      const outgoing = activeDeck;
      fadeDeckOut(outgoing, 1.8, true);
      activeDeck = standby;
      startDeckWithTrack(activeDeck, nextTrack, fromUnmute ? 0.35 : 2.4);
      return;
    }

    const nextTrack = consumeNextTrackForMood(scheduledMood, lastPlayedTrackId);
    if (!nextTrack) return;
    const fadeSec = fromUnmute ? 0.35 : 2.6;
    startDeckWithTrack(activeDeck, nextTrack, fadeSec);
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function playTone(freq, dur, type, peakGain, delay = 0, attack = 0.01) {
    if (!soundEnabled || !audioCtx || !sfxGain) return;
    const start = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peakGain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(g).connect(sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  function playSkyChime(midi) {
    if (!soundEnabled || !ensureAudio()) return;
    const f = midiToFreq(midi);
    playTone(f, 0.7, "sine", 0.11, 0, 0.008);
    playTone(f * 2, 0.35, "triangle", 0.035, 0.01, 0.008);
  }

  function playWaterDrop(x) {
    if (!soundEnabled || !ensureAudio() || !sfxGain) return;
    const ratio = clamp(x / Math.max(1, viewW), 0, 0.999);
    const midi = PENTATONIC_MIDI[Math.floor(ratio * 6)] - 12;
    const start = audioCtx.currentTime;
    const f = midiToFreq(midi);
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f * 0.92, start);
    osc.frequency.exponentialRampToValueAtTime(f * 1.18, start + 0.09);

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.11, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.38);

    osc.connect(g).connect(sfxGain);
    osc.start(start);
    osc.stop(start + 0.4);
  }

  function playCelestialChord() {
    if (!soundEnabled || !ensureAudio()) return;
    [65, 69, 72, 76, 79].forEach((m, idx) => {
      playTone(midiToFreq(m), 1.35, "sine", 0.06, idx * 0.055, 0.03);
    });
  }

  function playLanternTone() {
    if (!soundEnabled || !ensureAudio()) return;
    playTone(midiToFreq(65), 0.7, "sine", 0.075, 0, 0.02);
    playTone(midiToFreq(72), 0.85, "sine", 0.065, 0.09, 0.025);
  }

  function playShootingStarSound() {
    if (!soundEnabled || !ensureAudio()) return;
    [79, 81, 84, 89].forEach((m, i) => {
      playTone(midiToFreq(m), 0.36, "sine", 0.045, i * 0.045, 0.006);
    });
  }

  function playPomodoroBell() {
    if (!soundEnabled || !ensureAudio()) return;
    [69, 72, 77].forEach((m, i) => {
      playTone(midiToFreq(m), 1.4, "sine", 0.1, i * 0.14, 0.02);
    });
  }

  function playThunderRumble() {
    if (!soundEnabled || !audioCtx || !programGain || !noiseSource) return;
    const now = audioCtx.currentTime;
    const bufLen = Math.floor(audioCtx.sampleRate * 1.8);
    const buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      ch[i] = last * 3.5;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buf;

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(190, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.7);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);

    src.connect(filter).connect(g).connect(programGain);
    src.start(now);
  }

  function playCatMeow() {
    if (!soundEnabled || !ensureAudio() || !sfxGain) return;
    const now = audioCtx.currentTime;
    if (catAudioBuffers.length > 0) {
      if (activeCatSource && activeCatGain) {
        try {
          activeCatGain.gain.cancelScheduledValues(now);
          activeCatGain.gain.setValueAtTime(Math.max(activeCatGain.gain.value, 0.0001), now);
          activeCatGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
          activeCatSource.stop(now + 0.04);
        } catch {
          // Node sudah berhenti
        }
      }
      const buf = catAudioBuffers[Math.floor(Math.random() * catAudioBuffers.length)];
      const src = audioCtx.createBufferSource();
      const g = audioCtx.createGain();
      src.buffer = buf;
      src.playbackRate.value = 0.98 + Math.random() * 0.05;
      g.gain.setValueAtTime(0.42, now);
      src.connect(g).connect(sfxGain);

      activeCatSource = src;
      activeCatGain = g;
      src.onended = () => {
        if (activeCatSource === src) {
          activeCatSource = null;
          activeCatGain = null;
        }
      };
      src.start(now);
      return;
    }

    decodeCatBuffers(audioCtx);
    playTone(580, 0.18, "triangle", 0.08, 0, 0.015);
  }

  function getSoundIconMarkup(isOn, pct) {
    if (!isOn || pct <= 0) {
      return '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="22" y1="9" x2="16" y2="15" /><line x1="16" y1="9" x2="22" y2="15" />';
    }
    if (pct < 50) {
      return '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.5 8.5a5 5 0 0 1 0 7" />';
    }
    return '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.8 5.8a9 9 0 0 1 0 12.4" />';
  }

  function updateSoundUI() {
    const pct = Math.round(clamp(userVolume, 0, 1) * 100);
    const effectiveOn = soundEnabled && pct > 0;

    if (soundMenuBtn) {
      soundMenuBtn.classList.toggle("is-active", effectiveOn);
      soundMenuBtn.setAttribute(
        "aria-label",
        soundEnabled
          ? `Pengaturan suara: Hidup, volume ${pct}%`
          : "Pengaturan suara: Mati"
      );
    }
    if (soundMenuIcon) {
      soundMenuIcon.innerHTML = getSoundIconMarkup(soundEnabled, pct);
    }
    if (soundBtnLabel) {
      soundBtnLabel.textContent = soundEnabled ? `Suara \u00b7 ${pct}%` : "Suara: Mati";
    }
    if (soundSwitchBtn) {
      soundSwitchBtn.classList.toggle("is-on", soundEnabled);
      soundSwitchBtn.setAttribute("aria-checked", String(soundEnabled));
    }
    if (soundSwitchState) {
      soundSwitchState.textContent = soundEnabled ? "Hidup" : "Mati";
      soundSwitchState.classList.toggle("is-off", !soundEnabled);
    }
    if (volumeSlider) {
      volumeSlider.value = String(pct);
    }
    if (volumeValue) {
      volumeValue.textContent = `${pct}%`;
    }
    if (soundDuckNote) {
      soundDuckNote.hidden = !pomo.awaitingConfirm;
    }
  }

  function setSoundMenuOpen(open) {
    if (!soundDropdown || !soundMenuBtn) return;
    const isOpen = Boolean(open);
    soundDropdown.hidden = !isOpen;
    soundMenuBtn.setAttribute("aria-expanded", String(isOpen));
  }

  function setSoundEnabled(nextEnabled) {
    const targetEnabled = Boolean(nextEnabled);
    if (targetEnabled === soundEnabled) return;

    clearMutePauseTimer();

    if (targetEnabled) {
      if (userVolume <= 0) {
        userVolume = lastNonZeroVolume > 0 ? lastNonZeroVolume : 0.8;
      }
      soundEnabled = true;
      ensureAudio();

      if (audioCtx && reverbSendGain) {
        const now = audioCtx.currentTime;
        const curSend = Math.max(0.0001, reverbSendGain.gain.value);
        reverbSendGain.gain.cancelScheduledValues(now);
        reverbSendGain.gain.setValueAtTime(curSend, now);
        reverbSendGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
      }

      applyUserVolume(true);
      syncAudioAmbience();

      if (audioCtx && dryGateGain) {
        fadeParamDownToUp(dryGateGain.gain, 1.0, 2.2);
        dryGateOpen = audioCtx.state === "running";
      }

      syncMusicSchedule(true, { fromUnmute: true });
    } else {
      soundEnabled = false;
      dryGateOpen = false;
      clearLoopGap();

      if (audioCtx && dryGateGain && reverbSendGain) {
        const now = audioCtx.currentTime;
        const curDry = clamp(dryGateGain.gain.value, 0.0001, 1.0);
        const curSend = clamp(reverbSendGain.gain.value, 0.0001, 1.0);

        reverbSendGain.gain.cancelScheduledValues(now);
        reverbSendGain.gain.setValueAtTime(curSend, now);
        reverbSendGain.gain.linearRampToValueAtTime(0.75, now + 0.12);
        reverbSendGain.gain.linearRampToValueAtTime(0.68, now + 0.28);
        reverbSendGain.gain.linearRampToValueAtTime(0.0001, now + 0.78);

        dryGateGain.gain.cancelScheduledValues(now);
        dryGateGain.gain.setValueAtTime(curDry, now);
        dryGateGain.gain.linearRampToValueAtTime(Math.min(curDry, 0.35), now + 0.25);
        dryGateGain.gain.linearRampToValueAtTime(0.0001, now + 0.68);

        if (sfxGain) {
          const curSfx = clamp(sfxGain.gain.value, 0.0001, 1.0);
          sfxGain.gain.cancelScheduledValues(now);
          sfxGain.gain.setValueAtTime(curSfx, now);
          sfxGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
        }

        mutePauseTimer = setTimeout(() => {
          mutePauseTimer = null;
          if (!soundEnabled) {
            pauseDeckPreservingPosition(deckA);
            pauseDeckPreservingPosition(deckB);
          }
        }, 740);
      } else {
        pauseDeckPreservingPosition(deckA);
        pauseDeckPreservingPosition(deckB);
      }

      if (nowPlayingLine) nowPlayingLine.hidden = true;
    }

    updateSoundUI();
    announce(soundEnabled ? "Suara dan musik dilanjutkan halus" : "Suara dimatikan dengan gema halus");
  }

  function toggleSound() {
    setSoundEnabled(!soundEnabled);
  }

  /* ---------------- Render Kanvas ---------------- */

  function drawSkyAndAtmosphere(s) {
    const grad = ctx.createLinearGradient(0, 0, 0, waterY);
    grad.addColorStop(0, s.top);
    grad.addColorStop(0.54, s.mid);
    grad.addColorStop(1, s.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, waterY + 2);

    // Pendaran atmosfer matahari/bulan di langit
    const glowRgb = hexToRgb(s.glow);
    const glowCenterX = sunGeom.visible ? sunGeom.x : moonGeom.visible ? moonGeom.x : viewW * 0.72;
    const glowCenterY = sunGeom.visible ? sunGeom.y : moonGeom.visible ? moonGeom.y : waterY * 0.35;
    const atm = ctx.createRadialGradient(
      glowCenterX,
      glowCenterY,
      10,
      glowCenterX,
      glowCenterY,
      Math.max(viewW, viewH) * 0.62
    );
    atm.addColorStop(0, rgba(glowRgb, s.glowAlpha));
    atm.addColorStop(1, rgba(glowRgb, 0));
    ctx.fillStyle = atm;
    ctx.fillRect(0, 0, viewW, waterY);

    if (lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(225, 238, 255, ${(lightningAlpha * 0.36).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, waterY);
    }
  }

  function drawStarsAndShootingStars(s) {
    if (s.starAlpha > 0.02) {
      for (const st of stars) {
        const tw = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(sceneClockSec * st.speed + st.phase);
        const alpha = s.starAlpha * st.baseAlpha * tw;
        if (alpha <= 0.02) continue;
        ctx.fillStyle = rgba(st.tint, alpha);
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const sh of shootingStars) {
      const p = sh.life / sh.maxLife;
      const alpha = Math.sin(p * Math.PI);
      const tailLen = 95;
      const speed = Math.hypot(sh.vx, sh.vy) || 1;
      const tx = sh.x - (sh.vx / speed) * tailLen;
      const ty = sh.y - (sh.vy / speed) * tailLen;

      const tail = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
      tail.addColorStop(0, `rgba(255, 245, 214, ${(alpha * 0.92).toFixed(3)})`);
      tail.addColorStop(1, "rgba(255, 245, 214, 0)");

      ctx.strokeStyle = tail;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
  }

  function drawCelestials(s) {
    // Matahari (05:15 - 18:45)
    if (s.sunAlpha > 0.02 && s.hourFloat >= 5.2 && s.hourFloat <= 18.8) {
      const progress = clamp((s.hourFloat - 5.25) / 13.5, 0, 1);
      const sx = viewW * (0.14 + progress * 0.72);
      const arcHeight = Math.sin(progress * Math.PI);
      const sy = waterY * (0.88 - arcHeight * 0.7);
      const r = viewW < 540 ? 20 : 25;

      sunGeom = { visible: true, x: sx, y: sy, r: r + 18 };

      ctx.save();
      ctx.globalAlpha = s.sunAlpha;
      const haloR = r * (3.2 + sunPulse * 1.4);
      const halo = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, haloR);
      halo.addColorStop(0, "rgba(255, 250, 224, 0.92)");
      halo.addColorStop(0.35, "rgba(255, 223, 146, 0.56)");
      halo.addColorStop(1, "rgba(255, 198, 108, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
      ctx.fill();

      const disc = ctx.createRadialGradient(sx - r * 0.22, sy - r * 0.22, 2, sx, sy, r);
      disc.addColorStop(0, "#fffef4");
      disc.addColorStop(0.75, "#ffe49f");
      disc.addColorStop(1, "#f2b95d");
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      sunGeom.visible = false;
    }

    // Bulan sabit (17:45 - 06:15)
    if (s.moonAlpha > 0.02 && (s.hourFloat >= 17.75 || s.hourFloat <= 6.25)) {
      const shifted = s.hourFloat >= 17.75 ? s.hourFloat - 17.75 : s.hourFloat + 6.25;
      const progress = clamp(shifted / 12.5, 0, 1);
      const mx = viewW * (0.16 + progress * 0.68);
      const arcHeight = Math.sin(progress * Math.PI);
      const my = waterY * (0.82 - arcHeight * 0.64);
      const r = viewW < 540 ? 18 : 22;

      moonGeom = { visible: true, x: mx, y: my, r: r + 18 };

      ctx.save();
      ctx.globalAlpha = s.moonAlpha;
      const auraR = r * (2.8 + moonPulse * 1.3);
      const aura = ctx.createRadialGradient(mx, my, r * 0.4, mx, my, auraR);
      aura.addColorStop(0, "rgba(220, 232, 255, 0.36)");
      aura.addColorStop(1, "rgba(220, 232, 255, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(mx, my, auraR, 0, Math.PI * 2);
      ctx.fill();

      if (!drawCelestials.moonCache || drawCelestials.moonRadius !== r) {
        const mCanvas = document.createElement("canvas");
        const box = r * 3;
        mCanvas.width = box;
        mCanvas.height = box;
        const mCtx = mCanvas.getContext("2d");
        const cx = box / 2;
        const cy = box / 2;
        const grad = mCtx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
        grad.addColorStop(0, "#fcfdff");
        grad.addColorStop(1, "#cedcf2");
        mCtx.fillStyle = grad;
        mCtx.beginPath();
        mCtx.arc(cx, cy, r, 0, Math.PI * 2);
        mCtx.fill();
        mCtx.globalCompositeOperation = "destination-out";
        mCtx.beginPath();
        mCtx.arc(cx - r * 0.44, cy - r * 0.24, r * 0.84, 0, Math.PI * 2);
        mCtx.fill();
        drawCelestials.moonCache = mCanvas;
        drawCelestials.moonRadius = r;
      }

      const cachedMoon = drawCelestials.moonCache;
      ctx.drawImage(cachedMoon, mx - cachedMoon.width / 2, my - cachedMoon.height / 2);
      ctx.restore();
    } else {
      moonGeom.visible = false;
    }
  }

  function drawClouds(s) {
    const cloudFactor = clamp(s.cloudPct / 100, 0.1, 1);
    const activeCount = Math.max(2, Math.round(clouds.length * cloudFactor));
    const dayCloud = [245, 240, 232];
    const duskCloud = [180, 148, 146];
    const nightCloud = [28, 40, 58];
    const baseRgb =
      s.daylight > 0.55
        ? dayCloud
        : s.daylight > 0.22
          ? [
              Math.round(lerp(duskCloud[0], dayCloud[0], (s.daylight - 0.22) / 0.33)),
              Math.round(lerp(duskCloud[1], dayCloud[1], (s.daylight - 0.22) / 0.33)),
              Math.round(lerp(duskCloud[2], dayCloud[2], (s.daylight - 0.22) / 0.33)),
            ]
          : [
              Math.round(lerp(nightCloud[0], duskCloud[0], s.daylight / 0.22)),
              Math.round(lerp(nightCloud[1], duskCloud[1], s.daylight / 0.22)),
              Math.round(lerp(nightCloud[2], duskCloud[2], s.daylight / 0.22)),
            ];

    for (let i = 0; i < activeCount; i++) {
      const c = clouds[i];
      const alpha = (0.14 + cloudFactor * 0.26) * c.opacity;
      for (const pf of c.puffs) {
        const px = c.x + pf.ox * c.scale;
        const py = c.y + pf.oy * c.scale;
        const rx = pf.rx * c.scale;
        const ry = pf.ry * c.scale;

        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        g.addColorStop(0, rgba(baseRgb, alpha));
        g.addColorStop(1, rgba(baseRgb, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawLanterns() {
    for (const lt of lanterns) {
      const a = lt.alpha;
      const w = 16 * lt.scale;
      const h = 23 * lt.scale;

      ctx.save();
      ctx.globalAlpha = a;

      // Aura lentera
      const halo = ctx.createRadialGradient(lt.x, lt.y, 2, lt.x, lt.y, w * 2.8);
      halo.addColorStop(0, "rgba(255, 206, 120, 0.48)");
      halo.addColorStop(1, "rgba(255, 168, 76, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lt.x, lt.y, w * 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Badan lentera kertas
      const bodyGrad = ctx.createLinearGradient(lt.x, lt.y - h / 2, lt.x, lt.y + h / 2);
      bodyGrad.addColorStop(0, "#ffd485");
      bodyGrad.addColorStop(0.65, "#f29f46");
      bodyGrad.addColorStop(1, "#a84e24");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(lt.x - w * 0.45, lt.y - h * 0.45);
      ctx.quadraticCurveTo(lt.x, lt.y - h * 0.56, lt.x + w * 0.45, lt.y - h * 0.45);
      ctx.lineTo(lt.x + w * 0.34, lt.y + h * 0.45);
      ctx.lineTo(lt.x - w * 0.34, lt.y + h * 0.45);
      ctx.closePath();
      ctx.fill();

      // Api kecil di dasar lentera
      ctx.fillStyle = "#fff8dc";
      ctx.beginPath();
      ctx.arc(lt.x, lt.y + h * 0.34, 2.2 * lt.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawHillsAndShoreline(s) {
    const farColor = lerpHex("#0b1824", "#455c6e", s.daylight);
    const nearColor = lerpHex("#07121a", "#263b42", s.daylight);

    // Bukit jauh
    ctx.fillStyle = farColor;
    ctx.beginPath();
    ctx.moveTo(0, waterY + 2);
    for (let x = 0; x <= viewW + 40; x += 40) {
      const u = x / viewW;
      const hill =
        Math.sin(u * Math.PI * 2.2 + 0.4) * 16 +
        Math.cos(u * Math.PI * 5.1) * 7 +
        20;
      ctx.lineTo(x, waterY - Math.max(4, hill));
    }
    ctx.lineTo(viewW, waterY + 2);
    ctx.closePath();
    ctx.fill();

    // Siluet daratan tepi danau
    ctx.fillStyle = nearColor;
    ctx.beginPath();
    ctx.moveTo(0, waterY + 2);
    for (let x = 0; x <= viewW + 32; x += 32) {
      const u = x / viewW;
      const ridge =
        Math.sin(u * Math.PI * 3.1 + 1.9) * 8 +
        Math.cos(u * Math.PI * 7.2) * 3.5 +
        9;
      ctx.lineTo(x, waterY - Math.max(2, ridge));
    }
    ctx.lineTo(viewW, waterY + 2);
    ctx.closePath();
    ctx.fill();

    // Lampu tepi kota yang muncul saat senja & malam
    if (s.daylight < 0.42) {
      const nightFactor = clamp((0.42 - s.daylight) / 0.42, 0, 1);
      for (const sl of shorelineLights) {
        const pulse = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(sceneClockSec * 2 + sl.phase);
        const alpha = nightFactor * 0.72 * pulse;
        const lx = sl.u * viewW;
        const ly = waterY + sl.dy;
        ctx.fillStyle =
          sl.warmth > 0.3
            ? `rgba(255, 214, 140, ${alpha.toFixed(3)})`
            : `rgba(190, 224, 240, ${(alpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, sl.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawWater(s) {
    const waterH = viewH - waterY;
    const wTop = lerpHex(s.horizon, "#091820", 0.38);
    const wBot = lerpHex(s.top, "#040b10", 0.52);

    const wGrad = ctx.createLinearGradient(0, waterY, 0, viewH);
    wGrad.addColorStop(0, wTop);
    wGrad.addColorStop(1, wBot);
    ctx.fillStyle = wGrad;
    ctx.fillRect(0, waterY, viewW, waterH);

    // Refleksi matahari/bulan di permukaan air
    const reflSource = sunGeom.visible
      ? { x: sunGeom.x, alpha: s.sunAlpha * 0.34, color: "255, 224, 152", width: 32 }
      : moonGeom.visible
        ? { x: moonGeom.x, alpha: s.moonAlpha * 0.26, color: "212, 228, 255", width: 22 }
        : null;

    if (reflSource && reflSource.alpha > 0.02) {
      const strips = 18;
      for (let i = 0; i < strips; i++) {
        const p = i / strips;
        const sy = waterY + 6 + p * (waterH - 12);
        const wave = Math.sin(sceneClockSec * 1.9 + i * 0.8) * (4 + p * 8);
        const sw = reflSource.width * (0.45 + p * 1.4) * (0.7 + 0.3 * Math.cos(sceneClockSec + i));
        const a = reflSource.alpha * (1 - p * 0.65);
        ctx.fillStyle = `rgba(${reflSource.color}, ${a.toFixed(3)})`;
        ctx.fillRect(reflSource.x - sw / 2 + wave, sy, sw, 2.2);
      }
    }

    // Refleksi lentera di air
    for (const lt of lanterns) {
      const dist = clamp(1 - (waterY - lt.y) / (waterY * 0.9), 0.08, 0.75);
      const wave = Math.sin(sceneClockSec * 2.4 + lt.swayPhase) * 5;
      const ry = waterY + 12 + (waterY - lt.y) * 0.18;
      if (ry > viewH - 6) continue;
      ctx.fillStyle = `rgba(255, 198, 114, ${(lt.alpha * dist * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(lt.x + wave, ry, 10 * lt.scale, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Garis riak ambient horizontal lembut
    const shimmerAlpha = 0.045 + s.daylight * 0.04;
    const lineCount = 14;
    ctx.lineWidth = 1;
    for (let i = 0; i < lineCount; i++) {
      const p = (i + 0.5) / lineCount;
      const y = waterY + p * waterH;
      const xShift = Math.sin(sceneClockSec * (0.7 + s.windFactor * 1.5) + i * 1.7) * 28;
      const x = ((i * 173) % viewW) + xShift;
      const len = 32 + (i % 4) * 22;
      ctx.strokeStyle = `rgba(246, 239, 226, ${(shimmerAlpha * (1 - p * 0.55)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }

    // Riak air interaktif & tetes hujan
    for (const rp of ripples) {
      const progress = rp.r / rp.maxR;
      const alpha = rp.alpha * (1 - progress);
      if (alpha <= 0.01) continue;
      ctx.strokeStyle = rp.isGold
        ? `rgba(236, 204, 134, ${alpha.toFixed(3)})`
        : `rgba(214, 235, 245, ${alpha.toFixed(3)})`;
      ctx.lineWidth = rp.isGold ? 1.6 : 1.1;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPierAndCat(s) {
    const px = catGeom.pierX;
    const py = catGeom.pierY;
    const sc = catGeom.scale;
    const plankColor = lerpHex("#152024", "#3d332a", s.daylight);
    const postColor = lerpHex("#0b1215", "#27201a", s.daylight);

    // Dermaga kayu di sisi kanan
    ctx.save();
    ctx.fillStyle = postColor;
    ctx.fillRect(px - 44 * sc, py + 4, 7 * sc, 28 * sc);
    ctx.fillRect(px + 22 * sc, py + 4, 7 * sc, 24 * sc);

    ctx.fillStyle = plankColor;
    ctx.beginPath();
    ctx.roundRect(px - 56 * sc, py - 2, viewW - (px - 56 * sc) + 12, 9 * sc, 3);
    ctx.fill();

    // Siluet kucing duduk di tepi dermaga
    const cx = catGeom.x;
    const cy = catGeom.y;
    const isHappy = sceneClockSec < catState.happyUntil;
    const bob = isHappy ? Math.sin(sceneClockSec * 14) * 1.4 : 0;

    // Ekor melengkung halus
    const tailWag = Math.sin(catState.tailPhase) * (isHappy ? 9 : 4.5);
    ctx.strokeStyle = "#0a1216";
    ctx.lineWidth = 4.2 * sc;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx + 9 * sc, cy + 16 * sc);
    ctx.quadraticCurveTo(
      cx + 26 * sc,
      cy + 14 * sc + tailWag * 0.4,
      cx + 23 * sc + tailWag * 0.45,
      cy - 1 * sc
    );
    ctx.stroke();

    // Badan duduk
    ctx.fillStyle = "#0a1216";
    ctx.beginPath();
    ctx.ellipse(cx + 1 * sc, cy + 9 * sc + bob * 0.4, 11.5 * sc, 13 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Kepala
    const headX = cx - 2 * sc;
    const headY = cy - 6 * sc + bob;
    ctx.beginPath();
    ctx.arc(headX, headY, 9.2 * sc, 0, Math.PI * 2);
    ctx.fill();

    // Telinga kiri & kanan
    ctx.beginPath();
    ctx.moveTo(headX - 8.5 * sc, headY - 3 * sc);
    ctx.lineTo(headX - 10.5 * sc, headY - 14.5 * sc);
    ctx.lineTo(headX - 1.5 * sc, headY - 8.5 * sc);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(headX + 8.5 * sc, headY - 3 * sc);
    ctx.lineTo(headX + 10.5 * sc, headY - 14.5 * sc);
    ctx.lineTo(headX + 1.5 * sc, headY - 8.5 * sc);
    ctx.closePath();
    ctx.fill();

    // Mata mengikuti pointer pelan + kedipan
    const blinking = sceneClockSec < catState.blinkUntil;
    const lookDx = clamp((pointer.x - headX) / 260, -1.4, 1.4);
    const lookDy = clamp((pointer.y - headY) / 260, -1, 1);

    ctx.strokeStyle = "#f4cf7a";
    ctx.fillStyle = "#f4cf7a";
    ctx.lineWidth = 1.4 * sc;
    if (isHappy) {
      // Mata melengkung senang (^ ^)
      [-3.4, 3.4].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(headX + ox * sc, headY + 0.5 * sc, 2.1 * sc, Math.PI, 0);
        ctx.stroke();
      });
    } else if (blinking) {
      [-3.4, 3.4].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(headX + (ox - 1.8) * sc, headY);
        ctx.lineTo(headX + (ox + 1.8) * sc, headY);
        ctx.stroke();
      });
    } else {
      [-3.4, 3.4].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(headX + ox * sc + lookDx, headY + lookDy, 1.65 * sc, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Gelembung sapaan singkat di atas kucing
    if (catState.bubbleText && sceneClockSec < catState.bubbleUntil) {
      const remain = clamp((catState.bubbleUntil - sceneClockSec) / 0.5, 0, 1);
      ctx.globalAlpha = remain;
      ctx.font = `500 12px "Poppins", sans-serif`;
      const tw = ctx.measureText(catState.bubbleText).width;
      const bw = tw + 20;
      const bh = 26;
      const bx = clamp(cx - bw / 2, 12, viewW - bw - 12);
      const by = cy - 46 * sc;

      ctx.fillStyle = "rgba(10, 22, 27, 0.78)";
      ctx.strokeStyle = "rgba(226, 194, 120, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f6efe2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(catState.bubbleText, bx + bw / 2, by + bh / 2 + 0.5);
    }
    ctx.restore();
  }

  function drawFirefliesAndParticles(s) {
    const moteAlphaBase = s.isNight ? 0.85 : 0.42;
    for (const f of fireflies) {
      const pulse = reducedMotion ? 0.75 : 0.45 + 0.55 * Math.sin(sceneClockSec * 2.3 + f.phase);
      const a = moteAlphaBase * pulse * clamp(1 - s.rainIntensity * 0.75, 0.15, 1);
      const color = f.warm ? "255, 226, 148" : "180, 232, 226";

      const g = ctx.createRadialGradient(f.x, f.y, 0.3, f.x, f.y, f.r * 4);
      g.addColorStop(0, `rgba(${color}, ${a.toFixed(3)})`);
      g.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const sp of sparks) {
      const p = sp.life / sp.maxLife;
      const a = (1 - p) * 0.92;
      ctx.fillStyle = rgba(sp.rgb, a);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRain(s) {
    if (s.rainIntensity <= 0.02 || raindrops.length === 0) return;
    const windX = -(55 + s.rainIntensity * 95 + s.windFactor * 110 + pointer.windBoost * 90);
    const rainColor =
      s.daylight > 0.55 ? "214, 230, 246" : s.daylight > 0.2 ? "222, 206, 202" : "158, 184, 218";

    ctx.lineCap = "round";
    for (const d of raindrops) {
      const slant = (windX * d.len) / Math.max(200, d.speed);
      ctx.strokeStyle = `rgba(${rainColor}, ${d.alpha.toFixed(3)})`;
      ctx.lineWidth = 0.7 + d.depth * (0.45 + s.rainIntensity * 0.5);
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + slant, d.y + d.len);
      ctx.stroke();
    }
  }

  function updateSimulation(dt) {
    const s = activeScene || computeActiveSnapshot();
    sceneClockSec += dt;

    sunPulse = Math.max(0, sunPulse - dt * 1.4);
    moonPulse = Math.max(0, moonPulse - dt * 1.4);
    pointer.windBoost *= Math.pow(0.08, dt);

    // Kilat petir lembut saat badai
    if (!reducedMotion && s.isStorm) {
      if (sceneClockSec >= nextLightningAt) {
        lightningAlpha = 0.85;
        nextLightningAt = sceneClockSec + 4.5 + Math.random() * 6.5;
        playThunderRumble();
      }
      lightningAlpha = Math.max(0, lightningAlpha - dt * 2.8);
    } else {
      lightningAlpha = 0;
    }

    // Ekor & kedipan kucing
    catState.tailPhase += dt * (sceneClockSec < catState.happyUntil ? 5.2 : 1.9);
    if (sceneClockSec >= catState.nextBlinkAt) {
      catState.blinkUntil = sceneClockSec + 0.14;
      catState.nextBlinkAt = sceneClockSec + 3 + Math.random() * 4;
    }

    // Gerak awan
    const cloudDrift = 1 + s.windFactor * 2.2 + Math.abs(pointer.windBoost) * 1.4;
    for (const c of clouds) {
      c.x += (c.speed * cloudDrift + pointer.windBoost * 35) * dt;
      if (c.x > viewW + 180) c.x = -180;
      if (c.x < -190) c.x = viewW + 170;
    }

    // Lentera mengapung ke langit
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const lt = lanterns[i];
      lt.alpha = Math.min(1, lt.alpha + dt * 1.6);
      lt.y -= lt.vy * dt;
      lt.x +=
        (Math.sin(sceneClockSec * 1.3 + lt.swayPhase) * lt.swayAmp +
          s.windFactor * 24 +
          pointer.windBoost * 28) *
        dt;
      if (lt.y < -60) lanterns.splice(i, 1);
    }

    // Bintang jatuh
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const sh = shootingStars[i];
      sh.life += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      if (sh.life >= sh.maxLife) shootingStars.splice(i, 1);
    }

    // Kunang-kunang tertarik perlahan ke kursor atau terpencar saat usapan cepat
    const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
    for (const f of fireflies) {
      f.x += (f.vx + s.windFactor * 14) * dt;
      f.y += (f.vy + Math.sin(sceneClockSec * 1.4 + f.phase) * 7) * dt;

      if (pointer.active) {
        const dx = pointer.x - f.x;
        const dy = pointer.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 12 && dist < 210) {
          if (pointerSpeed > 420) {
            f.x -= (dx / dist) * 58 * dt;
            f.y -= (dy / dist) * 58 * dt;
          } else {
            f.x += (dx / dist) * 24 * dt;
            f.y += (dy / dist) * 24 * dt;
          }
        }
      }

      if (f.x < -20) f.x = viewW + 20;
      if (f.x > viewW + 20) f.x = -20;
      if (f.y < 30) f.y = waterY - 24;
      if (f.y > waterY - 12) f.y = 42;
    }

    // Partikel percikan
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 18 * dt;
      if (sp.life >= sp.maxLife) sparks.splice(i, 1);
    }

    // Riak air
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += rp.speed * dt;
      if (rp.r >= rp.maxR) ripples.splice(i, 1);
    }

    // Tetes hujan menyentuh air memunculkan riak halus
    if (s.rainIntensity > 0.02 && raindrops.length > 0) {
      const windX = -(55 + s.rainIntensity * 95 + s.windFactor * 110 + pointer.windBoost * 90);
      for (const d of raindrops) {
        d.x += windX * d.depth * dt;
        d.y += d.speed * dt;
        if (d.y >= waterY + d.depth * 14) {
          if (Math.random() < 0.22 && ripples.length < 48) {
            ripples.push({
              x: d.x,
              y: waterY + 4 + Math.random() * Math.max(12, (viewH - waterY) * 0.45),
              r: 2,
              maxR: 12 + s.rainIntensity * 14,
              speed: 26 + s.rainIntensity * 18,
              alpha: 0.22 + s.rainIntensity * 0.2,
              isGold: false,
            });
          }
          Object.assign(d, makeRaindrop(false));
        } else if (d.x < -80) {
          Object.assign(d, makeRaindrop(false));
        }
      }
    }

    pointer.vx *= 0.82;
    pointer.vy *= 0.82;
  }

  function renderFrame(dt) {
    if (!activeScene) activeScene = computeActiveSnapshot();
    if (dt > 0) updateSimulation(dt);

    ctx.clearRect(0, 0, viewW, viewH);
    drawSkyAndAtmosphere(activeScene);
    drawStarsAndShootingStars(activeScene);
    drawCelestials(activeScene);
    drawClouds(activeScene);
    drawLanterns();
    drawHillsAndShoreline(activeScene);
    drawWater(activeScene);
    drawPierAndCat(activeScene);
    drawFirefliesAndParticles(activeScene);
    drawRain(activeScene);
  }

  function syncAnimationLoop() {
    const shouldAnimate = !reducedMotion && !document.hidden;
    if (!shouldAnimate) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      renderFrame(0);
      return;
    }

    if (rafId === null) {
      lastFrameNow = performance.now();
      const tick = (now) => {
        const dt = clamp((now - lastFrameNow) / 1000, 0.001, 0.05);
        lastFrameNow = now;
        renderFrame(dt);
        if (!reducedMotion && !document.hidden) {
          rafId = requestAnimationFrame(tick);
        } else {
          rafId = null;
        }
      };
      rafId = requestAnimationFrame(tick);
    }
  }

  /* ---------------- Hit Testing & Event Interaksi ---------------- */

  function isOverCat(x, y) {
    const hitR = 36 * catGeom.scale;
    return Math.hypot(x - catGeom.x, y - catGeom.y) <= hitR;
  }

  function isOverSun(x, y) {
    return sunGeom.visible && Math.hypot(x - sunGeom.x, y - sunGeom.y) <= sunGeom.r;
  }

  function isOverMoon(x, y) {
    return moonGeom.visible && Math.hypot(x - moonGeom.x, y - moonGeom.y) <= moonGeom.r;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (locked) return;
    const x = e.clientX;
    const y = e.clientY;
    pointer.x = x;
    pointer.y = y;
    pointer.lastX = x;
    pointer.lastY = y;
    pointer.active = true;
    pointer.down = true;

    if (isOverCat(x, y)) {
      petCat();
      return;
    }

    if (isOverSun(x, y)) {
      sunPulse = 1;
      spawnSparkBurst(sunGeom.x, sunGeom.y, 16, "#ffe6a3");
      playCelestialChord();
      recordInteraction();
      if (reducedMotion) renderFrame(0);
      return;
    }

    if (isOverMoon(x, y)) {
      moonPulse = 1;
      spawnSparkBurst(moonGeom.x, moonGeom.y, 14, "#dce8ff");
      playCelestialChord();
      recordInteraction();
      if (reducedMotion) renderFrame(0);
      return;
    }

    if (y >= waterY) {
      spawnRipple(x, y, 0.95, true);
      spawnSparkBurst(x, y, 7, "#cfe8f2");
      playWaterDrop(x);
      recordInteraction();
      if (reducedMotion) renderFrame(0);
      return;
    }

    // Ketuk ganda pada langit juga melepaskan lentera di posisi sentuhan
    const now = performance.now();
    const isDoubleTap =
      now - lastTap.time < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 36;
    lastTap = { time: now, x, y };

    if (isDoubleTap) {
      releaseLantern(x, y, true);
    } else {
      triggerSkyChimeAt(x, y, true);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const x = e.clientX;
    const y = e.clientY;
    const dx = x - pointer.lastX;
    const dy = y - pointer.lastY;
    pointer.vx = dx * 32;
    pointer.vy = dy * 32;
    pointer.lastX = x;
    pointer.lastY = y;
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;

    const overInteractive = isOverCat(x, y) || isOverSun(x, y) || isOverMoon(x, y);
    canvas.style.cursor = overInteractive ? "pointer" : "crosshair";

    if (!pointer.down) return;

    const now = performance.now();
    pointer.windBoost = clamp(pointer.windBoost + dx * 0.015, -1.6, 1.6);

    if (y >= waterY) {
      if (now - pointer.lastWakeAt > 65) {
        pointer.lastWakeAt = now;
        spawnRipple(x, y, 0.45, false);
      }
      return;
    }

    if (now - pointer.lastTrailAt > 24 && !reducedMotion) {
      pointer.lastTrailAt = now;
      spawnTrailSpark(x, y, [244, 214, 140]);
    }

    // Usapan cepat di langit memicu bintang jatuh mengikuti arah gerakan
    const dist = Math.hypot(dx, dy);
    if (dist > 28 && y < waterY * 0.65 && now - pointer.lastSwipeStarAt > 600) {
      pointer.lastSwipeStarAt = now;
      const speed = Math.max(260, Math.min(540, dist * 14));
      const ang = Math.atan2(dy, dx);
      launchShootingStar(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed, true);
    }
  });

  function releasePointer() {
    pointer.down = false;
  }

  window.addEventListener("pointerup", releasePointer);
  window.addEventListener("pointercancel", releasePointer);

  /* ---------------- Kontrol UI, Lokasi, Pomodoro & Pintasan Keyboard ---------------- */

  if (soundMenuBtn) {
    soundMenuBtn.addEventListener("click", () => {
      setSoundMenuOpen(soundDropdown ? soundDropdown.hidden : false);
    });
  }

  document.addEventListener("pointerdown", (e) => {
    if (
      soundDropdown &&
      !soundDropdown.hidden &&
      soundControl &&
      e.target instanceof Node &&
      !soundControl.contains(e.target)
    ) {
      setSoundMenuOpen(false);
    }
  });

  if (soundSwitchBtn) {
    soundSwitchBtn.addEventListener("click", toggleSound);
  }

  if (volumeSlider) {
    volumeSlider.addEventListener("input", (e) => {
      const nextPct = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
      userVolume = nextPct / 100;
      if (userVolume > 0) {
        lastNonZeroVolume = userVolume;
      }
      if (!soundEnabled && userVolume > 0) {
        setSoundEnabled(true);
        return;
      }
      applyUserVolume(false);
      updateSoundUI();
    });
  }

  if (locQuickToggle) {
    locQuickToggle.addEventListener("click", () => {
      setActiveLocation(env.activeLocationId === "karawang" ? "jebres" : "karawang");
    });
  }

  locBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveLocation(btn.dataset.location);
    });
  });

  function formatClockMMSS(totalSec) {
    const safe = Math.max(0, Math.round(totalSec));
    const mm = String(Math.floor(safe / 60)).padStart(2, "0");
    const ss = String(safe % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function renderPomodoroUI() {
    const timeStr = formatClockMMSS(pomo.remainingSec);
    const total = POMO_DURATIONS[pomo.phase] || POMO_DURATIONS.focus;
    const pct = clamp(((total - pomo.remainingSec) / total) * 100, 0, 100);

    if (pomoClockEl) pomoClockEl.textContent = timeStr;
    if (pomoMiniTimeEl) pomoMiniTimeEl.textContent = timeStr;
    if (pomoMiniPhaseEl) {
      pomoMiniPhaseEl.textContent = pomo.phase === "long" ? "Panjang" : POMO_LABELS[pomo.phase];
    }
    if (pomoCycleLabel) {
      pomoCycleLabel.textContent = `Sesi #${pomo.completedFocusCount + 1}`;
    }
    if (pomoProgressFill) {
      pomoProgressFill.style.width = `${pct.toFixed(1)}%`;
    }
    if (pomoStartBtn) {
      pomoStartBtn.textContent = pomo.running
        ? "Jeda"
        : pomo.remainingSec < total
          ? "Lanjut"
          : "Mulai";
    }
    if (pomoToggleBtn) {
      pomoToggleBtn.classList.toggle("is-running", pomo.running);
    }

    pomoModeBtns.forEach((btn) => {
      const active = btn.dataset.phase === pomo.phase;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (pomoMiniPill && pomoPanel) {
      const showMini =
        pomoPanel.hidden && (pomo.running || pomo.hasStarted || pomo.remainingSec < total);
      pomoMiniPill.hidden = !showMini;
    }

    document.title = pomo.running
      ? `${timeStr} · ${POMO_LABELS[pomo.phase]} — Piscok`
      : "Piscok — Live Interactive Scene";
  }

  function openPomoDoneModal(finishedPhase, nextPhase) {
    pomo.awaitingConfirm = true;
    applyProgramDucking(true);
    setSoundMenuOpen(false);
    updateSoundUI();

    const finishedLabel = POMO_LABELS[finishedPhase] || "Fokus";
    const nextLabel = POMO_LABELS[nextPhase] || "Fokus";

    if (pomoDoneKicker) pomoDoneKicker.textContent = "POMODORO SELESAI";
    if (pomoDoneTitle) pomoDoneTitle.textContent = `Sesi ${finishedLabel} Selesai`;
    if (pomoDoneMessage) {
      pomoDoneMessage.textContent =
        finishedPhase === "focus"
          ? "Waktunya rehat sejenak. Volume lagu & suara hujan diturunkan ke 25% sampai kamu menekan konfirmasi."
          : "Waktu istirahat telah usai. Volume lagu & suara hujan diturunkan ke 25% sampai kamu menekan konfirmasi.";
    }
    if (pomoDoneNext) {
      pomoDoneNext.textContent = `Berikutnya: ${nextLabel} (${formatClockMMSS(POMO_DURATIONS[nextPhase])})`;
    }
    if (pomoConfirmStartBtn) {
      pomoConfirmStartBtn.textContent = "Konfirmasi & Mulai";
    }
    if (pomoDoneModal) {
      pomoDoneModal.hidden = false;
    }
    if (pomoConfirmBtn) {
      pomoConfirmBtn.focus();
    }
  }

  function confirmPomoDone(startNext = false) {
    pomo.awaitingConfirm = false;
    applyProgramDucking(false);
    if (pomoDoneModal) {
      pomoDoneModal.hidden = true;
    }
    updateSoundUI();
    if (startNext && !pomo.running) {
      togglePomodoroStart();
    }
    announce("Konfirmasi diterima. Volume musik dan hujan kembali normal.");
  }

  function setPomoPanelOpen(open) {
    if (!pomoPanel || !pomoToggleBtn) return;
    pomoPanel.hidden = !open;
    pomoToggleBtn.setAttribute("aria-expanded", String(open));
    if (open && envDrawer && !envDrawer.hidden) {
      envDrawer.hidden = true;
      drawerToggleBtn.setAttribute("aria-expanded", "false");
    }
    renderPomodoroUI();
  }

  function setPomodoroPhase(nextPhase) {
    if (!POMO_DURATIONS[nextPhase]) return;
    if (pomo.awaitingConfirm) confirmPomoDone(false);
    pomo.phase = nextPhase;
    pomo.running = false;
    pomo.hasStarted = false;
    pomo.remainingSec = POMO_DURATIONS[nextPhase];
    renderPomodoroUI();
  }

  function togglePomodoroStart() {
    if (pomo.running) {
      pomo.remainingSec = Math.max(0, Math.ceil((pomo.endTimeMs - Date.now()) / 1000));
      pomo.running = false;
    } else {
      if (pomo.awaitingConfirm) confirmPomoDone(false);
      pomo.running = true;
      pomo.hasStarted = true;
      pomo.endTimeMs = Date.now() + pomo.remainingSec * 1000;
    }
    renderPomodoroUI();
  }

  function resetPomodoro() {
    if (pomo.awaitingConfirm) confirmPomoDone(false);
    pomo.running = false;
    pomo.hasStarted = false;
    pomo.remainingSec = POMO_DURATIONS[pomo.phase];
    renderPomodoroUI();
  }

  function advancePomodoroPhase(completed = false) {
    if (completed && pomo.phase === "focus") {
      pomo.completedFocusCount++;
    }
    let nextPhase = "focus";
    if (pomo.phase === "focus") {
      nextPhase =
        pomo.completedFocusCount > 0 && pomo.completedFocusCount % 4 === 0 ? "long" : "short";
    }
    pomo.phase = nextPhase;
    pomo.running = false;
    pomo.hasStarted = false;
    pomo.remainingSec = POMO_DURATIONS[nextPhase];
    renderPomodoroUI();
  }

  function tickPomodoro() {
    if (!pomo.running) return;
    const nextRemaining = Math.max(0, Math.ceil((pomo.endTimeMs - Date.now()) / 1000));
    if (nextRemaining !== pomo.remainingSec) {
      pomo.remainingSec = nextRemaining;
      renderPomodoroUI();
    }
    if (nextRemaining <= 0) {
      const finishedPhase = pomo.phase;
      advancePomodoroPhase(true);
      openPomoDoneModal(finishedPhase, pomo.phase);
      playPomodoroBell();
      releaseLantern(viewW * 0.5, waterY - 24, false, false);
      if (window.PiscokLogger) {
        window.PiscokLogger.track("pomo_done", {
          extra: `Selesai ${POMO_LABELS[finishedPhase] || finishedPhase} · Total Fokus ${pomo.completedFocusCount}`,
        });
      }
      announce(`${POMO_LABELS[finishedPhase]} selesai. Volume diturunkan ke 25% hingga dikonfirmasi.`);
    }
  }

  if (pomoToggleBtn) {
    pomoToggleBtn.addEventListener("click", () => {
      setPomoPanelOpen(pomoPanel ? pomoPanel.hidden : false);
    });
  }

  if (pomoMiniPill) {
    pomoMiniPill.addEventListener("click", () => {
      if (isZen) setZenMode(false);
      setPomoPanelOpen(true);
    });
  }

  pomoModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setPomodoroPhase(btn.dataset.phase);
    });
  });

  if (pomoStartBtn) pomoStartBtn.addEventListener("click", togglePomodoroStart);
  if (pomoResetBtn) pomoResetBtn.addEventListener("click", resetPomodoro);
  if (pomoSkipBtn) {
    pomoSkipBtn.addEventListener("click", () => advancePomodoroPhase(false));
  }
  if (pomoConfirmBtn) {
    pomoConfirmBtn.addEventListener("click", () => confirmPomoDone(false));
  }
  if (pomoConfirmStartBtn) {
    pomoConfirmStartBtn.addEventListener("click", () => confirmPomoDone(true));
  }

  function setZenMode(nextZen) {
    isZen = nextZen;
    document.body.classList.toggle("is-zen", isZen);
    zenToggleBtn.setAttribute("aria-pressed", String(isZen));
    zenToggleBtn.classList.toggle("is-active", isZen);
    zenToggleBtn.setAttribute(
      "aria-label",
      isZen ? "Tampilkan antarmuka kembali" : "Sembunyikan antarmuka"
    );
    const txt = zenToggleBtn.querySelector(".hud-pill-text");
    if (txt) txt.textContent = isZen ? "Tampilkan" : "Zen";
    if (isZen) {
      setSoundMenuOpen(false);
    }
    if (isZen && !envDrawer.hidden) {
      envDrawer.hidden = true;
      drawerToggleBtn.setAttribute("aria-expanded", "false");
    }
    if (isZen && pomoPanel && !pomoPanel.hidden) {
      setPomoPanelOpen(false);
    }
  }

  zenToggleBtn.addEventListener("click", () => setZenMode(!isZen));

  lanternBtn.addEventListener("click", () => {
    releaseLantern(undefined, undefined, true);
  });

  starBtn.addEventListener("click", () => {
    launchShootingStar(undefined, undefined, undefined, undefined, true);
  });

  catBtn.addEventListener("click", petCat);

  drawerToggleBtn.addEventListener("click", () => {
    const nextOpen = envDrawer.hidden;
    envDrawer.hidden = !nextOpen;
    drawerToggleBtn.setAttribute("aria-expanded", String(nextOpen));
    if (nextOpen && pomoPanel && !pomoPanel.hidden) {
      setPomoPanelOpen(false);
    }
  });

  liveResetBtn.addEventListener("click", () => {
    env.isLiveTime = true;
    const clk = getLocationClock();
    env.simQuarter = clk.hours * 4 + Math.floor(clk.minutes / 15);
    timeSlider.value = String(env.simQuarter);
    syncEnvironmentUI();
  });

  timeSlider.addEventListener("input", (e) => {
    env.isLiveTime = false;
    env.simQuarter = clamp(parseInt(e.target.value, 10) || 0, 0, 95);
    syncEnvironmentUI();
  });

  function setWeatherPreset(preset) {
    env.weatherPreset = WEATHER_PRESETS.includes(preset) ? preset : "live";
    presetBtns.forEach((btn) => {
      const active = btn.dataset.weather === env.weatherPreset;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    syncEnvironmentUI();
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setWeatherPreset(btn.dataset.weather);
    });
  });

  windSlider.addEventListener("input", (e) => {
    env.windOverride = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
    syncEnvironmentUI();
  });

  document.addEventListener("keydown", (e) => {
    if (locked) return;

    if (e.key === "Escape") {
      if (pomoDoneModal && !pomoDoneModal.hidden) {
        confirmPomoDone(false);
        return;
      }
      if (soundDropdown && !soundDropdown.hidden) {
        setSoundMenuOpen(false);
        if (soundMenuBtn) soundMenuBtn.focus();
        return;
      }
      if (isZen) setZenMode(false);
      else if (pomoPanel && !pomoPanel.hidden) {
        setPomoPanelOpen(false);
      } else if (!envDrawer.hidden) {
        envDrawer.hidden = true;
        drawerToggleBtn.setAttribute("aria-expanded", "false");
      }
      return;
    }

    if (e.target instanceof Element && e.target.matches("input, textarea, select")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const key = e.key.toLowerCase();
    if (key === "m") {
      toggleSound();
      return;
    }

    if (pomoDoneModal && !pomoDoneModal.hidden) return;

    if (key in KEY_CHIME_MAP) {
      const idx = KEY_CHIME_MAP[key];
      const x = viewW * (0.12 + (idx / 7) * 0.76);
      const y = viewH * (0.3 + Math.sin(idx * 0.9) * 0.12);
      triggerSkyChimeAt(x, y, true);
      return;
    }

    if (key === "l") {
      releaseLantern(undefined, undefined, true);
    } else if (key === "c") {
      petCat();
    } else if (key === "r") {
      const nextIdx = (WEATHER_PRESETS.indexOf(env.weatherPreset) + 1) % WEATHER_PRESETS.length;
      setWeatherPreset(WEATHER_PRESETS[nextIdx]);
    } else if (key === "h") {
      setZenMode(!isZen);
    } else if (e.code === "Space") {
      if (e.target instanceof Element && e.target.closest("button, a")) return;
      e.preventDefault();
      launchShootingStar(undefined, undefined, undefined, undefined, true);
    }
  });

  /* ---------------- Gerbang PIN ---------------- */

  function hidePinError() {
    if (pinError) pinError.classList.remove("show");
  }

  function shakePinCard() {
    if (!pinCard) return;
    pinCard.classList.remove("shake");
    void pinCard.offsetWidth;
    pinCard.classList.add("shake");
    setTimeout(() => pinCard.classList.remove("shake"), 460);
  }

  function resetPin() {
    pinBoxes.forEach((b) => (b.value = ""));
    const first = pinBoxes[0];
    if (first && locked) first.focus();
  }

  function unlockGate() {
    hidePinError();
    locked = false;
    document.body.classList.remove("is-locked");
    lockedSections.forEach((el) => {
      if (el) el.removeAttribute("inert");
    });

    if (pinGate) {
      pinGate.classList.add("is-leaving");
      if (reducedMotion) {
        pinGate.hidden = true;
      } else {
        setTimeout(() => {
          pinGate.hidden = true;
        }, 420);
      }
    }

    if (soundEnabled) {
      ensureAudio();
      syncAudioAmbience();
      syncMusicSchedule(true);
    }

    releaseLantern(viewW * 0.5, waterY - 24, false, false);

    if (window.location.hash === "#pomodoro") {
      setPomoPanelOpen(true);
    }

    if (window.PiscokLogger) {
      window.PiscokLogger.track("pin_unlocked", {}, { oncePerSession: true });
    }

    announce("Akses terbuka. Selamat datang di Piscok.");
  }

  function cekPassword() {
    if (!locked || pinBoxes.length === 0) return;
    const pinMasuk = pinBoxes.map((b) => b.value).join("");
    if (pinMasuk.length !== 4) return;

    if (pinMasuk === PW) {
      unlockGate();
    } else {
      if (pinError) pinError.classList.add("show");
      shakePinCard();
      setTimeout(resetPin, 430);
    }
  }

  if (pinContainer) {
    pinContainer.addEventListener("input", (e) => {
      const input = e.target.closest(".pin-box");
      if (!input) return;

      hidePinError();
      const digits = input.value.replace(/[^0-9]/g, "");
      const index = pinBoxes.indexOf(input);

      if (digits.length > 1) {
        // Tempel 4 digit sekaligus
        for (let i = 0; i < digits.length && index + i < pinBoxes.length; i++) {
          pinBoxes[index + i].value = digits[i];
        }
        const last = Math.min(index + digits.length, pinBoxes.length - 1);
        pinBoxes[last].focus();
        if (pinBoxes.every((b) => b.value)) cekPassword();
        return;
      }

      input.value = digits;
      if (digits !== "" && index < pinBoxes.length - 1) {
        pinBoxes[index + 1].focus();
      }
      if (pinBoxes.every((b) => b.value)) cekPassword();
    });

    pinContainer.addEventListener("keydown", (e) => {
      const input = e.target.closest(".pin-box");
      if (!input) return;
      const index = pinBoxes.indexOf(input);

      if (e.key === "Backspace" && input.value === "" && index > 0) {
        pinBoxes[index - 1].focus();
      }
      if (e.key === "Enter") {
        cekPassword();
      }
    });
  }

  /* ---------------- Siklus Hidup Halaman & Autoplay Gesture Unlock ---------------- */

  const AUDIO_UNLOCK_EVENTS = ["pointerdown", "pointerup", "touchend", "click", "keydown", "input"];
  let audioUnlockAttached = false;

  function attachAudioUnlockListeners() {
    if (audioUnlockAttached) return;
    audioUnlockAttached = true;
    AUDIO_UNLOCK_EVENTS.forEach((evt) => {
      window.addEventListener(evt, unlockAudioFromGesture, { capture: true, passive: true });
    });
  }

  function detachAudioUnlockListeners() {
    if (!audioUnlockAttached) return;
    audioUnlockAttached = false;
    AUDIO_UNLOCK_EVENTS.forEach((evt) => {
      window.removeEventListener(evt, unlockAudioFromGesture, true);
    });
  }

  function maybeFinishAudioUnlock() {
    if (
      audioCtx &&
      audioCtx.state === "running" &&
      activeDeck &&
      activeDeck.playConfirmed &&
      !activeDeck.el.paused
    ) {
      detachAudioUnlockListeners();
    }
  }

  function unlockAudioFromGesture() {
    if (!soundEnabled) return;
    ensureAudio();
    syncAudioAmbience();
    syncMusicSchedule(false);
    ensureAudibleActiveDeck();
    maybeFinishAudioUnlock();
  }

  attachAudioUnlockListeners();

  window.addEventListener("hashchange", () => {
    if (!locked && window.location.hash === "#pomodoro") {
      setPomoPanelOpen(true);
    }
  });

  window.addEventListener("resize", () => {
    updateLayoutGeometry();
    renderFrame(0);
  });

  document.addEventListener("visibilitychange", () => {
    // Jangan suspensi AudioContext saat pindah tab agar musik & Pomodoro terus berjalan
    if (!document.hidden && soundEnabled && audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    syncAudioAmbience();
    syncAnimationLoop();
  });

  motionQuery.addEventListener("change", (e) => {
    reducedMotion = e.matches;
    syncAnimationLoop();
  });

  // Inisialisasi awal
  applyTrackCatalog(FALLBACK_TRACK_CATALOG);
  updateLayoutGeometry();
  const initialClk = getLocationClock();
  env.simQuarter = initialClk.hours * 4 + Math.floor(initialClk.minutes / 15);
  timeSlider.value = String(env.simQuarter);
  updateSoundUI();
  renderPomodoroUI();
  syncEnvironmentUI();
  if (window.PiscokLogger) {
    window.PiscokLogger.setContextProvider(() => {
      const snap = activeScene || computeActiveSnapshot();
      const loc = getActiveLocation();
      const activeTrack =
        activeDeck && !activeDeck.el.paused ? getTrackById(activeDeck.trackId) : null;
      const trackObj = activeTrack || currentScheduledTrack;
      const modeText = isSimulationMode() ? "Simulasi" : "LIVE";
      const soundText = soundEnabled ? `ON ${Math.round(clamp(userVolume, 0, 1) * 100)}%` : "Mati";
      const gateText = locked ? "PIN Terkunci" : "Terbuka";
      return {
        locationPreset: loc ? loc.city : "",
        mood: selectScheduledMood(snap),
        track: trackObj ? trackObj.title : "",
        extra: `${gateText} · ${modeText} · Suara ${soundText} · Pomo ${pomo.completedFocusCount}`,
      };
    });
  }
  preloadCatBytes();
  loadTrackCatalog();
  syncAnimationLoop();

  setTimeout(() => {
    if (locked && pinBoxes[0]) pinBoxes[0].focus();
  }, 120);

  refreshAllLocationsWeather();
  setInterval(tickPomodoro, 250);

  setInterval(() => {
    if (env.isLiveTime) syncEnvironmentUI();
  }, 1000);

  setInterval(() => {
    refreshAllLocationsWeather();
  }, WEATHER_REFRESH_MS);
})();
