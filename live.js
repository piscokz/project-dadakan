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
  const YT_SEARCH_ENDPOINT =
    (typeof window.PISCOK_SEARCH_ENDPOINT === "string" && window.PISCOK_SEARCH_ENDPOINT.trim()) ||
    "https://piscok-notify.fariyd001.workers.dev/search";
  const YT_CACHE_PREFIX = "piscok_yt_search_v1:";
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
  const mixRainSlider = document.getElementById("mixRainSlider");
  const mixRainValue = document.getElementById("mixRainValue");
  const mixWindSlider = document.getElementById("mixWindSlider");
  const mixWindValue = document.getElementById("mixWindValue");
  const mixCricketsSlider = document.getElementById("mixCricketsSlider");
  const mixCricketsValue = document.getElementById("mixCricketsValue");
  const mixFireSlider = document.getElementById("mixFireSlider");
  const mixFireValue = document.getElementById("mixFireValue");
  const ambientPresetBtns = Array.from(document.querySelectorAll(".ambient-preset-btn"));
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

  const musicSearchToggleBtn = document.getElementById("musicSearchToggleBtn");
  const musicSearchPanel = document.getElementById("musicSearchPanel");
  const musicSearchCloseBtn = document.getElementById("musicSearchCloseBtn");
  const musicAutoBtn = document.getElementById("musicAutoBtn");
  const ytSearchForm = document.getElementById("ytSearchForm");
  const ytSearchInput = document.getElementById("ytSearchInput");
  const ytSearchSubmitBtn = document.getElementById("ytSearchSubmitBtn");
  const ytSearchStatus = document.getElementById("ytSearchStatus");
  const localSearchSection = document.getElementById("localSearchSection");
  const localSearchResults = document.getElementById("localSearchResults");
  const ytSearchSection = document.getElementById("ytSearchSection");
  const ytSearchResults = document.getElementById("ytSearchResults");
  const ytMiniCard = document.getElementById("ytMiniCard");
  const ytPlayerMount = document.getElementById("ytPlayerMount");
  const ytMiniBadge = document.getElementById("ytMiniBadge");
  const ytMiniTitle = document.getElementById("ytMiniTitle");
  const ytMiniChannel = document.getElementById("ytMiniChannel");
  const ytPlayPauseBtn = document.getElementById("ytPlayPauseBtn");
  const ytReturnAutoBtn = document.getElementById("ytReturnAutoBtn");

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
  let catGeom = {
    x: 0,
    y: 0,
    pierLeft: 0,
    pierRight: 0,
    pierX: 0,
    pierY: 0,
    catMinX: 0,
    catMaxX: 0,
    shelterX: 0,
    fireX: 0,
    scale: 1,
  };

  // Entitas visual
  let stars = [];
  let clouds = [];
  let fireflies = [];
  let raindrops = [];
  let ripples = [];
  let sparks = [];
  let catParticles = [];
  let lanterns = [];
  let shootingStars = [];
  let shorelineLights = [];
  let sunPulse = 0;
  let moonPulse = 0;
  let lightningAlpha = 0;
  let nextLightningAt = 0;

  const catState = {
    mode: "sit",
    x: 0,
    targetX: 0,
    facing: -1,
    walkPhase: 0,
    sleepPhase: 0,
    happyUntil: 0,
    stretchUntil: 0,
    nextDecisionAt: 6.5,
    nextZzzAt: 0,
    nextEmberAt: 0,
    earTwitchUntil: 0,
    nextEarTwitchAt: 4.5,
    tailPhase: 0,
    nextBlinkAt: 2.5,
    blinkUntil: 0,
    bubbleText: "",
    bubbleUntil: 0,
    petCount: 0,
    lastInteractAt: 0,
    lastPurrAt: -10,
    strokeAccum: 0,
    userCalledTarget: false,
    initialized: false,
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
  const AMBIENT_STORAGE_KEY = "piscok_ambient_mixer_v1";
  const AMBIENT_PRESETS = {
    auto: { rain: null, wind: null, crickets: 0, fire: 0 },
    cozyRain: { rain: 0.58, wind: 0.22, crickets: 0, fire: 0.48 },
    calmNight: { rain: 0, wind: 0.24, crickets: 0.58, fire: 0.26 },
  };
  const ambientMixer = {
    rain: null,
    wind: null,
    crickets: 0,
    fire: 0,
  };
  let audioCtx = null;
  let programGain = null;
  let volumeGain = null;
  let dryGateGain = null;
  let dryGateOpen = false;
  let reverbSendGain = null;
  let reverbConvolver = null;
  let reverbWetGain = null;
  let echoDelayNode = null;
  let echoFilterNode = null;
  let echoFeedbackNode = null;
  let reverbConnected = false;
  let reverbDisconnectTimer = null;
  let sfxGain = null;
  let mutePauseTimer = null;
  let musicMasterGain = null;
  let noiseBuffer = null;
  let noiseSource = null;
  let noiseStarted = false;
  let noiseStopTimer = null;
  let rainFilter = null;
  let rainGain = null;
  let rainConnected = false;
  let windFilter = null;
  let windGain = null;
  let windConnected = false;
  let rainDetailFilter = null;
  let rainDetailGain = null;
  let rainDetailConnected = false;
  let cricketsBuffer = null;
  let cricketsSource = null;
  let cricketsStarted = false;
  let cricketsConnected = false;
  let cricketsStopTimer = null;
  let cricketsFilter = null;
  let cricketsGain = null;
  let fireBuffer = null;
  let fireSource = null;
  let fireStarted = false;
  let fireConnected = false;
  let fireStopTimer = null;
  let fireFilter = null;
  let fireGain = null;
  let lastAmbientApplied = null;
  let mediaSessionReady = false;
  let lastMediaSessionKey = "";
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
  let manualCatalogTrackId = null;

  const ytState = {
    active: false,
    playing: false,
    ready: false,
    track: null,
    player: null,
    apiPromise: null,
    lastResults: [],
    searchAbort: null,
    memCache: new Map(),
  };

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
      updateAmbientMixerUI();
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

    const catScale = viewW < 480 ? 0.86 : 1;
    const pierWidth = clamp(viewW * (viewW < 640 ? 0.44 : 0.32), 156, 332);
    const pierLeft = Math.round(viewW - pierWidth);
    const pierRight = viewW + 12;
    const pierX = Math.round(pierLeft + 56 * catScale);
    const pierY = waterY + 8;
    const shelterX = Math.round(viewW - clamp(48 * catScale, 34, 52));
    const fireX = Math.round(clamp(pierLeft + 34 * catScale, pierLeft + 24, shelterX - 78 * catScale));
    const catMinX = Math.round(pierLeft + 26 * catScale);
    const catMaxX = Math.round(Math.max(catMinX + 24, shelterX - 2 * catScale));

    if (!catState.initialized) {
      catState.x = Math.round(clamp(pierLeft + pierWidth * 0.48, catMinX, catMaxX));
      catState.targetX = catState.x;
      catState.initialized = true;
    } else {
      catState.x = clamp(catState.x, catMinX, catMaxX);
      catState.targetX = clamp(catState.targetX, catMinX, catMaxX);
    }

    catGeom = {
      pierLeft,
      pierRight,
      pierX,
      pierY,
      catMinX,
      catMaxX,
      shelterX,
      fireX,
      x: catState.x,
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

  function spawnCatHeart(x, y, count = 1) {
    const n = reducedMotion ? 1 : count;
    for (let i = 0; i < n; i++) {
      const spreadX = (Math.random() - 0.5) * 20;
      catParticles.push({
        type: "heart",
        x: x + spreadX,
        y: y - 4 - Math.random() * 10,
        vx: (Math.random() - 0.5) * 14,
        vy: -(22 + Math.random() * 16),
        swayPhase: Math.random() * Math.PI * 2,
        size: 4.5 + Math.random() * 2.4,
        life: 0,
        maxLife: 1.15 + Math.random() * 0.45,
        warmGold: i % 2 === 1,
      });
    }
    if (catParticles.length > 44) catParticles.splice(0, catParticles.length - 44);
  }

  function spawnCatZzz(x, y) {
    if (reducedMotion) return;
    catParticles.push({
      type: "zzz",
      x: x + (Math.random() - 0.5) * 6,
      y: y - 6,
      vx: 7 + Math.random() * 6,
      vy: -(14 + Math.random() * 7),
      swayPhase: Math.random() * Math.PI * 2,
      size: 9 + Math.random() * 3,
      life: 0,
      maxLife: 1.9 + Math.random() * 0.5,
      warmGold: true,
    });
    if (catParticles.length > 44) catParticles.splice(0, catParticles.length - 44);
  }

  function spawnFireEmber(x, y) {
    if (reducedMotion) return;
    catParticles.push({
      type: "ember",
      x: x + (Math.random() - 0.5) * 12,
      y: y - 4,
      vx: (Math.random() - 0.5) * 14,
      vy: -(20 + Math.random() * 24),
      swayPhase: Math.random() * Math.PI * 2,
      size: 1.3 + Math.random() * 1.4,
      life: 0,
      maxLife: 0.9 + Math.random() * 0.65,
      warmGold: Math.random() > 0.4,
    });
    if (catParticles.length > 44) catParticles.splice(0, catParticles.length - 44);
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

  function petCat(options = {}) {
    const silentMeow = Boolean(options && options.silentMeow);
    const s = activeScene || computeActiveSnapshot();
    const loc = getActiveLocation();
    const wasSleeping = catState.mode === "sleep";
    const isSheltered = s.rainIntensity > 0.25 || s.isStorm;

    catState.happyUntil = sceneClockSec + 2.8;
    catState.lastInteractAt = sceneClockSec;
    catState.userCalledTarget = false;
    catState.targetX = catState.x;
    catState.petCount++;

    if (wasSleeping) {
      catState.mode = "stretch";
      catState.stretchUntil = sceneClockSec + 1.35;
    } else if (isSheltered) {
      catState.mode = "shelter";
    } else {
      catState.mode = "sit";
    }
    catState.nextDecisionAt = sceneClockSec + 7 + Math.random() * 5;

    const phrases = wasSleeping
      ? ["ngantuk... purr~", "hmm~ elus lagi", "meong... hangat~"]
      : s.isStorm
        ? ["petir! berteduh dulu~", "merapat sini~", "meong!"]
        : isSheltered
          ? ["berteduh sambil dengar hujan~", "gerimisnya syahdu...", "purr~"]
          : ambientMixer.fire > 0.1
            ? ["hangatnya api unggun~", "purr~ nyaman banget", "sini duduk bareng~"]
            : isZen
              ? ["tenang sekali...", "purr~", "istirahat dulu ya"]
              : s.isNight
                ? [`malam, ${loc.shortCity}`, "bintangnya terang", "purr~ meong"]
                : ["anginnya sepoi", "langitnya tenang", "purr~ meong"];

    catState.bubbleText = phrases[catState.petCount % phrases.length];
    catState.bubbleUntil = sceneClockSec + 2.8;

    spawnCatHeart(catGeom.x, catGeom.y - 14 * catGeom.scale, 4);
    spawnSparkBurst(catGeom.x, catGeom.y - 16 * catGeom.scale, 8, "#f7d486");
    playCatPurr();
    if (!silentMeow) {
      playCatMeow();
    }
    recordInteraction();
    announce(`Kucing di dermaga menyapa: ${catState.bubbleText}`);
    if (reducedMotion) renderFrame(0);
  }

  function strokeCat(x, y, dist) {
    catState.strokeAccum += dist;
    catState.happyUntil = Math.max(catState.happyUntil, sceneClockSec + 1.9);
    catState.lastInteractAt = sceneClockSec;
    if (catState.mode === "sleep" || catState.mode === "walk") {
      catState.targetX = catState.x;
      catState.userCalledTarget = false;
      const s = activeScene || computeActiveSnapshot();
      catState.mode = s.rainIntensity > 0.25 || s.isStorm ? "shelter" : "sit";
    }
    if (catState.strokeAccum >= 22) {
      catState.strokeAccum = 0;
      spawnCatHeart(x, y - 6, 1);
      if (sceneClockSec - catState.lastPurrAt >= 1.35) {
        playCatPurr();
        catState.bubbleText = catState.petCount % 2 === 0 ? "purr~ nyaman..." : "elus terus~";
        catState.bubbleUntil = sceneClockSec + 2.0;
      }
      if (reducedMotion) renderFrame(0);
    }
  }

  function callCatToPier(targetX) {
    const s = activeScene || computeActiveSnapshot();
    const clampedX = clamp(targetX, catGeom.catMinX, catGeom.catMaxX);
    catState.lastInteractAt = sceneClockSec;

    if (s.isStorm && Math.abs(clampedX - catGeom.shelterX) > 36 * catGeom.scale) {
      catState.bubbleText = "hujannya deras, di sini aja~";
      catState.bubbleUntil = sceneClockSec + 2.4;
      catState.earTwitchUntil = sceneClockSec + 0.35;
      playCatMeow();
      announce("Kucing memilih tetap berteduh karena badai.");
      if (reducedMotion) renderFrame(0);
      return;
    }

    if (Math.abs(clampedX - catState.x) < 14 * catGeom.scale) {
      petCat();
      return;
    }

    catState.targetX = clampedX;
    catState.facing = clampedX >= catState.x ? 1 : -1;
    catState.mode = "walk";
    catState.userCalledTarget = true;
    catState.nextDecisionAt = sceneClockSec + 9 + Math.random() * 4;
    spawnSparkBurst(clampedX, catGeom.pierY - 4, 6, "#f7d486");
    playTone(midiToFreq(72), 0.22, "sine", 0.045, 0, 0.01);
    recordInteraction();
    announce("Kucing berjalan menghampiri titik di dermaga.");
    if (reducedMotion) {
      catState.x = clampedX;
      catGeom.x = clampedX;
      catState.mode = "sit";
      renderFrame(0);
    }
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

  function syncYouTubeVolume() {
    if (!ytState.player || !ytState.ready) return;
    const duckFactor = pomo.awaitingConfirm ? POMO_DUCK_FACTOR : 1.0;
    const pct = soundEnabled ? Math.round(clamp(userVolume * duckFactor, 0, 1) * 100) : 0;
    try {
      if (typeof ytState.player.setVolume === "function") {
        ytState.player.setVolume(pct);
      }
      if (pct <= 0 && typeof ytState.player.mute === "function") {
        ytState.player.mute();
      } else if (pct > 0 && typeof ytState.player.unMute === "function") {
        ytState.player.unMute();
      }
    } catch {
      // Abaikan bila iframe sedang dimuat ulang
    }
  }

  function applyUserVolume(immediate = false) {
    syncYouTubeVolume();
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
    syncYouTubeVolume();
    if (!audioCtx || !programGain) return;
    const now = audioCtx.currentTime;
    const target = ducked ? POMO_DUCK_FACTOR : 1.0;
    const dur = ducked ? 0.6 : 1.1;
    const curVal = clamp(programGain.gain.value, 0.0001, 1.0);
    programGain.gain.cancelScheduledValues(now);
    programGain.gain.setValueAtTime(curVal, now);
    programGain.gain.linearRampToValueAtTime(target, now + dur);
  }

  function safeDisconnect(node, target) {
    if (!node || typeof node.disconnect !== "function") return;
    try {
      if (target !== undefined) {
        node.disconnect(target);
      } else {
        node.disconnect();
      }
    } catch {
      // Abaikan bila koneksi sudah terputus
    }
  }

  function clearReverbDisconnectTimer() {
    if (reverbDisconnectTimer !== null) {
      clearTimeout(reverbDisconnectTimer);
      reverbDisconnectTimer = null;
    }
  }

  function connectReverbTail() {
    clearReverbDisconnectTimer();
    if (!audioCtx || reverbConnected || !volumeGain || !reverbSendGain || !reverbWetGain) return;
    try {
      volumeGain.connect(reverbSendGain);
      if (echoFeedbackNode && echoDelayNode) {
        echoFeedbackNode.connect(echoDelayNode);
      }
      reverbWetGain.connect(audioCtx.destination);
      reverbConnected = true;
    } catch {
      // Abaikan kegagalan koneksi
    }
  }

  function disconnectReverbTail() {
    clearReverbDisconnectTimer();
    if (!reverbConnected) return;
    safeDisconnect(volumeGain, reverbSendGain);
    if (echoFeedbackNode && echoDelayNode) {
      safeDisconnect(echoFeedbackNode, echoDelayNode);
    }
    if (audioCtx) {
      safeDisconnect(reverbWetGain, audioCtx.destination);
    }
    reverbConnected = false;
  }

  function createNoiseBuffer(context) {
    const sr = context.sampleRate || 48000;
    const durationSec = 3.0;
    const len = Math.floor(sr * durationSec);
    const fadeSamples = Math.min(Math.floor(sr * 0.08), Math.floor(len * 0.15));
    const total = len + fadeSamples;
    const raw = new Float32Array(total);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < total; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      raw[i] = clamp((b0 + b1 + b2 + white * 0.018) * 1.4, -1, 1);
    }
    // Circular overlap-add crossfade agar loop 3 detik bebas klik dan tidak meredup
    const buf = context.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = raw[i];
    }
    for (let i = 0; i < fadeSamples; i++) {
      const frac = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
      data[i] = raw[i] * frac + raw[len + i] * (1 - frac);
    }
    return buf;
  }

  function ensureNoiseBedRunning() {
    if (!audioCtx || !noiseBuffer) return;
    if (noiseStopTimer !== null) {
      clearTimeout(noiseStopTimer);
      noiseStopTimer = null;
    }
    if (noiseStarted) return;
    if (!noiseSource) {
      noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      if (rainFilter) noiseSource.connect(rainFilter);
      if (windFilter) noiseSource.connect(windFilter);
      if (rainDetailFilter) noiseSource.connect(rainDetailFilter);
    }
    try {
      noiseSource.start();
      noiseStarted = true;
    } catch {
      noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      if (rainFilter) noiseSource.connect(rainFilter);
      if (windFilter) noiseSource.connect(windFilter);
      if (rainDetailFilter) noiseSource.connect(rainDetailFilter);
      noiseSource.start();
      noiseStarted = true;
    }
  }

  function stopNoiseBedNow() {
    if (noiseStopTimer !== null) {
      clearTimeout(noiseStopTimer);
      noiseStopTimer = null;
    }
    if (rainConnected && rainGain && programGain) {
      safeDisconnect(rainGain, programGain);
      rainConnected = false;
    }
    if (rainDetailConnected && rainDetailGain && programGain) {
      safeDisconnect(rainDetailGain, programGain);
      rainDetailConnected = false;
    }
    if (windConnected && windGain && programGain) {
      safeDisconnect(windGain, programGain);
      windConnected = false;
    }
    if (noiseStarted && noiseSource) {
      try {
        noiseSource.stop();
      } catch {
        // Sumber sudah berhenti
      }
      safeDisconnect(noiseSource);
      noiseSource = null;
      noiseStarted = false;
    }
  }

  function scheduleNoiseBedStop() {
    if (!noiseStarted || noiseStopTimer !== null) return;
    noiseStopTimer = setTimeout(() => {
      noiseStopTimer = null;
      const eff = getEffectiveAmbientLevels(activeScene);
      const rainNeed = soundEnabled && (eff.rainAuto ? eff.rain > 0.03 : eff.rain > 0.005);
      const windNeed = soundEnabled && (eff.windAuto ? true : eff.wind > 0.005);
      if (!rainNeed && !windNeed) {
        stopNoiseBedNow();
      }
    }, 950);
  }

  function ensureCricketsBedRunning() {
    if (!audioCtx || !cricketsBuffer || !cricketsFilter || !cricketsGain || !programGain) return;
    if (cricketsStopTimer !== null) {
      clearTimeout(cricketsStopTimer);
      cricketsStopTimer = null;
    }
    if (!cricketsConnected) {
      cricketsGain.connect(programGain);
      cricketsConnected = true;
    }
    if (cricketsStarted) return;
    if (!cricketsSource) {
      cricketsSource = audioCtx.createBufferSource();
      cricketsSource.buffer = cricketsBuffer;
      cricketsSource.loop = true;
      cricketsSource.connect(cricketsFilter);
    }
    try {
      cricketsSource.start();
      cricketsStarted = true;
    } catch {
      cricketsSource = audioCtx.createBufferSource();
      cricketsSource.buffer = cricketsBuffer;
      cricketsSource.loop = true;
      cricketsSource.connect(cricketsFilter);
      cricketsSource.start();
      cricketsStarted = true;
    }
  }

  function stopCricketsBedNow() {
    if (cricketsStopTimer !== null) {
      clearTimeout(cricketsStopTimer);
      cricketsStopTimer = null;
    }
    if (cricketsConnected && cricketsGain && programGain) {
      safeDisconnect(cricketsGain, programGain);
      cricketsConnected = false;
    }
    if (cricketsStarted && cricketsSource) {
      try {
        cricketsSource.stop();
      } catch {
        // Sumber sudah berhenti
      }
      safeDisconnect(cricketsSource);
      cricketsSource = null;
      cricketsStarted = false;
    }
  }

  function scheduleCricketsBedStop() {
    if (!cricketsStarted && !cricketsConnected) return;
    if (cricketsStopTimer !== null) return;
    cricketsStopTimer = setTimeout(() => {
      cricketsStopTimer = null;
      const eff = getEffectiveAmbientLevels(activeScene);
      if (!soundEnabled || eff.crickets <= 0.005) {
        stopCricketsBedNow();
      }
    }, 950);
  }

  function ensureFireBedRunning() {
    if (!audioCtx || !fireBuffer || !fireFilter || !fireGain || !programGain) return;
    if (fireStopTimer !== null) {
      clearTimeout(fireStopTimer);
      fireStopTimer = null;
    }
    if (!fireConnected) {
      fireGain.connect(programGain);
      fireConnected = true;
    }
    if (fireStarted) return;
    if (!fireSource) {
      fireSource = audioCtx.createBufferSource();
      fireSource.buffer = fireBuffer;
      fireSource.loop = true;
      fireSource.connect(fireFilter);
    }
    try {
      fireSource.start();
      fireStarted = true;
    } catch {
      fireSource = audioCtx.createBufferSource();
      fireSource.buffer = fireBuffer;
      fireSource.loop = true;
      fireSource.connect(fireFilter);
      fireSource.start();
      fireStarted = true;
    }
  }

  function stopFireBedNow() {
    if (fireStopTimer !== null) {
      clearTimeout(fireStopTimer);
      fireStopTimer = null;
    }
    if (fireConnected && fireGain && programGain) {
      safeDisconnect(fireGain, programGain);
      fireConnected = false;
    }
    if (fireStarted && fireSource) {
      try {
        fireSource.stop();
      } catch {
        // Sumber sudah berhenti
      }
      safeDisconnect(fireSource);
      fireSource = null;
      fireStarted = false;
    }
  }

  function scheduleFireBedStop() {
    if (!fireStarted && !fireConnected) return;
    if (fireStopTimer !== null) return;
    fireStopTimer = setTimeout(() => {
      fireStopTimer = null;
      const eff = getEffectiveAmbientLevels(activeScene);
      if (!soundEnabled || eff.fire <= 0.005) {
        stopFireBedNow();
      }
    }, 950);
  }

  function stopAllAmbientBedsNow() {
    stopNoiseBedNow();
    stopCricketsBedNow();
    stopFireBedNow();
    lastAmbientApplied = null;
  }

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      // Gunakan latencyHint "playback" agar browser HP mengalokasikan buffer audio besar
      // sehingga tahan CPU throttling saat mode background/layar mati
      try {
        audioCtx = new Ctx({ latencyHint: "playback" });
      } catch {
        audioCtx = new Ctx();
      }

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

      echoDelayNode = audioCtx.createDelay(1.0);
      echoDelayNode.delayTime.value = 0.26;

      echoFilterNode = audioCtx.createBiquadFilter();
      echoFilterNode.type = "lowpass";
      echoFilterNode.frequency.value = 1450;

      echoFeedbackNode = audioCtx.createGain();
      echoFeedbackNode.gain.value = 0.42;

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

      // Rangkai internal reverb/echo, tetapi JANGAN sambungkan ke volumeGain/destination saat idle
      // agar ConvolverNode stereo 2.8 detik tidak membebani CPU HP saat pemutaran normal & background
      reverbSendGain.connect(reverbConvolver);
      reverbConvolver.connect(convolverMix);
      convolverMix.connect(reverbWetGain);

      reverbSendGain.connect(echoDelayNode);
      echoDelayNode.connect(echoFilterNode);
      echoFilterNode.connect(echoFeedbackNode);
      echoFilterNode.connect(echoMix);
      echoMix.connect(reverbWetGain);
      reverbConnected = false;

      musicMasterGain = audioCtx.createGain();
      musicMasterGain.gain.value = 1.0;
      musicMasterGain.connect(programGain);

      attachDeckToAudio(deckA);
      attachDeckToAudio(deckB);

      // Siapkan buffer hujan & angin seamless loop (baru diputar on-demand saat kanal > 0%)
      noiseBuffer = createNoiseBuffer(audioCtx);
      noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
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

      // Lapisan detail rintik hujan lembut untuk tekstur hujan manual & live
      rainDetailFilter = audioCtx.createBiquadFilter();
      rainDetailFilter.type = "bandpass";
      rainDetailFilter.frequency.value = 2450;
      rainDetailFilter.Q.value = 0.85;

      rainDetailGain = audioCtx.createGain();
      rainDetailGain.gain.value = 0;

      noiseSource.connect(rainFilter).connect(rainGain);
      noiseSource.connect(windFilter).connect(windGain);
      noiseSource.connect(rainDetailFilter).connect(rainDetailGain);
      noiseStarted = false;
      rainConnected = false;
      windConnected = false;
      rainDetailConnected = false;

      // Sintesis Jangkrik Malam (on-demand: baru start & tersambung saat slider > 0%)
      cricketsBuffer = createCricketsBuffer(audioCtx);
      cricketsSource = audioCtx.createBufferSource();
      cricketsSource.buffer = cricketsBuffer;
      cricketsSource.loop = true;

      cricketsFilter = audioCtx.createBiquadFilter();
      cricketsFilter.type = "bandpass";
      cricketsFilter.frequency.value = 4320;
      cricketsFilter.Q.value = 1.3;

      cricketsGain = audioCtx.createGain();
      cricketsGain.gain.value = 0;
      cricketsSource.connect(cricketsFilter).connect(cricketsGain);
      cricketsStarted = false;
      cricketsConnected = false;

      // Sintesis Api Unggun Hangat (on-demand: baru start & tersambung saat slider > 0%)
      fireBuffer = createFireBuffer(audioCtx);
      fireSource = audioCtx.createBufferSource();
      fireSource.buffer = fireBuffer;
      fireSource.loop = true;

      fireFilter = audioCtx.createBiquadFilter();
      fireFilter.type = "lowpass";
      fireFilter.frequency.value = 1850;

      fireGain = audioCtx.createGain();
      fireGain.gain.value = 0;
      fireSource.connect(fireFilter).connect(fireGain);
      fireStarted = false;
      fireConnected = false;

      if (soundEnabled && audioCtx.state === "running") {
        fadeParamDownToUp(dryGateGain.gain, 1.0, 1.4);
        dryGateOpen = true;
      }

      if (typeof audioCtx.addEventListener === "function") {
        audioCtx.addEventListener("statechange", () => {
          if (audioCtx && audioCtx.state === "running" && soundEnabled) {
            syncAudioAmbience(true);
            syncMusicSchedule(false);
            ensureAudibleActiveDeck();
            maybeFinishAudioUnlock();
          }
        });
      }
    }

    if (audioCtx.state !== "running" && soundEnabled && typeof audioCtx.resume === "function") {
      audioCtx
        .resume()
        .then(() => {
          if (!soundEnabled) return;
          syncAudioAmbience(true);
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

  function createCricketsBuffer(context) {
    const sr = context.sampleRate || 48000;
    const durationSec = 5.0;
    const len = Math.floor(sr * durationSec);
    const buf = context.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    const voices = [
      { freq: 4080, offset: 0.06, period: 0.88, active: 0.34, pulseHz: 22, amp: 0.22 },
      { freq: 4340, offset: 0.31, period: 1.12, active: 0.28, pulseHz: 25, amp: 0.14 },
      { freq: 4590, offset: 0.67, period: 1.35, active: 0.24, pulseHz: 19, amp: 0.09 },
    ];
    const edgeSamples = Math.floor(sr * 0.08);
    const twoPi = Math.PI * 2;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      let sample = 0;
      for (let v = 0; v < voices.length; v++) {
        const voice = voices[v];
        const cycle = (t + voice.offset) % voice.period;
        if (cycle < voice.active) {
          const u = cycle / voice.active;
          const envShape = Math.sin(Math.PI * u);
          const pulse = 0.5 - 0.5 * Math.cos(twoPi * voice.pulseHz * cycle);
          const tone = Math.sin(twoPi * voice.freq * t);
          sample += tone * envShape * pulse * voice.amp;
        }
      }
      let edge = 1;
      if (i < edgeSamples) edge = i / edgeSamples;
      else if (i > len - edgeSamples) edge = (len - i) / edgeSamples;
      ch[i] = sample * edge;
    }
    return buf;
  }

  function createFireBuffer(context) {
    const sr = context.sampleRate || 48000;
    const durationSec = 4.5;
    const len = Math.floor(sr * durationSec);
    const buf = context.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    const edgeSamples = Math.floor(sr * 0.08);
    const twoPi = Math.PI * 2;

    // 1. Tubuh api hangat berbasis brown noise berdenyut lembut
    let brown = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const white = Math.random() * 2 - 1;
      brown = clamp((brown + 0.024 * white) / 1.024, -1, 1);
      const flicker =
        0.56 +
        0.24 * Math.sin(twoPi * 1.11 * t) +
        0.14 * Math.sin(twoPi * 2.22 * t + 1.1) +
        0.07 * Math.sin(twoPi * 4.0 * t + 0.4);
      let edge = 1;
      if (i < edgeSamples) edge = i / edgeSamples;
      else if (i > len - edgeSamples) edge = (len - i) / edgeSamples;
      ch[i] = brown * flicker * 1.55 * edge;
    }

    // 2. Gemericik lembut kayu terbakar (crackle & pop halus)
    const crackleCount = 26;
    for (let c = 0; c < crackleCount; c++) {
      const startSec = 0.14 + ((c + 0.35 + Math.random() * 0.5) / crackleCount) * (durationSec - 0.28);
      const startIdx = Math.floor(startSec * sr);
      const popLen = Math.floor(sr * (0.005 + Math.random() * 0.01));
      const peak = 0.18 + Math.random() * 0.32;
      let prev = 0;
      for (let j = 0; j < popLen && startIdx + j < len; j++) {
        const decay = Math.exp((-j / popLen) * 5.2);
        const raw = Math.random() * 2 - 1;
        const crisp = raw - prev * 0.68;
        prev = raw;
        ch[startIdx + j] = clamp(ch[startIdx + j] + crisp * decay * peak, -1, 1);
      }
    }

    return buf;
  }

  function loadAmbientMixerState() {
    try {
      if (typeof localStorage === "undefined") return;
      const raw = localStorage.getItem(AMBIENT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      if (parsed.rain === null) {
        ambientMixer.rain = null;
      } else if (typeof parsed.rain === "number" && Number.isFinite(parsed.rain)) {
        ambientMixer.rain = clamp(parsed.rain, 0, 1);
      }
      if (parsed.wind === null) {
        ambientMixer.wind = null;
      } else if (typeof parsed.wind === "number" && Number.isFinite(parsed.wind)) {
        ambientMixer.wind = clamp(parsed.wind, 0, 1);
      }
      if (typeof parsed.crickets === "number" && Number.isFinite(parsed.crickets)) {
        ambientMixer.crickets = clamp(parsed.crickets, 0, 1);
      }
      if (typeof parsed.fire === "number" && Number.isFinite(parsed.fire)) {
        ambientMixer.fire = clamp(parsed.fire, 0, 1);
      }
    } catch {
      // Abaikan jika penyimpanan lokal tidak tersedia
    }
  }

  function saveAmbientMixerState() {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(AMBIENT_STORAGE_KEY, JSON.stringify(ambientMixer));
    } catch {
      // Abaikan kegagalan penyimpanan
    }
  }

  function getEffectiveAmbientLevels(s) {
    const snap = s || activeScene || computeActiveSnapshot();
    const rainLevel = ambientMixer.rain === null ? snap.rainIntensity : ambientMixer.rain;
    const windLevel = ambientMixer.wind === null ? snap.windFactor : ambientMixer.wind;
    return {
      rainAuto: ambientMixer.rain === null,
      windAuto: ambientMixer.wind === null,
      rain: clamp(rainLevel, 0, 1),
      wind: clamp(windLevel, 0, 1),
      crickets: clamp(ambientMixer.crickets, 0, 1),
      fire: clamp(ambientMixer.fire, 0, 1),
    };
  }

  function matchesAmbientPreset(presetObj) {
    const close = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= 0.02);
    return (
      close(ambientMixer.rain, presetObj.rain) &&
      close(ambientMixer.wind, presetObj.wind) &&
      close(ambientMixer.crickets, presetObj.crickets) &&
      close(ambientMixer.fire, presetObj.fire)
    );
  }

  function getActiveAmbientPreset() {
    for (const [name, preset] of Object.entries(AMBIENT_PRESETS)) {
      if (matchesAmbientPreset(preset)) return name;
    }
    return null;
  }

  function updateAmbientMixerUI() {
    const eff = getEffectiveAmbientLevels(activeScene);
    const rainPct = Math.round(eff.rain * 100);
    const windPct = Math.round(eff.wind * 100);
    const cricketsPct = Math.round(eff.crickets * 100);
    const firePct = Math.round(eff.fire * 100);

    if (mixRainSlider) mixRainSlider.value = String(rainPct);
    if (mixRainValue) {
      mixRainValue.textContent = eff.rainAuto ? "Auto" : `${rainPct}%`;
      mixRainValue.classList.toggle("is-auto", eff.rainAuto);
      mixRainValue.classList.toggle("is-active", !eff.rainAuto && rainPct > 0);
    }

    if (mixWindSlider) mixWindSlider.value = String(windPct);
    if (mixWindValue) {
      mixWindValue.textContent = eff.windAuto ? "Auto" : `${windPct}%`;
      mixWindValue.classList.toggle("is-auto", eff.windAuto);
      mixWindValue.classList.toggle("is-active", !eff.windAuto && windPct > 0);
    }

    if (mixCricketsSlider) mixCricketsSlider.value = String(cricketsPct);
    if (mixCricketsValue) {
      mixCricketsValue.textContent = `${cricketsPct}%`;
      mixCricketsValue.classList.toggle("is-active", cricketsPct > 0);
    }

    if (mixFireSlider) mixFireSlider.value = String(firePct);
    if (mixFireValue) {
      mixFireValue.textContent = `${firePct}%`;
      mixFireValue.classList.toggle("is-active", firePct > 0);
    }

    const activePreset = getActiveAmbientPreset();
    ambientPresetBtns.forEach((btn) => {
      const active = btn.dataset.ambientPreset === activePreset;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function applyAmbientPreset(presetKey) {
    const preset = AMBIENT_PRESETS[presetKey];
    if (!preset) return;
    ambientMixer.rain = preset.rain;
    ambientMixer.wind = preset.wind;
    ambientMixer.crickets = preset.crickets;
    ambientMixer.fire = preset.fire;
    saveAmbientMixerState();
    if (soundEnabled) ensureAudio();
    updateAmbientMixerUI();
    syncAudioAmbience();
    const labelMap = {
      auto: "Otomatis mengikuti cuaca live",
      cozyRain: "Hujan Hangat dengan api unggun",
      calmNight: "Malam Tenang dengan jangkrik",
    };
    announce(`Mixer suasana: ${labelMap[presetKey] || presetKey}`);
    if (reducedMotion) renderFrame(0);
  }

  function setAmbientChannel(channel, rawPct) {
    const val = clamp((parseInt(rawPct, 10) || 0) / 100, 0, 1);
    if (!(channel in ambientMixer)) return;
    ambientMixer[channel] = val;
    saveAmbientMixerState();
    if (soundEnabled) ensureAudio();
    updateAmbientMixerUI();
    syncAudioAmbience();
    if (reducedMotion) renderFrame(0);
  }

  function syncAudioAmbience(force = false) {
    if (!audioCtx || !rainGain || !windGain || !programGain) return;
    const now = audioCtx.currentTime;
    const s = activeScene;
    if (!soundEnabled || !s) return;

    const eff = getEffectiveAmbientLevels(s);
    const prev = force ? null : lastAmbientApplied;

    const rainTarget = eff.rainAuto
      ? eff.rain > 0.03
        ? 0.03 + eff.rain * 0.18
        : 0
      : eff.rain > 0.005
        ? 0.02 + Math.pow(eff.rain, 1.2) * 0.23
        : 0;
    const rainCutoff = 700 + eff.rain * 2200;
    const detailTarget = rainTarget > 0 ? rainTarget * 0.22 : 0;

    // Di background (document.hidden), bekukan sway sinus agar tidak memompa AudioParam berulang
    const windSway = document.hidden ? 0 : Math.sin(sceneClockSec * 0.42) * 28;
    const windTarget = eff.windAuto
      ? 0.012 + eff.wind * 0.048
      : eff.wind > 0.005
        ? Math.pow(eff.wind, 1.25) * 0.13
        : 0;
    const windFreq = clamp(260 + eff.wind * 380 + windSway, 180, 780);

    const cricketsTarget = eff.crickets > 0.005 ? Math.pow(eff.crickets, 1.28) * 0.16 : 0;
    const fireTarget = eff.fire > 0.005 ? Math.pow(eff.fire, 1.2) * 0.27 : 0;
    const fireCutoff = 1350 + eff.fire * 1350;

    // Kanal Hujan & Angin (berbagi 1 noiseSource on-demand)
    const needRain = rainTarget > 0.0005;
    const needWind = windTarget > 0.0005;
    if (needRain || needWind) {
      ensureNoiseBedRunning();
      if (needRain) {
        if (!rainConnected) {
          rainGain.connect(programGain);
          rainConnected = true;
        }
        if (rainDetailGain && !rainDetailConnected) {
          rainDetailGain.connect(programGain);
          rainDetailConnected = true;
        }
      }
      if (needWind && !windConnected) {
        windGain.connect(programGain);
        windConnected = true;
      }
    } else {
      scheduleNoiseBedStop();
    }

    if (!prev || Math.abs(prev.rainTarget - rainTarget) > 0.0008) {
      rainGain.gain.setTargetAtTime(rainTarget, now, 0.25);
      if (rainDetailGain) {
        rainDetailGain.gain.setTargetAtTime(detailTarget, now, 0.25);
      }
    }
    if (needRain && (!prev || Math.abs(prev.rainCutoff - rainCutoff) > 2.5)) {
      rainFilter.frequency.setTargetAtTime(rainCutoff, now, 0.25);
    }

    if (!prev || Math.abs(prev.windTarget - windTarget) > 0.0008) {
      windGain.gain.setTargetAtTime(windTarget, now, 0.3);
    }
    if (needWind && (!prev || Math.abs(prev.windFreq - windFreq) > 2.5)) {
      windFilter.frequency.setTargetAtTime(windFreq, now, 0.3);
    }

    // Kanal Jangkrik Malam (on-demand: 0% CPU saat mati)
    if (cricketsGain) {
      if (cricketsTarget > 0.0005) {
        ensureCricketsBedRunning();
      } else {
        scheduleCricketsBedStop();
      }
      if (!prev || Math.abs(prev.cricketsTarget - cricketsTarget) > 0.0008) {
        cricketsGain.gain.setTargetAtTime(cricketsTarget, now, 0.28);
      }
    }

    // Kanal Api Unggun (on-demand: 0% CPU saat mati)
    if (fireGain && fireFilter) {
      if (fireTarget > 0.0005) {
        ensureFireBedRunning();
      } else {
        scheduleFireBedStop();
      }
      if (!prev || Math.abs(prev.fireTarget - fireTarget) > 0.0008) {
        fireGain.gain.setTargetAtTime(fireTarget, now, 0.25);
      }
      if (fireTarget > 0.0005 && (!prev || Math.abs(prev.fireCutoff - fireCutoff) > 2.5)) {
        fireFilter.frequency.setTargetAtTime(fireCutoff, now, 0.25);
      }
    }

    lastAmbientApplied = {
      rainTarget,
      rainCutoff,
      windTarget,
      windFreq,
      cricketsTarget,
      fireTarget,
      fireCutoff,
    };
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

  function initMediaSession() {
    if (mediaSessionReady) return;
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }
    mediaSessionReady = true;
    const ms = navigator.mediaSession;
    const trySetHandler = (action, handler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Browser tidak mendukung aksi ini
      }
    };
    trySetHandler("play", () => {
      if (!soundEnabled) setSoundEnabled(true);
      else if (audioCtx && audioCtx.state !== "running") audioCtx.resume().catch(() => {});
    });
    trySetHandler("pause", () => {
      if (soundEnabled) setSoundEnabled(false);
    });
    trySetHandler("stop", () => {
      if (soundEnabled) setSoundEnabled(false);
    });
  }

  function syncMediaSessionState() {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }
    initMediaSession();
    try {
      navigator.mediaSession.playbackState = soundEnabled ? "playing" : "paused";
    } catch {
      // Abaikan bila browser membatasi playbackState
    }
  }

  function updateMediaSessionMetadata(rawTitle, artistHint = "") {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession) {
      return;
    }
    initMediaSession();
    const clean = String(rawTitle || "").trim();
    if (!clean) return;
    let title = clean;
    let artist = String(artistHint || "").trim();
    if (!artist) {
      const parts = clean.split(/\s+[\u2014\u2013-]\s+/);
      if (parts.length >= 2) {
        title = parts[0].trim();
        artist = parts.slice(1).join(" - ").trim();
      } else {
        artist = "Piscok";
      }
    }
    const key = `${title}|${artist}`;
    if (key !== lastMediaSessionKey && typeof MediaMetadata === "function") {
      lastMediaSessionKey = key;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album: "Piscok Live Scene",
        });
      } catch {
        // Abaikan bila MediaMetadata tidak didukung
      }
    }
    syncMediaSessionState();
  }

  function updateNowPlayingUI(fallbackTrack = null) {
    if (ytState.active && ytState.track) {
      if (nowPlayingText) {
        nowPlayingText.textContent = ytState.track.title;
      }
      if (nowPlayingLine) {
        nowPlayingLine.hidden = !soundEnabled;
      }
      updateMediaSessionMetadata(ytState.track.title, ytState.track.channel || "YouTube");
      return;
    }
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
    if (displayTrack) {
      updateMediaSessionMetadata(displayTrack.title);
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
    if (!soundEnabled || ytState.active || finishedDeck !== activeDeck) return;
    if (manualCatalogTrackId) {
      manualCatalogTrackId = null;
      syncMusicOverrideUI();
    }
    clearLoopGap();
    const snapNow = document.hidden ? computeActiveSnapshot() : activeScene || computeActiveSnapshot();
    activeScene = snapNow;
    const upcomingMood = selectScheduledMood(snapNow);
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
      if (!soundEnabled || ytState.active) return;
      const finalSnap = document.hidden ? computeActiveSnapshot() : activeScene || computeActiveSnapshot();
      activeScene = finalSnap;
      const finalMood = selectScheduledMood(finalSnap);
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
          const snapNow = document.hidden ? computeActiveSnapshot() : activeScene || computeActiveSnapshot();
          activeScene = snapNow;
          const upcomingMood = selectScheduledMood(snapNow);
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
    if (ytState.active) {
      updateNowPlayingUI();
      return;
    }

    const fromUnmute = Boolean(options && options.fromUnmute);
    const waitUntilFinish = !isSimulationMode();
    const s = activeScene || computeActiveSnapshot();
    const scheduledMood = selectScheduledMood(s);

    const activeTrack = getTrackById(activeDeck.trackId);
    const resumableTrack = getResumableTrack(activeDeck);
    const isManualResumable = Boolean(
      manualCatalogTrackId && resumableTrack && resumableTrack.id === manualCatalogTrackId
    );
    const shouldResumeTrack = Boolean(
      fromUnmute &&
        resumableTrack &&
        (isManualResumable || waitUntilFinish || trackMatchesMood(resumableTrack, scheduledMood))
    );

    const isPlayingManual = Boolean(
      manualCatalogTrackId && !activeDeck.el.paused && activeTrack && activeTrack.id === manualCatalogTrackId
    );
    const isPlayingMatchingMood = Boolean(
      !activeDeck.el.paused && activeTrack && trackMatchesMood(activeTrack, scheduledMood)
    );
    const previewTrack =
      isPlayingManual || isPlayingMatchingMood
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
      if ((isPlayingManual || trackMatchesMood(activeTrack, scheduledMood)) && !activeDeck.fadingOutForLoop) {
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

  function playCatPurr() {
    if (!soundEnabled || !ensureAudio() || !sfxGain) return;
    if (sceneClockSec - catState.lastPurrAt < 1.15) return;
    catState.lastPurrAt = sceneClockSec;

    const now = audioCtx.currentTime;
    const dur = 1.45;

    const oscLow = audioCtx.createOscillator();
    oscLow.type = "triangle";
    oscLow.frequency.setValueAtTime(52, now);

    const oscWarm = audioCtx.createOscillator();
    oscWarm.type = "sine";
    oscWarm.frequency.setValueAtTime(104, now);

    const warmMix = audioCtx.createGain();
    warmMix.gain.setValueAtTime(0.35, now);

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(190, now);

    const ampMod = audioCtx.createGain();
    ampMod.gain.setValueAtTime(0.58, now);

    const lfo = audioCtx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(26, now);

    const lfoDepth = audioCtx.createGain();
    lfoDepth.gain.setValueAtTime(0.42, now);

    const envGain = audioCtx.createGain();
    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(0.09, now + 0.24);
    envGain.gain.linearRampToValueAtTime(0.075, now + 0.92);
    envGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    oscLow.connect(filter);
    oscWarm.connect(warmMix).connect(filter);
    filter.connect(ampMod).connect(envGain).connect(sfxGain);
    lfo.connect(lfoDepth).connect(ampMod.gain);

    oscLow.start(now);
    oscWarm.start(now);
    lfo.start(now);
    oscLow.stop(now + dur + 0.04);
    oscWarm.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);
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
    clearReverbDisconnectTimer();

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
        if (reverbConnected) {
          reverbDisconnectTimer = setTimeout(() => {
            reverbDisconnectTimer = null;
            if (soundEnabled) disconnectReverbTail();
          }, 220);
        }
      }

      applyUserVolume(true);
      syncAudioAmbience(true);

      if (audioCtx && dryGateGain) {
        fadeParamDownToUp(dryGateGain.gain, 1.0, 2.2);
        dryGateOpen = audioCtx.state === "running";
      }

      syncMusicSchedule(true, { fromUnmute: true });
      if (ytState.active && ytState.player && ytState.ready) {
        syncYouTubeVolume();
        try {
          if (typeof ytState.player.playVideo === "function") ytState.player.playVideo();
        } catch {
          // Abaikan jika iframe belum siap
        }
      }
    } else {
      soundEnabled = false;
      dryGateOpen = false;
      clearLoopGap();

      if (ytState.active && ytState.player && ytState.ready) {
        syncYouTubeVolume();
        try {
          if (typeof ytState.player.pauseVideo === "function") ytState.player.pauseVideo();
        } catch {
          // Abaikan jika iframe belum siap
        }
        ytState.playing = false;
        updateYouTubeMiniUI();
      }

      if (audioCtx && dryGateGain && reverbSendGain) {
        // Sambungkan cabang reverb/echo hanya selama transisi ON -> OFF
        connectReverbTail();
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
            stopAllAmbientBedsNow();
          }
        }, 740);

        reverbDisconnectTimer = setTimeout(() => {
          reverbDisconnectTimer = null;
          if (!soundEnabled) {
            disconnectReverbTail();
          }
        }, 3400);
      } else {
        pauseDeckPreservingPosition(deckA);
        pauseDeckPreservingPosition(deckB);
        stopAllAmbientBedsNow();
      }

      if (nowPlayingLine) nowPlayingLine.hidden = true;
    }

    updateSoundUI();
    syncMediaSessionState();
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

  function fillRoundRectSafe(x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.rect(x, y, w, h);
    }
  }

  function drawHeartShape(x, y, size) {
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.35);
    ctx.bezierCurveTo(
      x - size * 0.95,
      y - size * 0.25,
      x - size * 0.55,
      y - size * 1.05,
      x,
      y - size * 0.42
    );
    ctx.bezierCurveTo(
      x + size * 0.55,
      y - size * 1.05,
      x + size * 0.95,
      y - size * 0.25,
      x,
      y + size * 0.35
    );
    ctx.closePath();
    ctx.fill();
  }

  function drawPierAndCat(s) {
    const pLeft = catGeom.pierLeft;
    const pRight = catGeom.pierRight;
    const py = catGeom.pierY;
    const sc = catGeom.scale;
    const shelterX = catGeom.shelterX;
    const fireX = catGeom.fireX;
    const fireLevel = clamp(ambientMixer.fire || 0, 0, 1);
    const plankColor = lerpHex("#152024", "#3d332a", s.daylight);
    const postColor = lerpHex("#0b1215", "#27201a", s.daylight);
    const roofColor = lerpHex("#0f191d", "#302720", s.daylight);

    ctx.save();

    // Tiang kayu dermaga + bayangan lembut di air
    const midPostX = Math.round((pLeft + shelterX) * 0.5);
    const postXs = [pLeft + 14 * sc, midPostX, shelterX - 18 * sc];
    for (const postX of postXs) {
      ctx.fillStyle = "rgba(5, 10, 14, 0.22)";
      ctx.fillRect(postX + 1 * sc, py + 28 * sc, 5 * sc, 16 * sc);
      ctx.fillStyle = postColor;
      ctx.fillRect(postX, py + 4, 6.5 * sc, 28 * sc);
    }

    // Kanopi teduh dermaga di ujung kanan (tempat kucing berteduh saat hujan)
    const canopyLeft = shelterX - 38 * sc;
    const canopyRight = viewW + 10;
    const canopyTopY = py - 52 * sc;
    ctx.fillStyle = postColor;
    ctx.fillRect(shelterX - 30 * sc, canopyTopY + 4 * sc, 3.8 * sc, py - canopyTopY - 2 * sc);

    // Atap kayu miring minimalis
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.moveTo(canopyLeft - 4 * sc, canopyTopY + 5 * sc);
    ctx.lineTo(canopyRight, canopyTopY - 3 * sc);
    ctx.lineTo(canopyRight, canopyTopY + 3 * sc);
    ctx.lineTo(canopyLeft - 2 * sc, canopyTopY + 9 * sc);
    ctx.closePath();
    ctx.fill();

    // Lentera gantung kecil di bawah kanopi (menyala hangat saat senja/malam/hujan)
    const lanternGlowStrength = clamp(
      (1 - s.daylight) * 0.85 + s.rainIntensity * 0.35 + (isZen ? 0.15 : 0),
      0.08,
      1
    );
    const lampX = shelterX - 24 * sc;
    const lampY = canopyTopY + 15 * sc;
    ctx.strokeStyle = postColor;
    ctx.lineWidth = 1.2 * sc;
    ctx.beginPath();
    ctx.moveTo(lampX, canopyTopY + 7 * sc);
    ctx.lineTo(lampX, lampY - 3 * sc);
    ctx.stroke();

    if (lanternGlowStrength > 0.12) {
      const lampHalo = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, 34 * sc);
      lampHalo.addColorStop(0, `rgba(255, 214, 134, ${(0.42 * lanternGlowStrength).toFixed(3)})`);
      lampHalo.addColorStop(0.5, `rgba(244, 184, 92, ${(0.14 * lanternGlowStrength).toFixed(3)})`);
      lampHalo.addColorStop(1, "rgba(244, 184, 92, 0)");
      ctx.fillStyle = lampHalo;
      ctx.beginPath();
      ctx.arc(lampX, lampY, 34 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lerpHex("#4b4338", "#ffd78a", lanternGlowStrength);
    ctx.beginPath();
    ctx.arc(lampX, lampY, 2.7 * sc, 0, Math.PI * 2);
    ctx.fill();

    // Papan dermaga kayu utama + garis pantulan halus
    ctx.fillStyle = plankColor;
    fillRoundRectSafe(pLeft, py - 2, pRight - pLeft, 8.8 * sc, 3);
    ctx.fill();

    ctx.fillStyle = `rgba(246, 239, 226, ${(0.08 + s.daylight * 0.08).toFixed(3)})`;
    ctx.fillRect(pLeft + 2, py - 2, Math.max(0, pRight - pLeft - 4), 1.2);

    // Api unggun kecil di dermaga bila kanal Api Unggun aktif di Ambient Mixer
    if (fireLevel > 0.04) {
      const flicker = reducedMotion
        ? 0.92
        : 0.85 + Math.sin(sceneClockSec * 9.5) * 0.09 + Math.sin(sceneClockSec * 17.3) * 0.06;
      const glowR = (30 + fireLevel * 38) * sc * flicker;
      const fireY = py - 5 * sc;

      // Pendaran hangat di dermaga
      const fireHalo = ctx.createRadialGradient(fireX, fireY, 2, fireX, fireY, glowR);
      fireHalo.addColorStop(0, `rgba(255, 198, 108, ${(0.42 * fireLevel * flicker).toFixed(3)})`);
      fireHalo.addColorStop(0.45, `rgba(245, 132, 58, ${(0.18 * fireLevel * flicker).toFixed(3)})`);
      fireHalo.addColorStop(1, "rgba(245, 120, 48, 0)");
      ctx.fillStyle = fireHalo;
      ctx.beginPath();
      ctx.arc(fireX, fireY, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Pantulan hangat di permukaan air
      const waterReflect = ctx.createRadialGradient(
        fireX,
        py + 18 * sc,
        1,
        fireX,
        py + 18 * sc,
        (24 + fireLevel * 20) * sc
      );
      waterReflect.addColorStop(0, `rgba(255, 162, 74, ${(0.24 * fireLevel * flicker).toFixed(3)})`);
      waterReflect.addColorStop(1, "rgba(255, 162, 74, 0)");
      ctx.fillStyle = waterReflect;
      ctx.beginPath();
      ctx.ellipse(fireX, py + 18 * sc, (26 + fireLevel * 18) * sc, 9 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wadah tungku kecil + lidah api
      ctx.fillStyle = "#0b1216";
      ctx.beginPath();
      ctx.moveTo(fireX - 9 * sc, py - 2);
      ctx.lineTo(fireX - 7 * sc, py - 6.5 * sc);
      ctx.lineTo(fireX + 7 * sc, py - 6.5 * sc);
      ctx.lineTo(fireX + 9 * sc, py - 2);
      ctx.closePath();
      ctx.fill();

      const flameH = (7 + fireLevel * 9.5) * sc * flicker;
      const sway = reducedMotion ? 0 : Math.sin(sceneClockSec * 12) * 1.4 * sc;
      ctx.fillStyle = "rgba(255, 148, 62, 0.88)";
      ctx.beginPath();
      ctx.moveTo(fireX - 5.5 * sc, py - 6 * sc);
      ctx.quadraticCurveTo(fireX - 4 * sc, py - 6 * sc - flameH * 0.7, fireX + sway, py - 6 * sc - flameH);
      ctx.quadraticCurveTo(fireX + 4.5 * sc, py - 6 * sc - flameH * 0.65, fireX + 5.5 * sc, py - 6 * sc);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(255, 232, 164, 0.92)";
      ctx.beginPath();
      ctx.moveTo(fireX - 2.6 * sc, py - 6 * sc);
      ctx.quadraticCurveTo(fireX - 1.5 * sc, py - 6 * sc - flameH * 0.45, fireX + sway * 0.5, py - 6 * sc - flameH * 0.62);
      ctx.quadraticCurveTo(fireX + 1.8 * sc, py - 6 * sc - flameH * 0.4, fireX + 2.6 * sc, py - 6 * sc);
      ctx.closePath();
      ctx.fill();
    }

    // Siluet kucing interaktif di atas papan dermaga
    const cx = catGeom.x;
    const isHappy = sceneClockSec < catState.happyUntil;
    const blinking = sceneClockSec < catState.blinkUntil;
    const earTwitch = sceneClockSec < catState.earTwitchUntil ? 2.2 : 0;
    const mode = catState.mode;
    const dir = catState.facing === 1 ? -1 : 1; // +1 menghadap kiri (kanonikal), -1 menghadap kanan
    const catBodyColor = "#0a1216";

    ctx.save();
    ctx.translate(cx, py - 1);
    ctx.scale(dir * sc, sc);

    if (mode === "sleep") {
      // Pose meringkuk tidur dengan napas lembut
      const breath = reducedMotion ? 0 : Math.sin(catState.sleepPhase) * 0.75;
      ctx.fillStyle = catBodyColor;

      // Ekor melingkar rapi di depan badan
      ctx.strokeStyle = catBodyColor;
      ctx.lineWidth = 3.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(12.5, -4);
      ctx.quadraticCurveTo(16.5, -1.5, 4, -1.8);
      ctx.quadraticCurveTo(-7, -1.2, -13.5, -3.5);
      ctx.stroke();

      // Tubuh meringkuk
      ctx.beginPath();
      ctx.ellipse(2, -7.8 - breath * 0.35, 14.2, 8.2 + breath * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kepala rebah nyaman
      const headX = -8.5;
      const headY = -8.8 - breath * 0.25;
      ctx.beginPath();
      ctx.arc(headX, headY, 7.2, 0, Math.PI * 2);
      ctx.fill();

      // Telinga santai sedikit rebah
      ctx.beginPath();
      ctx.moveTo(headX - 5.5, headY - 3);
      ctx.lineTo(headX - 6.8, headY - 11.4);
      ctx.lineTo(headX - 0.5, headY - 6.4);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(headX + 5.8, headY - 3);
      ctx.lineTo(headX + 6.6, headY - 10.6);
      ctx.lineTo(headX + 1.2, headY - 6.2);
      ctx.closePath();
      ctx.fill();

      // Mata terpejam damai
      ctx.strokeStyle = "rgba(244, 207, 122, 0.76)";
      ctx.lineWidth = 1.3;
      [-2.8, 2.3].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(headX + ox, headY + 0.4, 1.7, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      });
    } else if (mode === "walk") {
      // Pose berjalan santai 4 kaki di papan dermaga
      const p = catState.walkPhase;
      const stepA = Math.sin(p) * 5.2;
      const stepB = Math.sin(p + Math.PI) * 5.2;
      const stepBob = Math.abs(Math.sin(p)) * 1.4;

      // Ekor tegak melengkung saat berjalan
      const tailSway = Math.sin(p * 0.7 + catState.tailPhase) * 3.2;
      ctx.strokeStyle = catBodyColor;
      ctx.lineWidth = 3.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(12, -13.5 - stepBob);
      ctx.quadraticCurveTo(21, -17 - stepBob, 19 + tailSway * 0.45, -28 - stepBob * 0.5);
      ctx.stroke();

      // 4 kaki melangkah bergantian
      ctx.lineWidth = 3.2;
      const legs = [
        { hipX: -8.5, swing: stepA },
        { hipX: -4.5, swing: stepB },
        { hipX: 6.5, swing: stepB },
        { hipX: 10.5, swing: stepA },
      ];
      for (const leg of legs) {
        const lift = Math.max(0, -Math.cos(leg.swing > 0 ? p : p + Math.PI)) * 1.6;
        ctx.beginPath();
        ctx.moveTo(leg.hipX, -10.5 - stepBob);
        ctx.lineTo(leg.hipX + leg.swing * 0.75, -1.2 - lift);
        ctx.stroke();
      }

      // Badan ramping berjalan
      ctx.fillStyle = catBodyColor;
      ctx.beginPath();
      ctx.ellipse(1, -13.2 - stepBob, 13.8, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kepala sigap menghadap arah jalan
      const headX = -13.2;
      const headY = -19.8 - stepBob * 0.8;
      ctx.beginPath();
      ctx.arc(headX, headY, 7.6, 0, Math.PI * 2);
      ctx.fill();

      // Telinga
      ctx.beginPath();
      ctx.moveTo(headX - 6.6, headY - 2.6);
      ctx.lineTo(headX - 8.2, headY - 12.2 + earTwitch * 0.4);
      ctx.lineTo(headX - 1.2, headY - 6.8);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(headX + 6.4, headY - 2.6);
      ctx.lineTo(headX + 7.6, headY - 11.8);
      ctx.lineTo(headX + 1.2, headY - 6.8);
      ctx.closePath();
      ctx.fill();

      // Mata emas fokus ke depan
      ctx.fillStyle = "#f4cf7a";
      ctx.strokeStyle = "#f4cf7a";
      ctx.lineWidth = 1.3;
      if (blinking) {
        [-3.2, 1.4].forEach((ox) => {
          ctx.beginPath();
          ctx.moveTo(headX + ox - 1.4, headY - 0.3);
          ctx.lineTo(headX + ox + 1.4, headY - 0.3);
          ctx.stroke();
        });
      } else {
        [-3.2, 1.4].forEach((ox) => {
          ctx.beginPath();
          ctx.arc(headX + ox - 0.5, headY - 0.3, 1.45, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    } else if (mode === "stretch") {
      // Pose menggeliat manja (dada rendah, pinggul naik)
      ctx.fillStyle = catBodyColor;
      ctx.strokeStyle = catBodyColor;
      ctx.lineCap = "round";

      // Ekor tinggi melengkung
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(12, -16);
      ctx.quadraticCurveTo(21, -21, 17, -32);
      ctx.stroke();

      // Kaki depan menjulur & kaki belakang tegak
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-8, -7);
      ctx.lineTo(-21, -1.6);
      ctx.moveTo(9.5, -14);
      ctx.lineTo(11, -1.2);
      ctx.moveTo(6, -13);
      ctx.lineTo(7, -1.2);
      ctx.stroke();

      // Tubuh melengkung menggeliat
      ctx.beginPath();
      ctx.moveTo(-11, -8.5);
      ctx.quadraticCurveTo(-1, -6, 9.5, -16);
      ctx.quadraticCurveTo(14.5, -15, 11.5, -9);
      ctx.quadraticCurveTo(0, -2.5, -10, -4.5);
      ctx.closePath();
      ctx.fill();

      // Kepala rendah menikmati geliat
      const headX = -14.2;
      const headY = -10.4;
      ctx.beginPath();
      ctx.arc(headX, headY, 7.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(headX - 5.5, headY - 2.6);
      ctx.lineTo(headX - 6.6, headY - 11.4);
      ctx.lineTo(headX - 0.8, headY - 6.6);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(headX + 5.6, headY - 2.6);
      ctx.lineTo(headX + 7.2, headY - 11.2);
      ctx.lineTo(headX + 1.2, headY - 6.6);
      ctx.closePath();
      ctx.fill();

      // Mata senang (^ ^)
      ctx.strokeStyle = "#f4cf7a";
      ctx.lineWidth = 1.35;
      [-2.8, 2.2].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(headX + ox, headY + 0.6, 1.8, Math.PI, 0);
        ctx.stroke();
      });
    } else {
      // Pose duduk / berteduh di dermaga
      const tuck = mode === "shelter" ? 2.1 : 0;
      const bob = isHappy && !reducedMotion ? Math.sin(sceneClockSec * 14) * 1.4 : 0;
      const tailWag = Math.sin(catState.tailPhase) * (isHappy ? 9 : 4.5);

      // Ekor melengkung halus
      ctx.strokeStyle = catBodyColor;
      ctx.lineWidth = 4.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(9, -5);
      ctx.quadraticCurveTo(25.5, -7 + tailWag * 0.35, 22 + tailWag * 0.45, -22 + tuck);
      ctx.stroke();

      // Badan duduk
      ctx.fillStyle = catBodyColor;
      ctx.beginPath();
      ctx.ellipse(1, -12 + tuck * 0.45 + bob * 0.4, 11.4, 12.8 - tuck * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kepala
      const headX = -2;
      const headY = -27 + tuck + bob;
      ctx.beginPath();
      ctx.arc(headX, headY, 9.1, 0, Math.PI * 2);
      ctx.fill();

      // Telinga kiri & kanan (dengan kedutan ringan)
      ctx.beginPath();
      ctx.moveTo(headX - 8.4, headY - 3);
      ctx.lineTo(headX - 10.4 - earTwitch * 0.4, headY - 14.4 + earTwitch);
      ctx.lineTo(headX - 1.5, headY - 8.4);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(headX + 8.4, headY - 3);
      ctx.lineTo(headX + 10.4, headY - 14.4);
      ctx.lineTo(headX + 1.5, headY - 8.4);
      ctx.closePath();
      ctx.fill();

      // Mata mengikuti pointer (terkoreksi arah hadap) + kedipan / senang
      const headWorldX = cx + headX * dir * sc;
      const headWorldY = py - 1 + headY * sc;
      const lookDx = clamp(((pointer.x - headWorldX) * dir) / 260, -1.4, 1.4);
      const lookDy = clamp((pointer.y - headWorldY) / 260, -1, 1);

      ctx.strokeStyle = "#f4cf7a";
      ctx.fillStyle = "#f4cf7a";
      ctx.lineWidth = 1.4;
      if (isHappy) {
        [-3.4, 3.4].forEach((ox) => {
          ctx.beginPath();
          ctx.arc(headX + ox, headY + 0.5, 2.1, Math.PI, 0);
          ctx.stroke();
        });
      } else if (blinking) {
        [-3.4, 3.4].forEach((ox) => {
          ctx.beginPath();
          ctx.moveTo(headX + (ox - 1.8), headY);
          ctx.lineTo(headX + (ox + 1.8), headY);
          ctx.stroke();
        });
      } else {
        [-3.4, 3.4].forEach((ox) => {
          ctx.beginPath();
          ctx.arc(headX + ox + lookDx, headY + lookDy, 1.65, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }

    ctx.restore();

    // Partikel kucing (hati, zzz tidur, dan bara api unggun)
    for (const pt of catParticles) {
      const p = pt.life / pt.maxLife;
      const fade = p < 0.16 ? p / 0.16 : 1 - (p - 0.16) / 0.84;
      const alpha = clamp(fade, 0, 1);
      if (pt.type === "heart") {
        ctx.fillStyle = pt.warmGold
          ? `rgba(247, 212, 134, ${(alpha * 0.92).toFixed(3)})`
          : `rgba(246, 173, 166, ${(alpha * 0.92).toFixed(3)})`;
        drawHeartShape(pt.x, pt.y, pt.size * (0.85 + p * 0.3));
      } else if (pt.type === "zzz") {
        ctx.fillStyle = `rgba(246, 239, 226, ${(alpha * 0.72).toFixed(3)})`;
        ctx.font = `italic 600 ${Math.round(pt.size * (0.85 + p * 0.3))}px "Cormorant Garamond", Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("z", pt.x, pt.y);
      } else if (pt.type === "ember") {
        ctx.fillStyle = pt.warmGold
          ? `rgba(255, 216, 132, ${(alpha * 0.85).toFixed(3)})`
          : `rgba(255, 146, 72, ${(alpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 - p * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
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
      const bubbleOffset = mode === "sleep" ? 42 : mode === "stretch" ? 46 : 66;
      const by = py - bubbleOffset * sc;

      ctx.fillStyle = "rgba(10, 22, 27, 0.8)";
      ctx.strokeStyle = "rgba(226, 194, 120, 0.55)";
      ctx.lineWidth = 1;
      fillRoundRectSafe(bx, by, bw, bh, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f6efe2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(catState.bubbleText, bx + bw / 2, by + bh / 2 + 0.5);
    }
    ctx.restore();
  }

  function updateCatBehavior(dt, s) {
    const sc = catGeom.scale || 1;
    const isHappy = sceneClockSec < catState.happyUntil;
    const shouldShelter = s.rainIntensity > 0.25 || s.isStorm;
    const fireWarm = clamp(ambientMixer.fire || 0, 0, 1) > 0.05;
    const idleSec = sceneClockSec - catState.lastInteractAt;
    const shouldSleep = !isHappy && !catState.userCalledTarget && (isZen || (s.isNight && !s.isStorm && idleSec > 20));

    // Ekor, kedipan, napas tidur, dan kedutan telinga
    catState.tailPhase += dt * (isHappy ? 5.4 : catState.mode === "sleep" ? 0.5 : 1.9);
    catState.sleepPhase += dt * 1.45;
    if (sceneClockSec >= catState.nextBlinkAt) {
      catState.blinkUntil = sceneClockSec + 0.14;
      catState.nextBlinkAt = sceneClockSec + 3 + Math.random() * 4;
    }
    if (sceneClockSec >= catState.nextEarTwitchAt) {
      catState.earTwitchUntil = sceneClockSec + 0.22;
      catState.nextEarTwitchAt = sceneClockSec + 4.5 + Math.random() * 6;
    }

    // Bara api unggun naik perlahan bila kanal Api Unggun aktif
    if (fireWarm && sceneClockSec >= catState.nextEmberAt) {
      spawnFireEmber(catGeom.fireX, catGeom.pierY - 7 * sc);
      catState.nextEmberAt = sceneClockSec + Math.max(0.18, 0.55 - ambientMixer.fire * 0.34);
    }

    // Prioritas 1: Saat hujan/badai, arahkan kucing berjalan berteduh di bawah kanopi dermaga
    const shelterSpot = clamp(catGeom.shelterX - 10 * sc, catGeom.catMinX, catGeom.catMaxX);
    if (shouldShelter && !catState.userCalledTarget && !isHappy) {
      if (Math.abs(catState.x - shelterSpot) > 6 * sc) {
        catState.targetX = shelterSpot;
        catState.facing = shelterSpot >= catState.x ? 1 : -1;
        catState.mode = "walk";
      }
    }

    if (catState.mode === "walk") {
      // Selesaikan perjalanan ke targetX
      const diff = catState.targetX - catState.x;
      const speed = (shouldShelter ? 58 : 42) * sc;
      if (Math.abs(diff) <= speed * dt + 1) {
        catState.x = catState.targetX;
        const wasCalled = catState.userCalledTarget;
        catState.userCalledTarget = false;
        if (shouldShelter && Math.abs(catState.x - catGeom.shelterX) < 28 * sc) {
          catState.mode = isZen ? "sleep" : "shelter";
          catState.facing = -1;
        } else if (wasCalled) {
          catState.mode = "sit";
          catState.facing = -1;
          catState.happyUntil = Math.max(catState.happyUntil, sceneClockSec + 1.4);
          spawnCatHeart(catState.x, catGeom.pierY - 34 * sc, 1);
        } else {
          catState.mode = shouldSleep ? "sleep" : "sit";
          if (fireWarm && Math.abs(catState.x - catGeom.fireX) < 52 * sc) {
            catState.facing = catGeom.fireX < catState.x ? -1 : 1;
          }
        }
        catState.nextDecisionAt = sceneClockSec + 6 + Math.random() * 7;
      } else {
        catState.facing = diff >= 0 ? 1 : -1;
        catState.x += Math.sign(diff) * speed * dt;
        catState.walkPhase += dt * (shouldShelter ? 11 : 8.5);
      }
    } else if (shouldShelter && !catState.userCalledTarget && !isHappy && Math.abs(catState.x - shelterSpot) <= 6 * sc) {
      if (isZen) {
        if (catState.mode !== "sleep") {
          catState.mode = "sleep";
          catState.nextZzzAt = sceneClockSec + 1.4;
        }
        catState.facing = -1;
        if (sceneClockSec >= catState.nextZzzAt) {
          spawnCatZzz(catState.x - 8 * sc, catGeom.pierY - 22 * sc);
          catState.nextZzzAt = sceneClockSec + 2.1 + Math.random() * 0.9;
        }
      } else {
        catState.mode = "shelter";
        catState.facing = -1;
      }
    } else if (catState.mode === "stretch") {
      if (sceneClockSec >= catState.stretchUntil) {
        catState.mode = shouldShelter ? "shelter" : "sit";
        catState.nextDecisionAt = sceneClockSec + 5 + Math.random() * 6;
      }
    } else if (shouldSleep) {
      if (catState.mode !== "sleep") {
        catState.mode = "sleep";
        catState.nextZzzAt = sceneClockSec + 1.4;
      }
      if (sceneClockSec >= catState.nextZzzAt) {
        spawnCatZzz(catState.x + (catState.facing === 1 ? 8 : -8) * sc, catGeom.pierY - 22 * sc);
        catState.nextZzzAt = sceneClockSec + 2.1 + Math.random() * 0.9;
      }
    } else {
      // Mode sadar & tenang (sit / shelter -> selesai hujan)
      if (catState.mode === "sleep" || (catState.mode === "shelter" && !shouldShelter)) {
        catState.mode = "stretch";
        catState.stretchUntil = sceneClockSec + 1.45;
        catState.nextDecisionAt = sceneClockSec + 6 + Math.random() * 5;
      } else if (!isHappy && sceneClockSec >= catState.nextDecisionAt) {
        const span = catGeom.catMaxX - catGeom.catMinX;
        const roll = Math.random();
        if (span > 32 * sc && roll < 0.62) {
          let nextX = catGeom.catMinX + Math.random() * span;
          if (fireWarm && Math.random() < 0.55) {
            nextX = clamp(catGeom.fireX + 28 * sc, catGeom.catMinX, catGeom.catMaxX);
          }
          if (Math.abs(nextX - catState.x) > 18 * sc) {
            catState.targetX = nextX;
            catState.facing = nextX >= catState.x ? 1 : -1;
            catState.mode = "walk";
          } else {
            catState.mode = "stretch";
            catState.stretchUntil = sceneClockSec + 1.4;
          }
        } else if (roll < 0.82) {
          catState.mode = "stretch";
          catState.stretchUntil = sceneClockSec + 1.4;
        } else {
          catState.facing = catState.facing === -1 && Math.random() < 0.35 ? 1 : -1;
        }
        catState.nextDecisionAt = sceneClockSec + 7 + Math.random() * 8;
      }
    }

    // Sinkronkan koordinat hit-test & rendering kucing
    catGeom.x = catState.x;
    catGeom.y = catGeom.pierY - (catState.mode === "sleep" ? 13 : 22) * sc;

    // Update partikel kucing (hati, zzz, bara)
    for (let i = catParticles.length - 1; i >= 0; i--) {
      const pt = catParticles[i];
      pt.life += dt;
      pt.x += (pt.vx + Math.sin(sceneClockSec * 3.1 + pt.swayPhase) * 9) * dt;
      pt.y += pt.vy * dt;
      if (pt.life >= pt.maxLife) catParticles.splice(i, 1);
    }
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
        catState.earTwitchUntil = sceneClockSec + 0.35;
        playThunderRumble();
      }
      lightningAlpha = Math.max(0, lightningAlpha - dt * 2.8);
    } else {
      lightningAlpha = 0;
    }

    // Perilaku & animasi kucing siluet interaktif
    updateCatBehavior(dt, s);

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
    const hitR = 38 * catGeom.scale;
    return Math.hypot(x - catGeom.x, y - catGeom.y) <= hitR;
  }

  function isOverPier(x, y) {
    const sc = catGeom.scale || 1;
    return (
      x >= catGeom.pierLeft - 6 * sc &&
      x <= catGeom.pierRight &&
      y >= catGeom.pierY - 28 * sc &&
      y <= catGeom.pierY + 22 * sc
    );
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
    catState.strokeAccum = 0;

    if (isOverCat(x, y)) {
      petCat();
      return;
    }

    if (isOverPier(x, y)) {
      callCatToPier(x);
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

    const overInteractive =
      isOverCat(x, y) || isOverPier(x, y) || isOverSun(x, y) || isOverMoon(x, y);
    canvas.style.cursor = overInteractive ? "pointer" : "crosshair";

    if (!pointer.down) return;

    const dist = Math.hypot(dx, dy);
    if (isOverCat(x, y)) {
      strokeCat(x, y, dist);
      return;
    }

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
    if (dist > 28 && y < waterY * 0.65 && now - pointer.lastSwipeStarAt > 600) {
      pointer.lastSwipeStarAt = now;
      const speed = Math.max(260, Math.min(540, dist * 14));
      const ang = Math.atan2(dy, dx);
      launchShootingStar(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed, true);
    }
  });

  function releasePointer() {
    pointer.down = false;
    catState.strokeAccum = 0;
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

  if (mixRainSlider) {
    mixRainSlider.addEventListener("input", (e) => setAmbientChannel("rain", e.target.value));
  }
  if (mixWindSlider) {
    mixWindSlider.addEventListener("input", (e) => setAmbientChannel("wind", e.target.value));
  }
  if (mixCricketsSlider) {
    mixCricketsSlider.addEventListener("input", (e) => setAmbientChannel("crickets", e.target.value));
  }
  if (mixFireSlider) {
    mixFireSlider.addEventListener("input", (e) => setAmbientChannel("fire", e.target.value));
  }
  ambientPresetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyAmbientPreset(btn.dataset.ambientPreset);
    });
  });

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
    if (open && musicSearchPanel && !musicSearchPanel.hidden) {
      setMusicSearchOpen(false);
    }
    renderPomodoroUI();
  }

  /* ---------------- Cari Lagu (YouTube + Katalog Lokal) ---------------- */

  function setSearchStatus(msg, isError = false) {
    if (!ytSearchStatus) return;
    ytSearchStatus.textContent = msg;
    ytSearchStatus.classList.toggle("is-error", Boolean(isError));
  }

  function syncMusicOverrideUI() {
    const hasManual = Boolean(ytState.active || manualCatalogTrackId);
    if (musicAutoBtn) musicAutoBtn.hidden = !hasManual;
    if (musicSearchToggleBtn) {
      musicSearchToggleBtn.classList.toggle("has-override", hasManual);
    }
  }

  function updateYouTubeMiniUI() {
    if (ytMiniCard) {
      ytMiniCard.hidden = !ytState.active;
    }
    if (ytState.active && ytState.track) {
      if (ytMiniTitle) ytMiniTitle.textContent = ytState.track.title || "Lagu YouTube";
      if (ytMiniChannel) ytMiniChannel.textContent = ytState.track.channel || "YouTube";
      if (ytMiniBadge) ytMiniBadge.textContent = ytState.playing ? "YouTube · Putar" : "YouTube · Jeda";
      if (ytPlayPauseBtn) ytPlayPauseBtn.textContent = ytState.playing ? "Jeda" : "Putar";
    }
    syncMusicOverrideUI();
    updateNowPlayingUI();
  }

  function setMusicSearchOpen(open) {
    if (!musicSearchPanel || !musicSearchToggleBtn) return;
    const nextOpen = Boolean(open);
    musicSearchPanel.hidden = !nextOpen;
    musicSearchToggleBtn.setAttribute("aria-expanded", String(nextOpen));
    if (nextOpen) {
      if (pomoPanel && !pomoPanel.hidden) setPomoPanelOpen(false);
      if (envDrawer && !envDrawer.hidden) {
        envDrawer.hidden = true;
        drawerToggleBtn.setAttribute("aria-expanded", "false");
      }
      renderLocalSearchMatches(ytSearchInput ? ytSearchInput.value : "");
      if (ytSearchInput) {
        setTimeout(() => {
          if (musicSearchPanel && !musicSearchPanel.hidden) ytSearchInput.focus();
        }, 40);
      }
    }
  }

  function extractYouTubeVideoId(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;
    try {
      const parsed = new URL(text);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (host === "youtu.be") {
        const seg = parsed.pathname.split("/").filter(Boolean)[0] || "";
        return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
      }
      if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
        const vParam = parsed.searchParams.get("v");
        if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (parts.length >= 2 && ["embed", "shorts", "live", "v"].includes(parts[0])) {
          return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
        }
      }
    } catch {
      // Bukan URL valid — perlakukan sebagai kata kunci pencarian biasa
    }
    return null;
  }

  function loadYouTubeIframeAPI() {
    if (window.YT && typeof window.YT.Player === "function") {
      return Promise.resolve(window.YT);
    }
    if (ytState.apiPromise) return ytState.apiPromise;

    ytState.apiPromise = new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          ytState.apiPromise = null;
          reject(new Error("YouTube player timeout"));
        }
      }, 12000);

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prevReady === "function") {
          try {
            prevReady();
          } catch {
            // Abaikan error callback sebelumnya
          }
        }
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(window.YT);
        }
      };

      const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            ytState.apiPromise = null;
            reject(new Error("Gagal memuat YouTube IFrame API"));
          }
        };
        document.head.appendChild(script);
      }
    });

    return ytState.apiPromise;
  }

  function refreshYouTubeMetadataFromPlayer() {
    if (!ytState.active || !ytState.track || !ytState.player) return;
    try {
      if (typeof ytState.player.getVideoData === "function") {
        const vd = ytState.player.getVideoData();
        if (vd && vd.title && ytState.track.isDirectLink) {
          ytState.track.title = vd.title;
          if (vd.author) ytState.track.channel = vd.author;
          ytState.track.isDirectLink = false;
          updateYouTubeMiniUI();
        }
      }
    } catch {
      // Abaikan bila metadata belum tersedia
    }
  }

  function stopLocalDecksForYouTube() {
    clearLoopGap();
    abortActivePrefetch();
    manualCatalogTrackId = null;
    if (!deckA.el.paused) fadeDeckOut(deckA, 1.0, true);
    if (!deckB.el.paused) fadeDeckOut(deckB, 1.0, true);
  }

  function returnToAutomaticMusic(fromEnded = false) {
    const wasYt = ytState.active;
    const wasManualLocal = Boolean(manualCatalogTrackId);
    ytState.active = false;
    ytState.playing = false;
    ytState.track = null;
    manualCatalogTrackId = null;

    if (ytState.player && ytState.ready) {
      try {
        if (typeof ytState.player.stopVideo === "function") {
          ytState.player.stopVideo();
        }
      } catch {
        // Abaikan bila iframe sedang dibersihkan
      }
    }

    updateYouTubeMiniUI();
    renderLocalSearchMatches(ytSearchInput ? ytSearchInput.value : "");
    renderYouTubeResults(ytState.lastResults);

    if (soundEnabled && (wasYt || wasManualLocal)) {
      if (wasManualLocal && !activeDeck.el.paused) {
        const outgoing = activeDeck;
        const standby = activeDeck === deckA ? deckB : deckA;
        fadeDeckOut(outgoing, 1.4, true);
        activeDeck = standby;
      }
      syncMusicSchedule(true);
    }

    if (fromEnded) {
      announce("Lagu YouTube selesai. Kembali ke musik jadwal otomatis.");
    } else if (wasYt || wasManualLocal) {
      announce("Kembali ke musik jadwal otomatis.");
    }
  }

  function playManualCatalogTrack(track) {
    if (!track) return;
    if (ytState.active) {
      ytState.active = false;
      ytState.playing = false;
      ytState.track = null;
      if (ytState.player && ytState.ready) {
        try {
          if (typeof ytState.player.stopVideo === "function") ytState.player.stopVideo();
        } catch {
          // Abaikan
        }
      }
    }
    if (!soundEnabled) {
      setSoundEnabled(true);
    } else {
      ensureAudio();
    }

    manualCatalogTrackId = track.id;
    const outgoing = activeDeck;
    const standby = activeDeck === deckA ? deckB : deckA;
    if (!outgoing.el.paused) {
      fadeDeckOut(outgoing, 1.4, true);
      activeDeck = standby;
    }
    startDeckWithTrack(activeDeck, track, 1.8);
    updateYouTubeMiniUI();
    renderLocalSearchMatches(ytSearchInput ? ytSearchInput.value : "");
    renderYouTubeResults(ytState.lastResults);
    setSearchStatus(`Memutar dari katalog Piscok: ${track.title}`);
    announce(`Memutar ${track.title}`);
  }

  function playYouTubeTrack(item) {
    if (!item || !item.videoId) return;
    stopLocalDecksForYouTube();

    ytState.active = true;
    ytState.playing = true;
    ytState.track = {
      videoId: item.videoId,
      title: item.title || `Lagu YouTube (${item.videoId})`,
      channel: item.channel || "YouTube",
      thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`,
      isDirectLink: Boolean(item.isDirectLink),
    };

    if (!soundEnabled) {
      if (userVolume <= 0) userVolume = lastNonZeroVolume > 0 ? lastNonZeroVolume : 0.8;
      soundEnabled = true;
      ensureAudio();
      applyUserVolume(true);
      syncAudioAmbience();
      updateSoundUI();
    }

    updateYouTubeMiniUI();
    renderLocalSearchMatches(ytSearchInput ? ytSearchInput.value : "");
    renderYouTubeResults(ytState.lastResults);
    setSearchStatus(`Memutar dari YouTube: ${ytState.track.title}`);
    announce(`Memutar ${ytState.track.title} dari YouTube.`);

    if (!ytPlayerMount) return;

    if (ytState.player && ytState.ready) {
      try {
        ytState.player.loadVideoById(item.videoId);
        syncYouTubeVolume();
        return;
      } catch {
        ytState.player = null;
        ytState.ready = false;
      }
    }

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (!ytState.active || !ytState.track || !ytPlayerMount) return;
        const playerVars = {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        };
        if (window.location && /^https?:$/i.test(window.location.protocol)) {
          playerVars.origin = window.location.origin;
        }
        ytState.ready = false;
        ytState.player = new YT.Player(ytPlayerMount, {
          host: "https://www.youtube-nocookie.com",
          videoId: ytState.track.videoId,
          playerVars,
          events: {
            onReady: () => {
              ytState.ready = true;
              syncYouTubeVolume();
              refreshYouTubeMetadataFromPlayer();
              if (soundEnabled && ytState.active && ytState.player && typeof ytState.player.playVideo === "function") {
                try {
                  ytState.player.playVideo();
                } catch {
                  // Browser mobile bisa meminta tap langsung pada mini-player
                }
              }
            },
            onStateChange: (ev) => {
              const st = ev && ev.data;
              if (st === 1) {
                ytState.playing = true;
                syncYouTubeVolume();
                refreshYouTubeMetadataFromPlayer();
                updateYouTubeMiniUI();
              } else if (st === 2) {
                ytState.playing = false;
                updateYouTubeMiniUI();
              } else if (st === 0) {
                returnToAutomaticMusic(true);
              }
            },
            onError: () => {
              ytState.playing = false;
              updateYouTubeMiniUI();
              setSearchStatus(
                "Video ini tidak mengizinkan pemutaran embed. Pilih hasil lain dari daftar.",
                true
              );
            },
          },
        });
      })
      .catch(() => {
        ytState.playing = false;
        updateYouTubeMiniUI();
        setSearchStatus(
          "Pemutar YouTube gagal dimuat (cek koneksi atau ad-blocker). Klik Otomatis untuk kembali ke lagu lokal.",
          true
        );
      });
  }

  function toggleYouTubePlayPause() {
    if (!ytState.active || !ytState.player || !ytState.ready) return;
    try {
      if (ytState.playing) {
        if (typeof ytState.player.pauseVideo === "function") ytState.player.pauseVideo();
        ytState.playing = false;
      } else {
        if (!soundEnabled) setSoundEnabled(true);
        syncYouTubeVolume();
        if (typeof ytState.player.playVideo === "function") ytState.player.playVideo();
        ytState.playing = true;
      }
      updateYouTubeMiniUI();
    } catch {
      // Abaikan bila player belum siap
    }
  }

  function readCachedYouTubeSearch(normQ) {
    if (ytState.memCache.has(normQ)) {
      return ytState.memCache.get(normQ);
    }
    try {
      const raw = sessionStorage.getItem(`${YT_CACHE_PREFIX}${normQ}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        ytState.memCache.set(normQ, parsed);
        return parsed;
      }
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
    return null;
  }

  function writeCachedYouTubeSearch(normQ, items) {
    ytState.memCache.set(normQ, items);
    try {
      sessionStorage.setItem(`${YT_CACHE_PREFIX}${normQ}`, JSON.stringify(items));
    } catch {
      // Abaikan jika kuota sessionStorage penuh
    }
  }

  function renderLocalSearchMatches(queryRaw) {
    if (!localSearchSection || !localSearchResults) return;
    const q = String(queryRaw || "").trim().toLowerCase();
    const matches = q
      ? trackCatalog.filter((t) => {
          const hay = `${t.title} ${t.id} ${(t.moods || []).join(" ")}`.toLowerCase();
          return hay.includes(q);
        })
      : trackCatalog.slice(0, 6);

    localSearchResults.textContent = "";
    if (!matches.length) {
      localSearchSection.hidden = true;
      return;
    }

    localSearchSection.hidden = false;
    matches.slice(0, 6).forEach((track) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "music-result-btn";
      const isPlayingThis = Boolean(
        !ytState.active && activeDeck && !activeDeck.el.paused && activeDeck.trackId === track.id
      );
      if (isPlayingThis) btn.classList.add("is-playing");

      const thumb = document.createElement("span");
      thumb.className = "music-result-thumb music-result-thumb--local";
      thumb.setAttribute("aria-hidden", "true");
      thumb.textContent = "♪";

      const info = document.createElement("span");
      info.className = "music-result-info";
      const titleEl = document.createElement("span");
      titleEl.className = "music-result-title";
      titleEl.textContent = track.title;
      const subEl = document.createElement("span");
      subEl.className = "music-result-sub";
      subEl.textContent = `Katalog · ${(track.moods || []).join(", ")}`;
      info.appendChild(titleEl);
      info.appendChild(subEl);

      const action = document.createElement("span");
      action.className = "music-result-play";
      action.textContent = isPlayingThis ? "Diputar" : "Putar";

      btn.appendChild(thumb);
      btn.appendChild(info);
      btn.appendChild(action);
      btn.addEventListener("click", () => playManualCatalogTrack(track));
      li.appendChild(btn);
      localSearchResults.appendChild(li);
    });
  }

  function renderYouTubeResults(items) {
    if (!ytSearchSection || !ytSearchResults) return;
    ytSearchResults.textContent = "";
    if (!Array.isArray(items) || !items.length) {
      ytSearchSection.hidden = true;
      return;
    }

    ytSearchSection.hidden = false;
    items.forEach((item) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "music-result-btn";
      const isPlayingThis = Boolean(ytState.active && ytState.track && ytState.track.videoId === item.videoId);
      if (isPlayingThis) btn.classList.add("is-playing");

      const img = document.createElement("img");
      img.className = "music-result-thumb";
      img.src = item.thumbnail;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";

      const info = document.createElement("span");
      info.className = "music-result-info";
      const titleEl = document.createElement("span");
      titleEl.className = "music-result-title";
      titleEl.textContent = item.title;
      const subEl = document.createElement("span");
      subEl.className = "music-result-sub";
      subEl.textContent = item.channel;
      info.appendChild(titleEl);
      info.appendChild(subEl);

      const action = document.createElement("span");
      action.className = "music-result-play";
      action.textContent = isPlayingThis ? "Diputar" : "Putar";

      btn.appendChild(img);
      btn.appendChild(info);
      btn.appendChild(action);
      btn.addEventListener("click", () => playYouTubeTrack(item));
      li.appendChild(btn);
      ytSearchResults.appendChild(li);
    });
  }

  async function runYouTubeSearch(rawInput) {
    const query = String(rawInput || "").trim();
    if (!query) {
      setSearchStatus("Ketik judul lagu/artis atau tempel link YouTube.");
      return;
    }

    // Jika user menempel link YouTube langsung -> putar langsung (0 kuota Search API!)
    const directId = extractYouTubeVideoId(query);
    if (directId) {
      playYouTubeTrack({
        videoId: directId,
        title: `Lagu YouTube (${directId})`,
        channel: "Link langsung YouTube",
        thumbnail: `https://i.ytimg.com/vi/${directId}/mqdefault.jpg`,
        isDirectLink: true,
      });
      return;
    }

    if (query.length < 2) {
      setSearchStatus("Masukkan minimal 2 huruf untuk mencari di YouTube.", true);
      return;
    }

    const normQ = query.replace(/\s+/g, " ").toLowerCase();
    const cachedItems = readCachedYouTubeSearch(normQ);
    if (cachedItems) {
      ytState.lastResults = cachedItems;
      renderYouTubeResults(cachedItems);
      setSearchStatus(`Menampilkan ${cachedItems.length} hasil YouTube (cache sesi).`);
      return;
    }

    if (ytState.searchAbort) {
      try {
        ytState.searchAbort.abort();
      } catch {
        // Abaikan
      }
      ytState.searchAbort = null;
    }

    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    ytState.searchAbort = ctrl;
    if (ytSearchSubmitBtn) ytSearchSubmitBtn.disabled = true;
    setSearchStatus(`Mencari "${query}" di YouTube…`);

    try {
      const searchUrl = `${YT_SEARCH_ENDPOINT}?q=${encodeURIComponent(query)}&limit=6`;
      const res = await fetch(searchUrl, ctrl ? { signal: ctrl.signal } : {});
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok || !data || !data.ok) {
        const errMsg =
          (data && data.error) ||
          "Pencarian YouTube sedang tidak tersedia. Kamu tetap bisa menempel link YouTube langsung.";
        setSearchStatus(errMsg, true);
        return;
      }

      const items = Array.isArray(data.items) ? data.items : [];
      ytState.lastResults = items;
      renderYouTubeResults(items);
      if (items.length) {
        writeCachedYouTubeSearch(normQ, items);
        setSearchStatus(
          data.cached
            ? `Menampilkan ${items.length} hasil YouTube (cache server).`
            : `Menampilkan ${items.length} hasil YouTube.`
        );
      } else {
        setSearchStatus(`Tidak ada hasil YouTube yang bisa diputar untuk "${query}".`);
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      setSearchStatus(
        "Gagal menghubungi server pencarian. Cek koneksi internet atau tempel link YouTube langsung.",
        true
      );
    } finally {
      if (ytState.searchAbort === ctrl) ytState.searchAbort = null;
      if (ytSearchSubmitBtn) ytSearchSubmitBtn.disabled = false;
    }
  }

  if (musicSearchToggleBtn) {
    musicSearchToggleBtn.addEventListener("click", () => {
      setMusicSearchOpen(musicSearchPanel ? musicSearchPanel.hidden : false);
    });
  }
  if (musicSearchCloseBtn) {
    musicSearchCloseBtn.addEventListener("click", () => setMusicSearchOpen(false));
  }
  if (musicAutoBtn) {
    musicAutoBtn.addEventListener("click", () => returnToAutomaticMusic(false));
  }
  if (ytReturnAutoBtn) {
    ytReturnAutoBtn.addEventListener("click", () => returnToAutomaticMusic(false));
  }
  if (ytPlayPauseBtn) {
    ytPlayPauseBtn.addEventListener("click", toggleYouTubePlayPause);
  }
  if (ytSearchInput) {
    ytSearchInput.addEventListener("input", () => {
      renderLocalSearchMatches(ytSearchInput.value);
    });
  }
  if (ytSearchForm) {
    ytSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      runYouTubeSearch(ytSearchInput ? ytSearchInput.value : "");
    });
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
    if (isZen && musicSearchPanel && !musicSearchPanel.hidden) {
      setMusicSearchOpen(false);
    }
    if (isZen) {
      catState.userCalledTarget = false;
      catState.happyUntil = 0;
      const s = activeScene || computeActiveSnapshot();
      if (!(s.rainIntensity > 0.25 || s.isStorm)) {
        catState.targetX = catState.x;
        catState.mode = "sleep";
        catState.nextZzzAt = sceneClockSec + 1.0;
      }
    } else if (catState.mode === "sleep") {
      catState.lastInteractAt = sceneClockSec;
      catState.mode = "stretch";
      catState.stretchUntil = sceneClockSec + 1.35;
    }
    if (reducedMotion) renderFrame(0);
  }

  zenToggleBtn.addEventListener("click", () => setZenMode(!isZen));

  lanternBtn.addEventListener("click", () => {
    releaseLantern(undefined, undefined, true);
  });

  starBtn.addEventListener("click", () => {
    launchShootingStar(undefined, undefined, undefined, undefined, true);
  });

  catBtn.addEventListener("click", () => petCat());

  drawerToggleBtn.addEventListener("click", () => {
    const nextOpen = envDrawer.hidden;
    envDrawer.hidden = !nextOpen;
    drawerToggleBtn.setAttribute("aria-expanded", String(nextOpen));
    if (nextOpen && pomoPanel && !pomoPanel.hidden) {
      setPomoPanelOpen(false);
    }
    if (nextOpen && musicSearchPanel && !musicSearchPanel.hidden) {
      setMusicSearchOpen(false);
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
      else if (musicSearchPanel && !musicSearchPanel.hidden) {
        setMusicSearchOpen(false);
      } else if (pomoPanel && !pomoPanel.hidden) {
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
    if (!document.hidden) {
      if (soundEnabled && audioCtx && audioCtx.state !== "running" && typeof audioCtx.resume === "function") {
        audioCtx.resume().catch(() => {});
      }
      if (env.isLiveTime) {
        syncEnvironmentUI();
      }
      syncAudioAmbience(true);
    } else {
      // Bekukan modulasi parameter ambient sekali saat masuk background agar 0 churn di CPU HP
      syncAudioAmbience(true);
    }
    syncAnimationLoop();
  });

  motionQuery.addEventListener("change", (e) => {
    reducedMotion = e.matches;
    syncAnimationLoop();
  });

  // Inisialisasi awal
  loadAmbientMixerState();
  applyTrackCatalog(FALLBACK_TRACK_CATALOG);
  updateLayoutGeometry();
  const initialClk = getLocationClock();
  env.simQuarter = initialClk.hours * 4 + Math.floor(initialClk.minutes / 15);
  timeSlider.value = String(env.simQuarter);
  updateSoundUI();
  updateAmbientMixerUI();
  renderPomodoroUI();
  syncEnvironmentUI();
  if (window.PiscokLogger) {
    window.PiscokLogger.setContextProvider(() => {
      const snap = activeScene || computeActiveSnapshot();
      const loc = getActiveLocation();
      const activeTrack =
        activeDeck && !activeDeck.el.paused ? getTrackById(activeDeck.trackId) : null;
      const trackObj = activeTrack || currentScheduledTrack;
      const trackTitle =
        ytState.active && ytState.track
          ? `YT: ${ytState.track.title}`
          : trackObj
            ? trackObj.title
            : "";
      const modeText = isSimulationMode() ? "Simulasi" : "LIVE";
      const soundText = soundEnabled ? `ON ${Math.round(clamp(userVolume, 0, 1) * 100)}%` : "Mati";
      const gateText = locked ? "PIN Terkunci" : "Terbuka";
      return {
        locationPreset: loc ? loc.city : "",
        mood: ytState.active ? "youtube" : selectScheduledMood(snap),
        track: trackTitle,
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
    if (env.isLiveTime && !document.hidden) syncEnvironmentUI();
  }, 1000);

  setInterval(() => {
    if (!document.hidden) refreshAllLocationsWeather();
  }, WEATHER_REFRESH_MS);
})();
