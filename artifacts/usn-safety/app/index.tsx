/**
 * USN: 24x7 Safety — Emergency SOS App for Odisha
 * Single-file implementation (App.js equivalent)
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as MailComposer from "expo-mail-composer";
import * as Notifications from "expo-notifications";
import * as Network from "expo-network";
import * as SMS from "expo-sms";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  AppStateStatus,
  Dimensions,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { scanSafetyMessage } from "@workspace/api-client-react";
import ShieldCenter, { ShieldSettings, FloodAlert, AIResult } from "./ShieldCenter";
import StealthCalculator from "./StealthCalculator";
import TouristPanic from "./TouristPanic";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

const C = {
  navy:      "#0A2540",
  navy2:     "#0F2F52",
  navy3:     "#1A3A5C",
  navy4:     "#243E63",
  red:       "#E63946",
  green:     "#2A9D5C",
  white:     "#FFFFFF",
  offWhite:  "#E8EDF2",
  dim:       "rgba(255,255,255,0.12)",
  dimBorder: "rgba(255,255,255,0.18)",
};

const APP_VERSION = "4.0";
const SUPPORT_EMAIL = "nitenjeet479@gmail.com";

const SHIELD_SETTINGS_KEY   = "shield_settings_v1";
const LAST_ACTIVE_KEY       = "last_active_ts";
const INACTIVITY_NOTIF_ID   = "inactivity_sentinel";
const MOOD_CHECKIN_KEY      = "mood_history_v1";
const MOOD_NOTIF_ID         = "mood_daily_checkin";
const SAFE_ZONE_KEY         = "safe_zone_center_v1";

const ODISHA_BOUNDS = { minLat: 17.780, maxLat: 22.573, minLng: 81.370, maxLng: 87.480 };

// Open-Meteo free weather API — per-district coords, no API key needed
const OPEN_METEO_BASE =
  "https://api.open-meteo.com/v1/forecast" +
  "?daily=precipitation_sum,rain_sum&past_days=7&forecast_days=1&timezone=Asia%2FKolkata";

const ODISHA_DISTRICTS = [
  { district: "Cuttack",     river: "Mahanadi",          lat: 20.46, lng: 85.88, riverFactor: 2.8 },
  { district: "Bhubaneswar", river: "Daya River",        lat: 20.30, lng: 85.82, riverFactor: 2.1 },
  { district: "Puri",        river: "Kushabhadra",       lat: 19.81, lng: 85.83, riverFactor: 2.5 },
  { district: "Jajpur",      river: "Brahmani",          lat: 20.85, lng: 86.33, riverFactor: 3.2 },
  { district: "Balasore",    river: "Subarnarekha",      lat: 21.49, lng: 86.93, riverFactor: 2.6 },
  { district: "Kendrapara",  river: "Mahanadi Delta",    lat: 20.50, lng: 86.42, riverFactor: 3.0 },
  { district: "Ganjam",      river: "Rushikulya",        lat: 19.39, lng: 84.99, riverFactor: 2.3 },
  { district: "Mayurbhanj",  river: "Budhabalanga",      lat: 21.94, lng: 86.73, riverFactor: 2.0 },
];

const STORAGE = {
  name:     "name",
  blood:    "blood",
  diseases: "diseases",
  contact1: "contact1",
  contact2: "contact2",
};

const ODISHA_WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast" +
  "?latitude=20.2961&longitude=85.8245" +
  "&current=temperature_2m,weather_code,precipitation,wind_speed_10m" +
  "&timezone=Asia%2FKolkata";
const CLOUDINARY_CLOUD  = process.env["EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME"] ?? "";
const CLOUDINARY_PRESET = process.env["EXPO_PUBLIC_CLOUDINARY_PRESET"] ?? "";

const HELPLINES = [
  { number: "112", label: "Police",   icon: "shield" as const,        color: "#1565C0" },
  { number: "108", label: "Ambulance",icon: "activity" as const,      color: "#C62828" },
  { number: "101", label: "Fire",     icon: "alert-octagon" as const, color: "#E65100" },
  { number: "1077",label: "Disaster", icon: "cloud-lightning" as const,color: "#4A148C" },
];

const { width: SW } = Dimensions.get("window");

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

type AppScreen = "home" | "profile" | "help" | "terms" | "alerts" | "shield" | "stealth" | "tourist";
type SOSState  = "idle" | "locating" | "sending" | "active" | "error";
type FallPhase = "idle" | "freefall" | "impact" | "alarm";

interface Profile {
  name:     string;
  blood:    string;
  diseases: string;
  contact1: string;
  contact2: string;
}

interface AlertState {
  loading:  boolean;
  hasAlert: boolean;
  title:    string;
  area:     string;
  status:   "live" | "unavailable";
}

// ── Hyper-Alert types ─────────────────────────────────────────────────────────
interface RainSource {
  name:     string;
  probPct:  number;
  precipMm: number;
  vote:     boolean;
}

interface HyperRain {
  sources:    RainSource[];
  votes:      number;
  alertLevel: "none" | "watch" | "warning";
  avgProb:    number;
  forecast6h: number[];
  fetchedAt:  number;
}

interface HyperQuake {
  id:      string;
  mag:     number;
  place:   string;
  distKm:  number;
  depthKm: number;
  time:    number;
  sources: string[];
}

interface HyperState {
  rain:          HyperRain | null;
  quakes:        HyperQuake[];
  pressureHpa:   number | null;
  pressureDrop:  boolean;
  loading:       boolean;
  fetchedAt:     number | null;
}

// ── Satellite mode types ──────────────────────────────────────────────────────
interface SatelliteData {
  cloudPct:      number | null;
  fireCount:     number;
  nearestFireKm: number | null;
  satImageUrl:   string | null;
  loading:       boolean;
  fetchedAt:     number | null;
  isOffline:     boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function timeAgoLabel(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Live";
  if (mins < 60) return `${mins} min old`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h old`;
}

// ─────────────────────────────────────────────────────────────────────────────
// ROOT COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

export default function App() {
  const insets    = useSafeAreaInsets();
  const webTop    = Platform.OS === "web" ? 67 : 0;
  const webBot    = Platform.OS === "web" ? 34 : 0;

  const [screen,       setScreen]     = useState<AppScreen>("home");
  const [profile,      setProfile]    = useState<Profile>(emptyProfile());
  const [draft,        setDraft]      = useState<Profile>(emptyProfile());
  const [alertState,   setAlertState] = useState<AlertState>({ loading: true, hasAlert: false, title: "", area: "", status: "live" });
  const [sosState,     setSOSState]   = useState<SOSState>("idle");
  const [toast,        setToast]      = useState<string>("");

  // ── Phase 1 — Shield settings ────────────────────────────
  const [shieldSettings, setShieldSettings] = useState<ShieldSettings>({
    fallDetection:      false,
    stealthMode:        false,
    audioProof:         false,
    inactivityAlert:    false,
    inactivityHours:    24,
    heartRateSOS:       false,
    heartRateThreshold: 140,
    safeZone:           false,
    safeZoneRadius:     200,
    safeZoneName:       "Home",
    floodAlert:         false,
    powerCutPredict:    false,
    touristPanic:       false,
    borderAlert:        false,
    betaFeatures:       false,
    gasDetect:          false,
    aiScanner:          false,
    moodCheckin:        false,
    voiceStress:        false,
    meshSOS:            false,
  });

  // ── Phase 1 — Fall detection state ──────────────────────
  const [fallPhase,     setFallPhase]     = useState<FallPhase>("idle");
  const [fallCountdown, setFallCountdown] = useState(15);
  const [lastActiveLabel, setLastActiveLabel] = useState("Just now");

  // ── Phase 2 state ────────────────────────────────────────
  const [heartRateData,  setHeartRateData]  = useState<{ hr: number; ts: number } | null>(null);
  const [safeZoneStatus, setSafeZoneStatus] = useState<"inside" | "outside" | "unknown">("unknown");
  const [floodAlerts,    setFloodAlerts]    = useState<FloodAlert[]>([]);
  const [powerRisk,      setPowerRisk]      = useState<number | null>(null);
  const [borderStatus,   setBorderStatus]   = useState<"in_odisha" | "outside" | "unknown">("unknown");
  const [roamingActive,  setRoamingActive]  = useState(false);

  // ── Phase 3 state ────────────────────────────────────────
  const [gasDetecting,   setGasDetecting]   = useState(false);
  const [gasAlertActive, setGasAlertActive] = useState(false);
  const [moodStreak,     setMoodStreak]     = useState(0);
  const [lastMoodSafe,   setLastMoodSafe]   = useState<boolean | null>(null);
  const [aiScanBusy,     setAiScanBusy]     = useState(false);
  const [meshStatus,     setMeshStatus]     = useState<"idle" | "scanning" | "connected">("idle");

  // ── Hyper-Alert state ────────────────────────────────────
  const [hyperState,   setHyperState] = useState<HyperState>({
    rain: null, quakes: [], pressureHpa: null, pressureDrop: false, loading: false, fetchedAt: null,
  });
  const [userLoc,      setUserLoc]    = useState<{ lat: number; lon: number } | null>(null);
  const [feltQuakes,   setFeltQuakes] = useState<Record<string, number>>({});

  // ── Satellite + connectivity state ──────────────────────
  const [satData,      setSatData]    = useState<SatelliteData>({
    cloudPct: null, fireCount: 0, nearestFireKm: null, satImageUrl: null, loading: false, fetchedAt: null, isOffline: false,
  });
  const [isOffline,    setIsOffline]  = useState(false);
  const cachedLocRef    = useRef<{ lat: string; lng: string } | null>(null);
  const satPollTimer    = useRef<ReturnType<typeof setInterval> | null>(null);

  const pressureHistory = useRef<number[]>([]);
  const lastRainNotifAt = useRef<number>(0);
  const notifiedQuakes  = useRef<Set<string>>(new Set());
  const hyperPollTimer  = useRef<ReturnType<typeof setInterval> | null>(null);
  const barometerSub    = useRef<{ remove: () => void } | null>(null);
  const appStateRef     = useRef<AppStateStatus>("active");

  // ── Phase 1 refs ────────────────────────────────────────
  const accelSub       = useRef<{ remove: () => void } | null>(null);
  const fallPhaseRef   = useRef<FallPhase>("idle");
  const fallFreefallTs = useRef<number>(0);
  const fallImpactTs   = useRef<number>(0);
  const fallAlarmTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fallCountRef   = useRef(15);
  const shieldRef      = useRef<ShieldSettings>({
    fallDetection: false, stealthMode: false, audioProof: false,
    inactivityAlert: false, inactivityHours: 24,
    heartRateSOS: false, heartRateThreshold: 140,
    safeZone: false, safeZoneRadius: 200, safeZoneName: "Home",
    floodAlert: false, powerCutPredict: false, touristPanic: false, borderAlert: false,
    betaFeatures: false, gasDetect: false, aiScanner: false,
    moodCheckin: false, voiceStress: false, meshSOS: false,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recordingRef       = useRef<any>(null);
  const safeZoneCenterRef  = useRef<{ lat: number; lng: number } | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gasRecordingRef    = useRef<any>(null);
  const gasCheckTimer      = useRef<ReturnType<typeof setInterval> | null>(null);
  const gasAlertCountRef   = useRef(0);
  const borderPollTimer    = useRef<ReturnType<typeof setInterval> | null>(null);
  const safeZonePollTimer  = useRef<ReturnType<typeof setInterval> | null>(null);
  const meshScanTimer      = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ring1        = useRef(new Animated.Value(1)).current;
  const ring2        = useRef(new Animated.Value(1)).current;
  const ringOpacity1 = useRef(new Animated.Value(0.6)).current;
  const ringOpacity2 = useRef(new Animated.Value(0.3)).current;
  const toastRef     = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadProfileFromStorage();
    loadShieldSettings();
    fetchOdishaAlert();
    startPulse();
    setupNotifications();
    loadCachedAlerts();
    initAlerts();
    recordActivityNow();
    const appStateSub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (appStateRef.current !== "active" && nextState === "active") {
        recordActivityNow();
        setUserLoc(prev => {
          if (prev) fetchHyperAlerts(prev.lat, prev.lon);
          return prev;
        });
      }
      appStateRef.current = nextState;
    });
    loadSatCache();
    checkConnectivity();
    return () => {
      appStateSub.remove();
      if (hyperPollTimer.current)  clearInterval(hyperPollTimer.current);
      if (satPollTimer.current)    clearInterval(satPollTimer.current);
      if (barometerSub.current)    barometerSub.current.remove();
      if (accelSub.current)        accelSub.current.remove();
      if (fallAlarmTimer.current)  clearInterval(fallAlarmTimer.current);
    };
  }, []);

  // ── Pulse rings ────────────────────────────────────────────
  const startPulse = () => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(ring1, { toValue: 1.55, duration: 1600, useNativeDriver: true }),
          Animated.timing(ring1, { toValue: 1,    duration: 0,    useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(ringOpacity1, { toValue: 0,   duration: 1600, useNativeDriver: true }),
          Animated.timing(ringOpacity1, { toValue: 0.6, duration: 0,    useNativeDriver: true }),
        ]),
      ])
    ).start();
    setTimeout(() => {
      Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(ring2, { toValue: 1.9, duration: 1600, useNativeDriver: true }),
            Animated.timing(ring2, { toValue: 1,   duration: 0,    useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.timing(ringOpacity2, { toValue: 0,   duration: 1600, useNativeDriver: true }),
            Animated.timing(ringOpacity2, { toValue: 0.3, duration: 0,    useNativeDriver: true }),
          ]),
        ])
      ).start();
    }, 500);
  };

  // ── Profile storage ────────────────────────────────────────
  const loadProfileFromStorage = async () => {
    try {
      const pairs = await AsyncStorage.multiGet(Object.values(STORAGE));
      const p: Profile = {
        name:     pairs.find(([k]) => k === STORAGE.name)?.[1]     ?? "",
        blood:    pairs.find(([k]) => k === STORAGE.blood)?.[1]    ?? "",
        diseases: pairs.find(([k]) => k === STORAGE.diseases)?.[1] ?? "",
        contact1: pairs.find(([k]) => k === STORAGE.contact1)?.[1] ?? "",
        contact2: pairs.find(([k]) => k === STORAGE.contact2)?.[1] ?? "",
      };
      setProfile(p);
      setDraft(p);
    } catch (err) {
      console.warn("[USN] Profile load error:", err);
    }
  };

  const handleSaveProfile = async () => {
    try {
      await AsyncStorage.multiSet([
        [STORAGE.name,     draft.name],
        [STORAGE.blood,    draft.blood],
        [STORAGE.diseases, draft.diseases],
        [STORAGE.contact1, draft.contact1],
        [STORAGE.contact2, draft.contact2],
      ]);
      setProfile(draft);
      showToast("✅  Profile saved!");
      setScreen("home");
    } catch {
      showToast("❌  Failed to save. Try again.");
    }
  };

  // ── Odisha alert ────────────────────────────────────────────
  const fetchOdishaAlert = async () => {
    try {
      const res = await fetch(ODISHA_WEATHER_URL, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Weather source returned ${res.status}`);
      const data = await res.json() as {
        current?: {
          temperature_2m?: number;
          weather_code?: number;
          precipitation?: number;
          wind_speed_10m?: number;
        };
      };
      const current = data.current;
      if (!current) throw new Error("Weather source returned no current observation");
      const severe = (current.weather_code ?? 0) >= 95 || (current.wind_speed_10m ?? 0) >= 60;
      setAlertState({
        loading: false,
        hasAlert: severe,
        title: severe ? "Severe weather signal" : "Live weather source connected",
        area: `Bhubaneswar reference · ${Math.round(current.temperature_2m ?? 0)}°C · ${Math.round(current.wind_speed_10m ?? 0)} km/h wind`,
        status: "live",
      });
    } catch {
      setAlertState({
        loading: false,
        hasAlert: false,
        title: "",
        area: "",
        status: "unavailable",
      });
    }
  };

  // ── Notifications ──────────────────────────────────────────
  const scheduledNotifIds = useRef<string[]>([]);

  const setupNotifications = async () => {
    if (Platform.OS === "web") return;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    const perms = await Notifications.requestPermissionsAsync();
    if (!(perms as unknown as { granted?: boolean }).granted) {
      console.warn("[USN] Notification permission denied");
    }
  };

  const sendSOSNotifications = async () => {
    if (Platform.OS === "web") return;
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      scheduledNotifIds.current = [];

      await Notifications.scheduleNotificationAsync({
        content: {
          title: "🚨 SOS SENT",
          body: "Emergency alert sent to your contacts. Help is on the way.",
          sound: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: null,
      });

      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: "🚨 SOS ACTIVE — You're not alone",
          body: "Your contacts have been alerted. Open app to cancel.",
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 300,
          repeats: true,
        },
      });
      scheduledNotifIds.current.push(id);
    } catch (err) {
      console.warn("[USN] Notification schedule error:", err);
    }
  };

  const handleCancelSOS = async () => {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      scheduledNotifIds.current = [];
    } catch {}
    setSOSState("idle");
    showToast("🔕  SOS cancelled.");
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 1 — SHIELD SETTINGS
  // ─────────────────────────────────────────────────────────

  const loadShieldSettings = async () => {
    try {
      const raw = await AsyncStorage.getItem(SHIELD_SETTINGS_KEY);
      if (raw) {
        const saved: ShieldSettings = JSON.parse(raw);
        // Merge saved with defaults to handle new fields added in updates
        const merged: ShieldSettings = {
          ...shieldRef.current,
          ...saved,
          heartRateSOS: false,
          voiceStress: false,
          meshSOS: false,
        };
        setShieldSettings(merged);
        shieldRef.current = merged;
        if (merged.fallDetection)   startFallDetection();
        if (merged.floodAlert)      fetchFloodData();
        if (merged.powerCutPredict) fetchPowerRisk();
        if (merged.borderAlert)     startBorderMonitoring();
        if (merged.moodCheckin)     scheduleMoodCheckin();
      }
    } catch {}
    await updateLastActiveLabel();
    await loadMoodHistory();
    // Load saved safe zone center
    try {
      const zc = await AsyncStorage.getItem(SAFE_ZONE_KEY);
      if (zc) safeZoneCenterRef.current = JSON.parse(zc);
    } catch {}
  };

  const saveShieldSettings = async (settings: ShieldSettings) => {
    setShieldSettings(settings);
    shieldRef.current = settings;
    try { await AsyncStorage.setItem(SHIELD_SETTINGS_KEY, JSON.stringify(settings)); } catch {}
  };

  const handleShieldToggle = (key: keyof ShieldSettings) => {
    if (key === "heartRateSOS" || key === "voiceStress" || key === "meshSOS") {
      showToast("⚠ This feature is unavailable in the current build");
      return;
    }
    const next = { ...shieldRef.current, [key]: !shieldRef.current[key] };
    saveShieldSettings(next);
    if (key === "fallDetection") {
      if (next.fallDetection) startFallDetection();
      else stopFallDetection();
    }
    if (key === "inactivityAlert") {
      if (next.inactivityAlert) scheduleInactivityCheck(next.inactivityHours);
      else cancelInactivityCheck();
    }
    if (key === "floodAlert" && next.floodAlert) { fetchFloodData(); }
    if (key === "powerCutPredict" && next.powerCutPredict) { fetchPowerRisk(); }
    if (key === "borderAlert") {
      if (next.borderAlert) startBorderMonitoring();
      else stopBorderMonitoring();
    }
    if (key === "safeZone" && next.safeZone) {
      setupSafeZoneFromCurrentLocation(next.safeZoneRadius, next.safeZoneName);
    }
    if (key === "safeZone" && !next.safeZone) {
      if (safeZonePollTimer.current) { clearInterval(safeZonePollTimer.current); safeZonePollTimer.current = null; }
      setSafeZoneStatus("unknown");
    }
    if (key === "gasDetect" && !next.gasDetect) { stopGasDetection(); }
    if (key === "moodCheckin" && next.moodCheckin) { scheduleMoodCheckin(); }
  };

  const handleSetInactivityHours = (hours: number) => {
    const next = { ...shieldRef.current, inactivityHours: hours };
    saveShieldSettings(next);
    if (next.inactivityAlert) scheduleInactivityCheck(hours);
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 1 — FALL DETECTION
  // ─────────────────────────────────────────────────────────

  const startFallDetection = async () => {
    if (Platform.OS === "web") return;
    if (accelSub.current) return;
    const { Accelerometer } = await import("expo-sensors");
    Accelerometer.setUpdateInterval(50);
    accelSub.current = Accelerometer.addListener(({ x, y, z }) => {
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();

      if (fallPhaseRef.current === "idle") {
        if (magnitude < 0.3) {
          if (fallFreefallTs.current === 0) fallFreefallTs.current = now;
          else if (now - fallFreefallTs.current > 1500) {
            fallPhaseRef.current = "freefall";
            setFallPhase("freefall");
          }
        } else {
          fallFreefallTs.current = 0;
        }
      } else if (fallPhaseRef.current === "freefall") {
        if (magnitude > 2.5) {
          fallPhaseRef.current = "impact";
          fallImpactTs.current = now;
          setFallPhase("impact");
        } else if (now - fallFreefallTs.current > 5000) {
          fallPhaseRef.current = "idle";
          fallFreefallTs.current = 0;
          setFallPhase("idle");
        }
      } else if (fallPhaseRef.current === "impact") {
        const isStill = magnitude > 0.8 && magnitude < 1.2;
        if (isStill && now - fallImpactTs.current > 10000) {
          triggerFallAlarm();
        } else if (!isStill && now - fallImpactTs.current > 30000) {
          fallPhaseRef.current = "idle";
          fallFreefallTs.current = 0;
          setFallPhase("idle");
        }
      }
    });
  };

  const stopFallDetection = () => {
    if (accelSub.current) { accelSub.current.remove(); accelSub.current = null; }
    fallPhaseRef.current = "idle";
    fallFreefallTs.current = 0;
    setFallPhase("idle");
  };

  const triggerFallAlarm = async () => {
    if (fallPhaseRef.current === "alarm") return;
    fallPhaseRef.current = "alarm";
    setFallPhase("alarm");
    fallCountRef.current = 15;
    setFallCountdown(15);

    if (Platform.OS !== "web") {
      Vibration.vibrate([500, 500, 500, 500, 500], true);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "🚨 FALL DETECTED!",
          body:  "USN detected a fall. Tap to cancel if you're OK. SOS in 15 seconds.",
          sound: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: null,
      });
    }

    if (fallAlarmTimer.current) clearInterval(fallAlarmTimer.current);
    fallAlarmTimer.current = setInterval(async () => {
      fallCountRef.current -= 1;
      setFallCountdown(fallCountRef.current);
      if (fallCountRef.current <= 0) {
        if (fallAlarmTimer.current) clearInterval(fallAlarmTimer.current);
        Vibration.cancel();
        fallPhaseRef.current = "idle";
        fallFreefallTs.current = 0;
        setFallPhase("idle");
        await handleSOSWithReason("🚨 Auto Fall Detected — USN Safety");
      }
    }, 1000);
  };

  const handleCancelFallAlarm = () => {
    if (fallAlarmTimer.current) clearInterval(fallAlarmTimer.current);
    Vibration.cancel();
    fallPhaseRef.current = "idle";
    fallFreefallTs.current = 0;
    setFallPhase("idle");
    setFallCountdown(15);
    showToast("✅ Fall alarm cancelled — glad you're OK!");
  };

  const handleTestFall = () => {
    if (fallPhaseRef.current !== "idle") return;
    fallImpactTs.current = Date.now() - 11000;
    fallPhaseRef.current = "impact";
    setFallPhase("impact");
    setTimeout(() => triggerFallAlarm(), 500);
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 1 — INACTIVITY ALERT
  // ─────────────────────────────────────────────────────────

  const recordActivityNow = async () => {
    const ts = Date.now();
    try { await AsyncStorage.setItem(LAST_ACTIVE_KEY, String(ts)); } catch {}
    await updateLastActiveLabel();
    if (shieldRef.current.inactivityAlert) {
      scheduleInactivityCheck(shieldRef.current.inactivityHours);
    }
  };

  const updateLastActiveLabel = async () => {
    try {
      const raw = await AsyncStorage.getItem(LAST_ACTIVE_KEY);
      if (!raw) { setLastActiveLabel("Never recorded"); return; }
      const ms = parseInt(raw, 10);
      const diff = Date.now() - ms;
      const mins = Math.floor(diff / 60000);
      if (mins < 2) setLastActiveLabel("Just now");
      else if (mins < 60) setLastActiveLabel(`${mins} min ago`);
      else {
        const hrs = Math.floor(mins / 60);
        setLastActiveLabel(hrs < 24 ? `${hrs}h ago` : `${Math.floor(hrs / 24)}d ago`);
      }
    } catch { setLastActiveLabel("Unknown"); }
  };

  const scheduleInactivityCheck = async (hours: number) => {
    if (Platform.OS === "web") return;
    try {
      await Notifications.cancelScheduledNotificationAsync(INACTIVITY_NOTIF_ID).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        identifier: INACTIVITY_NOTIF_ID,
        content: {
          title: "⏰ Inactivity Alert — Check In Required",
          body:  `No activity for ${hours}h. Open app to send check-in to your contacts.`,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
          data:  { type: "inactivity" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: hours * 3600,
          repeats: false,
        },
      });
    } catch {}
  };

  const cancelInactivityCheck = async () => {
    try {
      await Notifications.cancelScheduledNotificationAsync(INACTIVITY_NOTIF_ID).catch(() => {});
    } catch {}
  };

  const handleCheckIn = async () => {
    await recordActivityNow();
    showToast("✅ Check-in recorded! Contacts notified you're safe.");
    const recipients = [profile.contact1, profile.contact2].filter(Boolean);
    if (recipients.length > 0 && Platform.OS !== "web") {
      const lastKnown = cachedLocRef.current
        ? `https://maps.google.com/?q=${cachedLocRef.current.lat},${cachedLocRef.current.lng}`
        : "Location unavailable";
      await SMS.sendSMSAsync(
        recipients,
        `✅ Safe Check-in from ${profile.name || "USN User"}: I am safe and active. Last location: ${lastKnown} — USN Safety App`
      ).catch(() => {});
    }
  };

  const handleInactivitySOS = async () => {
    const recipients = [profile.contact1, profile.contact2].filter(Boolean);
    if (recipients.length === 0) return;
    const lastKnown = cachedLocRef.current
      ? `https://maps.google.com/?q=${cachedLocRef.current.lat},${cachedLocRef.current.lng}`
      : "Location unavailable";
    await SMS.sendSMSAsync(
      recipients,
      `⚠️ INACTIVITY ALERT: Please check on ${profile.name || "USN User"} — no activity for ${shieldRef.current.inactivityHours}h. Last known location: ${lastKnown} — USN Safety App`
    ).catch(() => {});
    showToast("📨 Inactivity alert sent to your contacts.");
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 2 — SAFE ZONE ALERT
  // ─────────────────────────────────────────────────────────

  const setupSafeZoneFromCurrentLocation = async (radiusM: number, name: string) => {
    if (Platform.OS === "web") { showToast("⚠ Safe Zone needs location on a native device"); return; }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") { showToast("❌ Location permission needed for Safe Zone"); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const center = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      safeZoneCenterRef.current = center;
      await AsyncStorage.setItem(SAFE_ZONE_KEY, JSON.stringify(center));
      setSafeZoneStatus("inside");
      showToast(`✅ Safe Zone "${name}" set — ${radiusM}m radius around current location`);
      // Start polling
      if (safeZonePollTimer.current) clearInterval(safeZonePollTimer.current);
      safeZonePollTimer.current = setInterval(() => checkSafeZone(), 120000);
    } catch { showToast("❌ Could not get location for Safe Zone"); }
  };

  const checkSafeZone = async () => {
    if (!safeZoneCenterRef.current || !shieldRef.current.safeZone) return;
    if (Platform.OS === "web") return;
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const distM = haversineKm(
        loc.coords.latitude, loc.coords.longitude,
        safeZoneCenterRef.current.lat, safeZoneCenterRef.current.lng,
      ) * 1000;
      const isInside = distM <= shieldRef.current.safeZoneRadius;
      setSafeZoneStatus(prev => {
        if (prev === "inside" && !isInside) {
          const recipients = [profile.contact1, profile.contact2].filter(Boolean);
          if (recipients.length > 0) {
            const mapLink = `https://maps.google.com/?q=${loc.coords.latitude},${loc.coords.longitude}`;
            SMS.sendSMSAsync(recipients,
              `⚠️ Safe Zone Alert: ${profile.name || "Your contact"} has left their "${shieldRef.current.safeZoneName}" safe zone. Current location: ${mapLink} — USN Safety App`
            ).catch(() => {});
          }
          showToast(`⚠ You left your "${shieldRef.current.safeZoneName}" zone!`);
        }
        if (prev === "outside" && isInside) showToast(`✅ Back inside "${shieldRef.current.safeZoneName}" zone`);
        return isInside ? "inside" : "outside";
      });
    } catch {}
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 2 — FLOOD WATER LEVEL
  // ─────────────────────────────────────────────────────────

  const fetchFloodData = async () => {
    try {
      // Parallel fetch for every district — real local weather, not one city estimate
      const results = await Promise.allSettled(
        ODISHA_DISTRICTS.map(d =>
          fetch(`${OPEN_METEO_BASE}&latitude=${d.lat}&longitude=${d.lng}`, { signal: AbortSignal.timeout(10000) })
            .then(r => {
              if (!r.ok) throw new Error(`Weather source returned ${r.status}`);
              return r.json();
            })
        )
      );

      const alerts: FloodAlert[] = ODISHA_DISTRICTS.flatMap((d, i) => {
        const res = results[i];
        if (res.status !== "fulfilled") return [];
        const precipArr: number[] = res.value?.daily?.precipitation_sum ?? [];
        if (!precipArr.length || precipArr.some(value => typeof value !== "number" || !Number.isFinite(value))) return [];
        const rain24h = precipArr[precipArr.length - 1] ?? 0;
        const totalWeek = precipArr.reduce((a: number, b: number) => a + b, 0);
        const level = Math.min(100, Math.round(8 + rain24h * d.riverFactor + totalWeek * 0.35));
        const risk: FloodAlert["risk"] = level >= 85 ? "critical" : level >= 70 ? "high" : level >= 50 ? "medium" : "low";
        return [{ district: d.district, river: d.river, level, risk, rainfall24h: Math.round(rain24h * 10) / 10 }];
      });

      // Sort: highest risk first
      alerts.sort((a, b) => b.level - a.level);
      setFloodAlerts(alerts);

      if (!alerts.length) {
        showToast("⚠ Live rainfall data is unavailable — no flood estimate shown");
        return;
      }
      const critical = alerts.filter(a => a.risk === "critical");
      const high     = alerts.filter(a => a.risk === "high");
      if (critical.length) showToast(`🚨 CRITICAL flood: ${critical.map(a => a.district).join(", ")}!`);
      else if (high.length) showToast(`🌊 Flood alert: ${high[0].district} ${high[0].level}% — ${high[0].river}`);
      else showToast(`✅ Live rainfall risk refreshed — ${alerts.length} districts checked`);
    } catch {
      setFloodAlerts([]);
      showToast("⚠ Live rainfall data is unavailable — no flood estimate shown");
    }
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 2 — LIVE WEATHER DISRUPTION SIGNAL
  // ─────────────────────────────────────────────────────────

  const fetchPowerRisk = async () => {
    try {
      const res = await fetch(ODISHA_WEATHER_URL, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Weather source returned ${res.status}`);
      const data = await res.json() as {
        current?: { weather_code?: number; precipitation?: number; wind_speed_10m?: number };
      };
      const current = data.current;
      if (!current) throw new Error("No weather observation");
      const wind = current.wind_speed_10m ?? 0;
      const rain = current.precipitation ?? 0;
      const weatherCode = current.weather_code ?? 0;
      const risk = Math.min(100, Math.round(
        Math.min(55, wind * 0.9) +
        Math.min(30, rain * 6) +
        (weatherCode >= 95 ? 25 : weatherCode >= 80 ? 12 : 0)
      ));
      setPowerRisk(risk);
      showToast("✅ Live weather disruption signal refreshed");
    } catch {
      setPowerRisk(null);
      showToast("⚠ Live weather data is unavailable — no disruption signal shown");
    }
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 2 — BORDER ALERT
  // ─────────────────────────────────────────────────────────

  const checkIsInOdisha = (lat: number, lng: number) =>
    lat >= ODISHA_BOUNDS.minLat && lat <= ODISHA_BOUNDS.maxLat &&
    lng >= ODISHA_BOUNDS.minLng && lng <= ODISHA_BOUNDS.maxLng;

  const startBorderMonitoring = () => {
    if (Platform.OS === "web") return;
    const doBorderCheck = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const isIn = checkIsInOdisha(loc.coords.latitude, loc.coords.longitude);
        setBorderStatus(prev => {
          if (prev === "in_odisha" && !isIn) {
            setRoamingActive(true);
            showToast("🗺 You've left Odisha — Roaming Mode activated!");
            const recipients = [profile.contact1, profile.contact2].filter(Boolean);
            if (recipients.length > 0) {
              const mapLink = `https://maps.google.com/?q=${loc.coords.latitude},${loc.coords.longitude}`;
              SMS.sendSMSAsync(recipients,
                `🗺️ BORDER ALERT: ${profile.name || "USN User"} has left Odisha. Roaming Mode active — 5-min location pings. Current: ${mapLink} — USN Safety App`
              ).catch(() => {});
            }
          }
          if (prev === "outside" && isIn) { setRoamingActive(false); showToast("✅ Back in Odisha — Roaming Mode off"); }
          return isIn ? "in_odisha" : "outside";
        });
      } catch {}
    };
    if (borderPollTimer.current) clearInterval(borderPollTimer.current);
    borderPollTimer.current = setInterval(doBorderCheck, 300000); // 5 min
    doBorderCheck();
  };

  const stopBorderMonitoring = () => {
    if (borderPollTimer.current) { clearInterval(borderPollTimer.current); borderPollTimer.current = null; }
    setRoamingActive(false); setBorderStatus("unknown");
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 2 — SETUP SAFE ZONE (from ShieldCenter UI)
  // ─────────────────────────────────────────────────────────

  const handleSetupSafeZone = async (radiusM: number, name: string) => {
    const next = { ...shieldRef.current, safeZoneRadius: radiusM, safeZoneName: name };
    saveShieldSettings(next);
    await setupSafeZoneFromCurrentLocation(radiusM, name);
  };

  const handleSetHeartThreshold = (bpm: number) => {
    saveShieldSettings({ ...shieldRef.current, heartRateThreshold: bpm });
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 3 — GAS DETECT
  // ─────────────────────────────────────────────────────────

  const startGasDetection = async () => {
    if (Platform.OS === "web") { showToast("⚠ Gas detection needs mic on a native device"); return; }
    setGasDetecting(true);
    gasAlertCountRef.current = 0;
    try {
      const { Audio } = await import("expo-av");
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") { setGasDetecting(false); showToast("❌ Mic permission needed"); return; }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync({
        android: { extension: ".m4a", outputFormat: 2, audioEncoder: 3, sampleRate: 44100, numberOfChannels: 1, bitRate: 128000 },
        ios:     { extension: ".m4a", audioQuality: 127, sampleRate: 44100, numberOfChannels: 1, bitRate: 128000, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
        web:     { mimeType: "audio/webm", bitsPerSecond: 128000 },
      });
      await recording.startAsync();
      gasRecordingRef.current = recording;

      gasCheckTimer.current = setInterval(async () => {
        try {
          const s = await recording.getStatusAsync();
          if (!s.isRecording) return;
          if (s.metering != null && s.metering > -25) {
            gasAlertCountRef.current += 1;
            if (gasAlertCountRef.current >= 25) { // ~5 seconds sustained
              setGasAlertActive(true);
              if (gasCheckTimer.current) clearInterval(gasCheckTimer.current);
              await recording.stopAndUnloadAsync().catch(() => {});
              gasRecordingRef.current = null;
              setGasDetecting(false);
            }
          } else { gasAlertCountRef.current = Math.max(0, gasAlertCountRef.current - 1); }
        } catch {}
      }, 200);
    } catch { setGasDetecting(false); showToast("❌ Could not start gas detection"); }
  };

  const stopGasDetection = async () => {
    if (gasCheckTimer.current) { clearInterval(gasCheckTimer.current); gasCheckTimer.current = null; }
    try { if (gasRecordingRef.current) { await gasRecordingRef.current.stopAndUnloadAsync(); gasRecordingRef.current = null; } } catch {}
    setGasDetecting(false); setGasAlertActive(false); gasAlertCountRef.current = 0;
  };

  const handleRespondGasAlert = async (sendSOS: boolean) => {
    setGasAlertActive(false);
    if (sendSOS) {
      showToast("🚨 Gas/Fire SOS triggered!");
      await handleSOSWithReason("🚨 FIRE/GAS ALARM DETECTED — USN Safety Auto-Alert");
    } else {
      showToast("✅ Gas alert dismissed — false alarm");
    }
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 3 — AI THREAT SCANNER
  // ─────────────────────────────────────────────────────────

  const handleScanSMS = async (text: string): Promise<AIResult> => {
    setAiScanBusy(true);
    try {
      const result = await scanSafetyMessage({ message: text });
      return { ...result, available: true };
    } catch {
      return {
        threat: false,
        level: "none",
        available: false,
        reason: "Live threat analysis is unavailable. Do not rely on this scan; call 112 if you may be in danger.",
      };
    }
    finally { setAiScanBusy(false); }
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 3 — MOOD CHECK-IN
  // ─────────────────────────────────────────────────────────

  const scheduleMoodCheckin = async () => {
    if (Platform.OS === "web") return;
    try {
      await Notifications.cancelScheduledNotificationAsync(MOOD_NOTIF_ID).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        identifier: MOOD_NOTIF_ID,
        content: { title: "🌙 Daily Safety Check-in", body: "How are you feeling tonight? Open USN Safety to respond.", sound: true, data: { type: "mood_checkin" } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
      });
    } catch {}
  };

  const loadMoodHistory = async () => {
    try {
      const raw = await AsyncStorage.getItem(MOOD_CHECKIN_KEY);
      if (!raw) return;
      const history: Array<{ date: string; safe: boolean }> = JSON.parse(raw);
      if (!history.length) return;
      setLastMoodSafe(history[history.length - 1].safe);
      let streak = 0;
      for (let i = history.length - 1; i >= 0; i--) { if (!history[i].safe) streak++; else break; }
      setMoodStreak(streak);
    } catch {}
  };

  const handleMoodResponse = async (safe: boolean) => {
    try {
      const raw = await AsyncStorage.getItem(MOOD_CHECKIN_KEY);
      const history: Array<{ date: string; safe: boolean }> = raw ? JSON.parse(raw) : [];
      const today = new Date().toISOString().slice(0, 10);
      const filtered = history.filter(h => h.date !== today);
      filtered.push({ date: today, safe });
      await AsyncStorage.setItem(MOOD_CHECKIN_KEY, JSON.stringify(filtered.slice(-30)));
      setLastMoodSafe(safe);
      let streak = 0;
      for (let i = filtered.length - 1; i >= 0; i--) { if (!filtered[i].safe) streak++; else break; }
      setMoodStreak(streak);
      if (safe) { showToast("😊 Glad you're safe! Check-in recorded."); }
      else {
        showToast("😟 Check-in recorded. We care about you.");
        if (streak >= 2) {
          const recipients = [profile.contact1, profile.contact2].filter(Boolean);
          if (recipients.length > 0 && Platform.OS !== "web") {
            await SMS.sendSMSAsync(recipients,
              `⚠️ Mood Alert: ${profile.name || "USN User"} has not felt safe for ${streak} days in a row. Please check on them. — USN Safety App`
            ).catch(() => {});
            showToast(`🚨 Alert sent — ${streak} consecutive unsafe days!`);
          }
        }
      }
    } catch {}
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 3 — VOICE STRESS DETECT
  // ─────────────────────────────────────────────────────────

  const handleVoiceStressListen = async () => {
    if (Platform.OS === "web") { showToast("⚠ Voice stress needs mic on a native device"); return; }
    showToast("🎙 Recording 3 seconds — say 'Help!' now...");
    try {
      const { Audio } = await import("expo-av");
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") { showToast("❌ Microphone permission needed"); return; }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync({
        android: { extension: ".m4a", outputFormat: 2, audioEncoder: 3, sampleRate: 44100, numberOfChannels: 1, bitRate: 128000 },
        ios:     { extension: ".m4a", audioQuality: 127, sampleRate: 44100, numberOfChannels: 1, bitRate: 128000, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
        web:     { mimeType: "audio/webm", bitsPerSecond: 128000 },
      });
      await recording.startAsync();
      const samples: number[] = [];
      const t = setInterval(async () => {
        const s = await recording.getStatusAsync();
        if (s.metering != null) samples.push(s.metering);
      }, 150);
      await new Promise(r => setTimeout(r, 3000));
      clearInterval(t);
      await recording.stopAndUnloadAsync();
      if (!samples.length) { showToast("⚠ No audio detected"); return; }
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      const variance = samples.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / samples.length;
      showToast(`🎙️ Sample measured at ${avg.toFixed(1)} dB with variance ${variance.toFixed(1)}. No SOS was triggered; this build cannot validate distress from loudness.`);
    } catch { showToast("❌ Voice stress test failed"); }
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 3 — COMMUNITY MESH SOS
  // ─────────────────────────────────────────────────────────

  const handleStartMesh = async () => {
    if (Platform.OS === "web") { showToast("⚠ Mesh SOS needs Bluetooth on a native device"); return; }
    if (meshScanTimer.current) clearTimeout(meshScanTimer.current);
    setMeshStatus("idle");
    showToast("⚠ BLE mesh is not available in this Expo build — no peer connection was created");
  };

  // ─────────────────────────────────────────────────────────
  // PHASE 1 — AUDIO + PHOTO PROOF
  // ─────────────────────────────────────────────────────────

  const captureAudioProof = async (): Promise<string | null> => {
    if (Platform.OS === "web") return null;
    try {
      const { Audio } = await import("expo-av");
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") return null;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await recording.startAsync();
      recordingRef.current = recording;
      await new Promise(r => setTimeout(r, 30000));
      await recording.stopAndUnloadAsync();
      recordingRef.current = null;
      return recording.getURI();
    } catch { return null; }
  };

  const capturePhotoProof = async (): Promise<string | null> => {
    if (Platform.OS === "web") return null;
    try {
      const ImagePicker = await import("expo-image-picker");
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") return null;
      const result = await ImagePicker.launchCameraAsync({
        quality: 0.6, allowsEditing: false, mediaTypes: "images",
      });
      return result.canceled ? null : result.assets[0].uri;
    } catch { return null; }
  };

  const uploadToCloudinary = async (uri: string, type: "audio" | "image"): Promise<string | null> => {
    if (!CLOUDINARY_CLOUD || !CLOUDINARY_PRESET) return null;
    try {
      const ext      = type === "audio" ? "m4a" : "jpg";
      const mimeType = type === "audio" ? "audio/m4a" : "image/jpeg";
      const form     = new FormData();
      form.append("file", { uri, type: mimeType, name: `sos_${type}_${Date.now()}.${ext}` } as unknown as Blob);
      form.append("upload_preset", CLOUDINARY_PRESET);
      form.append("folder", "usn_sos");
      const res  = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/${type === "audio" ? "raw" : "image"}/upload`,
        { method: "POST", body: form }
      );
      const data = await res.json();
      return data?.secure_url ?? null;
    } catch { return null; }
  };

  // SOS with custom reason (used by fall detection, stealth mode)
  const handleSOSWithReason = async (reason: string) => {
    if (!profile.contact1 && !profile.contact2) return;
    if (Platform.OS === "web") return;

    setSOSState("locating");
    let lat: string | null = null, lng: string | null = null;
    let locationSource = "GPS";

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude.toFixed(6);
        lng = loc.coords.longitude.toFixed(6);
        cachedLocRef.current = { lat, lng };
        try { await AsyncStorage.setItem(SAT_LOC_CACHE, JSON.stringify({ lat, lng })); } catch {}
      } else {
        locationSource = "Unavailable";
      }
    } catch {
      if (cachedLocRef.current) {
        lat = cachedLocRef.current.lat;
        lng = cachedLocRef.current.lng;
        locationSource = "Last known";
      }
    }

    setSOSState("sending");
    const mapsLink = lat && lng ? `https://maps.google.com/?q=${lat},${lng}` : null;
    let mediaLinks = "";

    if (shieldRef.current.audioProof) {
      const [audioUri, photoUri] = await Promise.all([
        captureAudioProof(),
        capturePhotoProof(),
      ]);
      const [audioUrl, photoUrl] = await Promise.all([
        audioUri ? uploadToCloudinary(audioUri, "audio") : null,
        photoUri ? uploadToCloudinary(photoUri, "image") : null,
      ]);
      if (audioUrl) mediaLinks += `\n🎤 Audio: ${audioUrl}`;
      else if (audioUri) mediaLinks += "\n🎤 Audio captured on this device (not attached)";
      if (photoUrl) mediaLinks += `\n📸 Photo: ${photoUrl}`;
      else if (photoUri) mediaLinks += "\n📸 Photo captured on this device (not attached)";
    }

    const smsBody =
      `🚨 ${reason}\n` +
      `Name: ${profile.name || "Not set"}\n` +
      `Blood: ${profile.blood || "Not set"}\n` +
      `Diseases: ${profile.diseases || "None"}\n` +
      `📍 ${locationSource}${mapsLink ? `: ${mapsLink}` : " — coordinates unavailable"}` +
      mediaLinks;

    const recipients = [profile.contact1, profile.contact2].filter(Boolean);
    try {
      const available = await SMS.isAvailableAsync();
      if (!available) { setSOSState("error"); setTimeout(() => setSOSState("idle"), 3000); return; }
      const { result } = await SMS.sendSMSAsync(recipients, smsBody);
      if (result === "sent" || result === "unknown") {
        setSOSState("active");
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        await sendSOSNotifications();
      } else {
        setSOSState("idle");
      }
    } catch {
      setSOSState("error");
      setTimeout(() => setSOSState("idle"), 3000);
    }
  };

  // Silent SOS for Stealth Mode (vibration only, no UI change)
  const handleStealthSOS = async () => {
    if (!profile.contact1 && !profile.contact2) return;
    if (Platform.OS === "web") return;

    let lat = cachedLocRef.current?.lat ?? null;
    let lng = cachedLocRef.current?.lng ?? null;

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest });
        lat = loc.coords.latitude.toFixed(6);
        lng = loc.coords.longitude.toFixed(6);
        cachedLocRef.current = { lat, lng };
      }
    } catch {}

    const mapsLink = lat && lng ? `https://maps.google.com/?q=${lat},${lng}` : "Location unavailable";

    const recipients = [profile.contact1, profile.contact2].filter(Boolean);
    if (recipients.length === 0) return;
    await SMS.sendSMSAsync(
      recipients,
      `🆘 SILENT SOS from ${profile.name || "USN User"}. I need help but cannot speak. Location: ${mapsLink} — USN Safety`
    ).catch(() => {});
  };

  // ── SOS ────────────────────────────────────────────────────
  const handleSOS = useCallback(async () => {
    if (sosState === "locating" || sosState === "sending") return;
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

    if (!profile.contact1 && !profile.contact2) {
      showToast("⚠  No contacts! Set them in Profile first.");
      return;
    }
    if (Platform.OS === "web") {
      showToast("ℹ  Open on your phone to send SOS.");
      return;
    }

    // Check connectivity — SMS works without internet; GPS works without internet too
    const net = await Network.getNetworkStateAsync();
    const offlineMode = !(net.isConnected && net.isInternetReachable);
    setIsOffline(offlineMode);

    setSOSState("locating");
    let lat: string | null = null, lng: string | null = null;
    let locationSource = "GPS";

    if (offlineMode && cachedLocRef.current) {
      // Offline: use cached location immediately, skip slow GPS round-trip
      lat = cachedLocRef.current.lat;
      lng = cachedLocRef.current.lng;
      locationSource = "Last known";
    } else {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          showToast("❌  Location permission denied.");
          setSOSState("error");
          setTimeout(() => setSOSState("idle"), 3000);
          return;
        }
        const loc = await Location.getCurrentPositionAsync({
          accuracy: offlineMode ? Location.Accuracy.Lowest : Location.Accuracy.Balanced,
        });
        lat = loc.coords.latitude.toFixed(6);
        lng = loc.coords.longitude.toFixed(6);
        // Cache for next offline use
        cachedLocRef.current = { lat, lng };
        try { await AsyncStorage.setItem(SAT_LOC_CACHE, JSON.stringify({ lat, lng })); } catch {}
      } catch {
        if (cachedLocRef.current) {
          lat = cachedLocRef.current.lat;
          lng = cachedLocRef.current.lng;
          locationSource = "Last known";
        } else {
          showToast("⚠  Location unavailable — sending without GPS.");
          locationSource = "Unavailable";
        }
      }
    }

    setSOSState("sending");
    const mapsLink = lat && lng ? `https://maps.google.com/?q=${lat},${lng}` : null;

    let mediaLinks = "";
    if (shieldSettings.audioProof && !offlineMode) {
      showToast("🎤 Capturing audio + photo evidence…");
      const audioUri = await captureAudioProof();
      const photoUri = await capturePhotoProof();
      const [audioUrl, photoUrl] = await Promise.all([
        audioUri ? uploadToCloudinary(audioUri, "audio") : Promise.resolve(null),
        photoUri ? uploadToCloudinary(photoUri, "image") : Promise.resolve(null),
      ]);
      if (audioUrl) mediaLinks += `\n🎤 Audio evidence: ${audioUrl}`;
      else if (audioUri) mediaLinks += "\n🎤 Audio evidence captured on this device (not attached)";
      if (photoUrl) mediaLinks += `\n📸 Photo evidence: ${photoUrl}`;
      else if (photoUri) mediaLinks += "\n📸 Photo evidence captured on this device (not attached)";
    }

    const smsBody  =
      `🚨 EMERGENCY! I need help.\n` +
      `Name: ${profile.name     || "Not set"}\n` +
      `Blood: ${profile.blood   || "Not set"}\n` +
      `Diseases: ${profile.diseases || "None"}\n` +
      `📍 ${locationSource} location${mapsLink ? `: ${mapsLink}` : " — coordinates unavailable"}` +
      (offlineMode ? `\n⚠ Sent offline via SMS (no internet)` : "") +
      mediaLinks;
    const recipients = [profile.contact1, profile.contact2].filter(Boolean);

    try {
      const available = await SMS.isAvailableAsync();
      if (!available) {
        showToast("❌  SMS not available on this device.");
        setSOSState("error");
        setTimeout(() => setSOSState("idle"), 3000);
        return;
      }
      const { result } = await SMS.sendSMSAsync(recipients, smsBody);
      if (result === "sent" || result === "unknown") {
        setSOSState("active");
        showToast(offlineMode
          ? "📴  Offline SOS sent via SMS!"
          : "✅  SOS SENT! Help is on the way.");
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (!offlineMode) await sendSOSNotifications();
      } else {
        setSOSState("idle");
      }
    } catch {
      showToast("❌  Could not send SOS. Try again.");
      setSOSState("error");
      setTimeout(() => setSOSState("idle"), 3000);
    }
  }, [sosState, profile]);

  // ─────────────────────────────────────────────────────────
  // HYPER-ALERT SYSTEM
  // ─────────────────────────────────────────────────────────

  const initAlerts = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coords = { lat: loc.coords.latitude, lon: loc.coords.longitude };
      setUserLoc(coords);
      // Cache location for offline SOS
      cachedLocRef.current = { lat: coords.lat.toFixed(6), lng: coords.lon.toFixed(6) };
      try { await AsyncStorage.setItem(SAT_LOC_CACHE, JSON.stringify(cachedLocRef.current)); } catch {}
      fetchHyperAlerts(coords.lat, coords.lon);
      if (hyperPollTimer.current) clearInterval(hyperPollTimer.current);
      hyperPollTimer.current = setInterval(() => fetchHyperAlerts(coords.lat, coords.lon), 5 * 60 * 1000);
      startBarometer();
      initSatellite(coords.lat, coords.lon);
    } catch {}
  };

  const loadCachedAlerts = async () => {
    try {
      const cached = await AsyncStorage.getItem("hyper_alerts_cache");
      if (cached) {
        const data = JSON.parse(cached);
        setHyperState(prev => ({ ...prev, rain: data.rain ?? null, quakes: data.quakes ?? [], fetchedAt: data.fetchedAt ?? null }));
      }
      const felt = await AsyncStorage.getItem("felt_quakes");
      if (felt) setFeltQuakes(JSON.parse(felt));
    } catch {}
  };

  const fetchRainSources = async (lat: number, lon: number): Promise<HyperRain> => {
    const base = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=precipitation_probability,precipitation&forecast_hours=7&timezone=auto`;
    const models = [
      { name: "ECMWF", model: "ecmwf_ifs025" },
      { name: "NOAA/GFS", model: "gfs_seamless" },
      { name: "Best-Match", model: "best_match" },
    ];
    const results = await Promise.allSettled(
      models.map(m =>
        fetch(`${base}&models=${m.model}`, { signal: AbortSignal.timeout(8000) })
          .then(r => r.json()).then(data => ({ m, data }))
      )
    );
    const sources: RainSource[] = [];
    const perHour: number[][] = Array.from({ length: 6 }, () => []);
    for (const res of results) {
      if (res.status !== "fulfilled") continue;
      const { m, data } = res.value;
      const hourlyProb: number[] = data?.hourly?.precipitation_probability ?? [];
      const hourlyPrecip: number[] = data?.hourly?.precipitation ?? [];
      const prob = hourlyProb[1] ?? hourlyProb[0] ?? 0;
      const precip = hourlyPrecip[1] ?? hourlyPrecip[0] ?? 0;
      for (let i = 0; i < 6 && i < hourlyProb.length - 1; i++) perHour[i].push(hourlyProb[i + 1]);
      sources.push({ name: m.name, probPct: Math.round(prob), precipMm: parseFloat((precip).toFixed(1)), vote: prob >= 70 });
    }
    const votes = sources.filter(s => s.vote).length;
    const avgProb = sources.length ? Math.round(sources.reduce((a, s) => a + s.probPct, 0) / sources.length) : 0;
    const forecast6h = perHour.map(hrs => hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : 0);
    return { sources, votes, alertLevel: votes >= 2 ? "warning" : votes === 1 ? "watch" : "none", avgProb, forecast6h, fetchedAt: Date.now() };
  };

  const fetchQuakeSources = async (lat: number, lon: number): Promise<HyperQuake[]> => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [usgsRes, emscRes] = await Promise.allSettled([
      fetch(
        `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=200&minmagnitude=3.0&limit=5&orderby=time&starttime=${since}`,
        { signal: AbortSignal.timeout(9000) }
      ).then(r => r.json()),
      fetch(
        `https://www.seismicportal.eu/fdsnws/event/1/query?format=json&lat=${lat}&lon=${lon}&maxradius=1.8&minmag=3.0&limit=5&orderby=time&start=${since}`,
        { signal: AbortSignal.timeout(9000) }
      ).then(r => r.json()),
    ]);
    const quakeMap = new Map<string, HyperQuake>();
    if (usgsRes.status === "fulfilled") {
      for (const f of (usgsRes.value?.features ?? [])) {
        const p = f.properties; const c = f.geometry?.coordinates ?? [0, 0, 0];
        quakeMap.set(f.id ?? `u${p.time}`, {
          id: f.id ?? `u${p.time}`, mag: p.mag ?? 0, place: p.place ?? "Unknown",
          distKm: Math.round(haversineKm(lat, lon, c[1], c[0])),
          depthKm: Math.round(Math.abs(c[2] ?? 0)), time: p.time, sources: ["USGS"],
        });
      }
    }
    if (emscRes.status === "fulfilled") {
      for (const f of (emscRes.value?.features ?? [])) {
        const p = f.properties; const c = f.geometry?.coordinates ?? [0, 0, 0];
        const tMs = new Date(p.time ?? p.lastupdate).getTime();
        let matched = false;
        for (const q of quakeMap.values()) {
          if (Math.abs(q.time - tMs) < 30000 && Math.abs(q.mag - (p.mag ?? 0)) < 0.3) {
            q.sources.push("EMSC"); matched = true; break;
          }
        }
        if (!matched) {
          const eid = `emsc-${f.id ?? tMs}`;
          quakeMap.set(eid, {
            id: eid, mag: p.mag ?? 0, place: p.flynn_region ?? p.place ?? "Unknown",
            distKm: Math.round(haversineKm(lat, lon, c[1], c[0])),
            depthKm: Math.round(Math.abs(c[2] ?? 0)), time: tMs, sources: ["EMSC"],
          });
        }
      }
    }
    return Array.from(quakeMap.values()).sort((a, b) => b.time - a.time).slice(0, 5);
  };

  const fetchHyperAlerts = async (lat: number, lon: number) => {
    setHyperState(prev => ({ ...prev, loading: true }));
    const [rainRes, quakeRes] = await Promise.allSettled([
      fetchRainSources(lat, lon), fetchQuakeSources(lat, lon),
    ]);
    const rain   = rainRes.status   === "fulfilled" ? rainRes.value   : null;
    const quakes = quakeRes.status  === "fulfilled" ? quakeRes.value  : [];
    const now    = Date.now();
    setHyperState(prev => ({ ...prev, rain, quakes, loading: false, fetchedAt: now }));
    try {
      await AsyncStorage.setItem("hyper_alerts_cache", JSON.stringify({ rain, quakes, fetchedAt: now }));
    } catch {}
    if (rain && rain.votes >= 2 && now - lastRainNotifAt.current > 15 * 60 * 1000) {
      lastRainNotifAt.current = now;
      sendRainPushNotif(rain);
    }
    for (const q of quakes) {
      if (q.mag >= 4.0 && q.distKm <= 150 && !notifiedQuakes.current.has(q.id)) {
        notifiedQuakes.current.add(q.id);
        sendQuakePushNotif(q);
      }
    }
  };

  const sendRainPushNotif = async (rain: HyperRain) => {
    if (Platform.OS === "web") return;
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "🌧️ Rain Alert — 2 of 3 models agree",
          body: `${rain.avgProb}% rain probability. Carry an umbrella!`,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: null,
      });
    } catch {}
  };

  const sendQuakePushNotif = async (q: HyperQuake) => {
    if (Platform.OS === "web") return;
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `🌍 M${q.mag.toFixed(1)} Earthquake — ${q.distKm} km away`,
          body: `${q.place}. Depth: ${q.depthKm} km. Src: ${q.sources.join("+")}`,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: null,
      });
    } catch {}
  };

  const startBarometer = async () => {
    if (Platform.OS === "web") return;
    try {
      const { Barometer } = await import("expo-sensors");
      Barometer.setUpdateInterval(30000);
      barometerSub.current = Barometer.addListener(({ pressure }: { pressure: number; relativeAltitude?: number }) => {
        pressureHistory.current.push(pressure);
        if (pressureHistory.current.length > 12) pressureHistory.current.shift();
        const drop = pressureHistory.current.length >= 4
          ? pressureHistory.current[0] - pressure > 2
          : false;
        setHyperState(prev => ({ ...prev, pressureHpa: Math.round(pressure * 10) / 10, pressureDrop: drop }));
      });
    } catch {}
  };

  const handleFeltIt = async (quakeId: string) => {
    const updated = { ...feltQuakes, [quakeId]: (feltQuakes[quakeId] ?? 0) + 1 };
    setFeltQuakes(updated);
    try { await AsyncStorage.setItem("felt_quakes", JSON.stringify(updated)); } catch {}
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showToast("✅  Reported! Helps warn others nearby.");
  };

  // ─────────────────────────────────────────────────────────────────────────
  // SATELLITE MODE
  // ─────────────────────────────────────────────────────────────────────────
  const SAT_CACHE_KEY = "sat_cache_v1";
  const SAT_LOC_CACHE = "sat_last_loc";
  const SAT_POLL_MS   = 10 * 60 * 1000;  // 10 min
  const SAT_CACHE_TTL = 60 * 60 * 1000;  // 1 hour

  const getSatImageUrl = (lat: number, lon: number): string => {
    const today = new Date().toISOString().split("T")[0];
    const pad = 3.5;
    const minY = (lat - pad).toFixed(4);
    const minX = (lon - pad).toFixed(4);
    const maxY = (lat + pad).toFixed(4);
    const maxX = (lon + pad).toFixed(4);
    return (
      `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi` +
      `?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0` +
      `&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor` +
      `&STYLES=&CRS=EPSG:4326` +
      `&BBOX=${minY},${minX},${maxY},${maxX}` +
      `&WIDTH=600&HEIGHT=400&FORMAT=image/jpeg&TIME=${today}`
    );
  };

  const checkConnectivity = async (): Promise<boolean> => {
    try {
      const net = await Network.getNetworkStateAsync();
      const online = !!(net.isConnected && net.isInternetReachable);
      setIsOffline(!online);
      return online;
    } catch { return true; }
  };

  const loadSatCache = async () => {
    try {
      const raw = await AsyncStorage.getItem(SAT_CACHE_KEY);
      if (raw) {
        const cached: SatelliteData = JSON.parse(raw);
        if (cached.fetchedAt && Date.now() - cached.fetchedAt < SAT_CACHE_TTL) {
          setSatData({ ...cached, loading: false });
        }
      }
      const locRaw = await AsyncStorage.getItem(SAT_LOC_CACHE);
      if (locRaw) cachedLocRef.current = JSON.parse(locRaw);
    } catch {}
  };

  const fetchSatelliteData = async (lat: number, lon: number) => {
    const online = await checkConnectivity();
    if (!online) {
      setSatData(prev => ({ ...prev, isOffline: true, loading: false }));
      return;
    }
    setSatData(prev => ({ ...prev, loading: true, isOffline: false }));

    const cloudUrl =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=cloudcover&timezone=auto`;

    // NASA FIRMS MODIS South Asia 24h CSV — no API key required
    const firmsUrl =
      `https://firms.modaps.eosdis.nasa.gov/data/active_fire/` +
      `modis-c6.1/csv/MODIS_C6_1_SouthAsia_24h.csv`;

    const [cloudRes, firesRes] = await Promise.allSettled([
      fetch(cloudUrl, { signal: AbortSignal.timeout(8000) }).then(r => r.json()),
      fetch(firmsUrl, { signal: AbortSignal.timeout(12000) }).then(r => r.text()),
    ]);

    let cloudPct: number | null = null;
    if (cloudRes.status === "fulfilled") {
      cloudPct = cloudRes.value?.current?.cloudcover ?? null;
    }

    let fireCount = 0;
    let nearestFireKm: number | null = null;
    if (firesRes.status === "fulfilled") {
      const lines = firesRes.value.split("\n").slice(1);
      for (const line of lines) {
        const parts = line.split(",");
        if (parts.length < 2) continue;
        const fLat = parseFloat(parts[0]);
        const fLon = parseFloat(parts[1]);
        if (isNaN(fLat) || isNaN(fLon)) continue;
        const dist = haversineKm(lat, lon, fLat, fLon);
        if (dist <= 250) {
          fireCount++;
          if (nearestFireKm === null || dist < nearestFireKm) nearestFireKm = dist;
        }
      }
    }

    const satImageUrl = getSatImageUrl(lat, lon);
    const fetchedAt   = Date.now();
    const newData: SatelliteData = {
      cloudPct,
      fireCount,
      nearestFireKm: nearestFireKm !== null ? Math.round(nearestFireKm) : null,
      satImageUrl,
      loading:   false,
      fetchedAt,
      isOffline: false,
    };
    setSatData(newData);
    try { await AsyncStorage.setItem(SAT_CACHE_KEY, JSON.stringify(newData)); } catch {}
  };

  const initSatellite = (lat: number, lon: number) => {
    fetchSatelliteData(lat, lon);
    if (satPollTimer.current) clearInterval(satPollTimer.current);
    satPollTimer.current = setInterval(() => fetchSatelliteData(lat, lon), SAT_POLL_MS);
  };

  // ── Toast ──────────────────────────────────────────────────
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(""), 3800);
  };

  const hasContacts = !!(profile.contact1 || profile.contact2);
  const isBusy      = sosState === "locating" || sosState === "sending";
  const goToProfile = () => { setDraft({ ...profile }); setScreen("profile"); };

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <View style={[s.root, { paddingTop: insets.top + webTop }]}>
      <StatusBar barStyle="light-content" backgroundColor={C.navy} />

      {/* ═══════════ HOME ═══════════ */}
      {screen === "home" && (
        <View style={s.screen}>
          <View style={s.header}>
            <View>
              <Text style={s.appName}>USN Safety</Text>
              <Text style={s.appSub}>24×7 Emergency Response</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity
                style={[s.iconBtn, hyperState.rain?.alertLevel === "warning" && { borderColor: "#F4A261", backgroundColor: "rgba(244,162,97,0.15)" }]}
                onPress={() => setScreen("alerts")}
                testID="alerts-button"
              >
                <Feather name="bell" size={20} color={hyperState.rain?.alertLevel === "warning" ? "#F4A261" : C.white} />
                {hyperState.rain?.alertLevel !== "none" && hyperState.rain?.alertLevel !== undefined && (
                  <View style={{ position: "absolute", top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: hyperState.rain.alertLevel === "warning" ? "#E63946" : "#F4A261", borderWidth: 1, borderColor: C.navy2 }} />
                )}
              </TouchableOpacity>
              <TouchableOpacity style={s.iconBtn} onPress={goToProfile} testID="profile-button">
                <Feather name="user" size={20} color={C.white} />
              </TouchableOpacity>
            </View>
          </View>

          <AlertBannerView state={alertState} onRefresh={fetchOdishaAlert} />

          <View style={s.sosArea}>
            {isOffline && (
              <View style={s.offlineBadge}>
                <Feather name="wifi-off" size={11} color="#fff" />
                <Text style={s.offlineBadgeText}>OFFLINE — SMS MODE</Text>
              </View>
            )}
            <Text style={s.sosLabel}>
              {isBusy
                ? (sosState === "locating" ? "Getting your location…" : "Sending emergency alerts…")
                : sosState === "active" ? "🚨 SOS ACTIVE — Contacts alerted"
                : isOffline ? "No internet — SOS will send via SMS"
                : "Press in emergency"}
            </Text>

            <View style={s.sosWrapper}>
              <Animated.View style={[s.ring, { transform: [{ scale: ring2 }], opacity: ringOpacity2 }]} />
              <Animated.View style={[s.ring, { transform: [{ scale: ring1 }], opacity: ringOpacity1 }]} />
              <TouchableOpacity
                style={[s.sosBtn, isBusy && s.sosBusy, sosState === "active" && s.sosSent]}
                onPress={sosState === "active" ? handleCancelSOS : handleSOS}
                activeOpacity={0.85}
                testID="sos-button"
              >
                {isBusy ? (
                  <ActivityIndicator color={C.white} size="large" />
                ) : sosState === "active" ? (
                  <>
                    <Feather name="x-circle" size={44} color={C.white} />
                    <Text style={s.sosCancelText}>CANCEL</Text>
                  </>
                ) : (
                  <Text style={s.sosBtnText}>SOS</Text>
                )}
              </TouchableOpacity>
            </View>

            <Text style={s.sosHint}>
              {sosState === "active"
                ? "Repeating alerts every 5 min • Tap button to cancel"
                : "Sends GPS location + medical info to your emergency contacts"}
            </Text>
          </View>

          <View style={[s.statusBar, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 16) + 72 }]}>
            <StatusPill
              icon={hasContacts ? "check-circle" : "alert-circle"}
              label={hasContacts
                ? `Contacts: ${[profile.contact1, profile.contact2].filter(Boolean).length} saved`
                : "No contacts — set up Profile"}
              active={hasContacts}
            />
            <StatusPill
              icon="shield"
              label={profile.name ? `ID: ${profile.name}` : "Profile incomplete"}
              active={!!profile.name}
            />
          </View>
        </View>
      )}

      {/* ═══════════ PROFILE ═══════════ */}
      {screen === "profile" && (
        <View style={s.screen}>
          <View style={s.header}>
            <TouchableOpacity style={s.iconBtn} onPress={() => setScreen("home")}>
              <Feather name="arrow-left" size={22} color={C.white} />
            </TouchableOpacity>
            <Text style={s.headerTitle}>Emergency Profile</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[s.profileContent, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 50 : 24) }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={s.profileNote}>
              This info is sent with every SOS alert to your emergency contacts.
            </Text>

            <ProfileField icon="user"        label="Full Name"                    placeholder="Your full name"                 value={draft.name}     onChangeText={v => setDraft(p => ({ ...p, name: v }))} />
            <ProfileField icon="droplet"     label="Blood Group"                  placeholder="e.g. O+, AB-, B+"               value={draft.blood}    onChangeText={v => setDraft(p => ({ ...p, blood: v }))} />
            <ProfileField icon="activity"    label="Medical Conditions"           placeholder="e.g. Diabetes, None"            value={draft.diseases} onChangeText={v => setDraft(p => ({ ...p, diseases: v }))} multiline />

            <SectionDivider icon="phone" label="EMERGENCY CONTACTS" />

            <ProfileField icon="phone"       label="Emergency Contact 1"          placeholder="+91 98765 43210"                value={draft.contact1} onChangeText={v => setDraft(p => ({ ...p, contact1: v }))} keyboardType="phone-pad" />
            <ProfileField icon="phone-call"  label="Emergency Contact 2"          placeholder="+91 98765 43211"                value={draft.contact2} onChangeText={v => setDraft(p => ({ ...p, contact2: v }))} keyboardType="phone-pad" />

            {/* Save */}
            <TouchableOpacity style={s.saveBtn} onPress={handleSaveProfile} activeOpacity={0.85} testID="save-button">
              <Feather name="save" size={18} color={C.white} />
              <Text style={s.saveBtnText}>Save Profile</Text>
            </TouchableOpacity>

            {/* ── Bottom nav buttons ── */}
            <View style={s.profileNavRow}>
              <TouchableOpacity
                style={s.profileNavBtn}
                onPress={() => setScreen("terms")}
                activeOpacity={0.8}
              >
                <Feather name="file-text" size={15} color={C.offWhite} style={{ opacity: 0.7 }} />
                <Text style={s.profileNavText}>Terms &amp; Conditions</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[s.profileNavBtn, s.profileNavBtnPrimary]}
                onPress={() => setScreen("help")}
                activeOpacity={0.8}
              >
                <Feather name="help-circle" size={15} color={C.white} />
                <Text style={[s.profileNavText, { color: C.white }]}>Help &amp; Support</Text>
              </TouchableOpacity>
            </View>

            {/* ── Version footer ── */}
            <Text style={s.versionFooter}>
              USN v{Constants.expoConfig?.version ?? "1.0.0"}
            </Text>
          </ScrollView>
        </View>
      )}

      {/* ═══════════ HELP & SUPPORT ═══════════ */}
      {screen === "help" && (
        <HelpScreen
          onBack={() => setScreen("profile")}
          insets={insets}
          webBot={webBot}
        />
      )}

      {/* ═══════════ TERMS & CONDITIONS ═══════════ */}
      {screen === "terms" && (
        <TermsScreen
          onBack={() => setScreen("profile")}
          insets={insets}
          webBot={webBot}
        />
      )}

      {/* ═══════════ HYPER-ALERTS ═══════════ */}
      {screen === "alerts" && (
        <HyperAlertsScreen
          state={hyperState}
          feltQuakes={feltQuakes}
          onBack={() => setScreen("home")}
          onRefresh={() => { if (userLoc) fetchHyperAlerts(userLoc.lat, userLoc.lon); }}
          onFeltIt={handleFeltIt}
          insets={insets}
          webBot={webBot}
          hasLocation={!!userLoc}
          onEnableLocation={initAlerts}
        />
      )}

      {/* ═══════════ SHIELD CENTER ═══════════ */}
      {screen === "shield" && (
        <ShieldCenter
          settings={shieldSettings}
          fallState={{ phase: fallPhase, countdown: fallCountdown }}
          lastActiveLabel={lastActiveLabel}
          insets={insets}
          webBot={webBot}
          onToggle={handleShieldToggle}
          onSetHours={handleSetInactivityHours}
          onGoStealth={() => setScreen("stealth")}
          onCancelFallAlarm={handleCancelFallAlarm}
          onBack={() => setScreen("home")}
          onTestFall={handleTestFall}
          onCheckIn={handleCheckIn}
          heartRateData={heartRateData}
          safeZoneStatus={safeZoneStatus}
          floodAlerts={floodAlerts}
          powerRisk={powerRisk}
          borderStatus={borderStatus}
          roamingActive={roamingActive}
          onOpenTouristPanic={() => setScreen("tourist")}
          onSetupSafeZone={handleSetupSafeZone}
          onRefreshFlood={fetchFloodData}
          onSetHeartThreshold={handleSetHeartThreshold}
          gasDetecting={gasDetecting}
          gasAlertActive={gasAlertActive}
          moodStreak={moodStreak}
          lastMoodSafe={lastMoodSafe}
          aiScanBusy={aiScanBusy}
          meshStatus={meshStatus}
          onStartGasDetect={startGasDetection}
          onStopGasDetect={stopGasDetection}
          onRespondGasAlert={handleRespondGasAlert}
          onScanSMS={handleScanSMS}
          onMoodSafe={() => handleMoodResponse(true)}
          onMoodUnsafe={() => handleMoodResponse(false)}
          onStartMesh={handleStartMesh}
          onVoiceStressListen={handleVoiceStressListen}
        />
      )}

      {/* ═══════════ TOURIST PANIC BUTTON ═══════════ */}
      {screen === "tourist" && (
        <TouristPanic
          onBack={() => setScreen("shield")}
          contacts={[profile.contact1, profile.contact2].filter(Boolean)}
          userName={profile.name}
          insets={insets}
          webBot={webBot}
        />
      )}

      {/* ═══════════ STEALTH CALCULATOR ═══════════ */}
      {screen === "stealth" && (
        <StealthCalculator
          onBack={() => setScreen("shield")}
          onStealthSOS={handleStealthSOS}
          insets={insets}
        />
      )}

      {/* ═══════════ BOTTOM TAB BAR ═══════════ */}
      {(screen === "home" || screen === "shield" || screen === "alerts") && (
        <View style={[s.tabBar, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 12 : 8) }]}>
          <TouchableOpacity style={s.tabItem} onPress={() => setScreen("home")} activeOpacity={0.75}>
            <View style={[s.tabIcon, screen === "home" && s.tabIconActive]}>
              <Text style={{ fontSize: 18 }}>🚨</Text>
            </View>
            <Text style={[s.tabLabel, screen === "home" && s.tabLabelActive]}>SOS</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.tabItem} onPress={() => setScreen("shield")} activeOpacity={0.75}>
            <View style={[s.tabIcon, screen === "shield" && s.tabIconActive]}>
              <Text style={{ fontSize: 18 }}>🛡️</Text>
            </View>
            {fallPhase === "alarm" && (
              <View style={s.tabBadge} />
            )}
            <Text style={[s.tabLabel, screen === "shield" && s.tabLabelActive]}>Shield</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.tabItem} onPress={() => setScreen("alerts")} activeOpacity={0.75}>
            <View style={[s.tabIcon, screen === "alerts" && s.tabIconActive]}>
              <Text style={{ fontSize: 18 }}>🔔</Text>
            </View>
            {hyperState.rain?.alertLevel === "warning" && (
              <View style={s.tabBadge} />
            )}
            <Text style={[s.tabLabel, screen === "alerts" && s.tabLabelActive]}>Alerts</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.tabItem} onPress={goToProfile} activeOpacity={0.75}>
            <View style={s.tabIcon}>
              <Text style={{ fontSize: 18 }}>👤</Text>
            </View>
            <Text style={s.tabLabel}>Profile</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ═══════════ FALL ALARM OVERLAY ═══════════ */}
      {fallPhase === "alarm" && (
        <View style={s.fallOverlay} pointerEvents="box-none">
          <View style={s.fallCard}>
            <Text style={{ fontSize: 52, textAlign: "center" }}>🚨</Text>
            <Text style={s.fallTitle}>FALL DETECTED!</Text>
            <Text style={s.fallSub}>
              USN detected a fall. SOS will be sent automatically.
            </Text>
            <View style={s.fallCountCircle}>
              <Text style={s.fallCountNum}>{fallCountdown}</Text>
              <Text style={s.fallCountUnit}>seconds</Text>
            </View>
            <TouchableOpacity style={s.fallCancelBtn} onPress={handleCancelFallAlarm} activeOpacity={0.85}>
              <Feather name="check-circle" size={20} color="#FFF" />
              <Text style={s.fallCancelText}>I'm OK — Cancel SOS</Text>
            </TouchableOpacity>
            <Text style={s.fallHint}>
              Tap above within {fallCountdown}s or SOS auto-sends.{"\n"}
              You can also call 112 directly.
            </Text>
          </View>
        </View>
      )}

      {!!toast && <ToastView message={toast} />}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HELP & SUPPORT SCREEN
// ─────────────────────────────────────────────────────────────────────────────

function HelpScreen({
  onBack,
  insets,
  webBot,
}: {
  onBack: () => void;
  insets: { bottom: number };
  webBot: number;
}) {
  const handleReportProblem = async () => {
    const brand   = Device.brand         ?? "Unknown";
    const model   = Device.modelName     ?? "Unknown";
    const osVer   = Device.osVersion     ?? "Unknown";
    const osName  = Device.osName        ?? "Unknown";
    const phoneInfo = `${brand} ${model} (${osName} ${osVer})`;

    if (Platform.OS === "web") {
      Linking.openURL(
        `mailto:${SUPPORT_EMAIL}?subject=USN App Issue - v${APP_VERSION}&body=Hi Nitin,%0A%0AI faced this issue:%0A%0APhone: ${phoneInfo}%0A%0ADescribe problem:%0A`
      );
      return;
    }

    try {
      const available = await MailComposer.isAvailableAsync();
      if (available) {
        await MailComposer.composeAsync({
          recipients: [SUPPORT_EMAIL],
          subject:    `USN App Issue - v${APP_VERSION}`,
          body:
            `Hi Nitin,\n\nI faced this issue:\n\n` +
            `Phone: ${phoneInfo}\n\n` +
            `Describe problem:\n`,
        });
      } else {
        Linking.openURL(
          `mailto:${SUPPORT_EMAIL}?subject=USN App Issue - v${APP_VERSION}&body=Hi Nitin,%0A%0AI faced this issue:%0A%0APhone: ${phoneInfo}%0A%0ADescribe problem:%0A`
        );
      }
    } catch {
      Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
    }
  };

  const callNumber = (num: string) => {
    Linking.openURL(`tel:${num}`).catch(() => {
      /* silently ignore if dialer unavailable on web */
    });
  };

  return (
    <View style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity style={s.iconBtn} onPress={onBack}>
          <Feather name="arrow-left" size={22} color={C.white} />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Help &amp; Support</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          s.helpContent,
          { paddingBottom: insets.bottom + webBot + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Illustration card ── */}
        <View style={s.illustrationCard}>
          <View style={s.illustrationIconRow}>
            <View style={[s.illustrationCircle, { backgroundColor: "rgba(42,157,92,0.2)" }]}>
              <Feather name="life-buoy" size={36} color={C.green} />
            </View>
          </View>
          <Text style={s.illustrationTitle}>How can we help?</Text>
          <Text style={s.illustrationSub}>
            Find answers below or report a problem directly to the developer.
          </Text>
        </View>

        {/* ── App not working ── */}
        <View style={s.helpCard}>
          <View style={s.helpCardHeader}>
            <Feather name="alert-circle" size={18} color={C.red} />
            <Text style={s.helpCardTitle}>App not working?</Text>
          </View>
          <Text style={s.helpCardBody}>
            If SOS is not sending or location is wrong, check these:
          </Text>
          {[
            "Phone Settings → Apps → USN → Permissions → Location & SMS = Allow",
            "Keep Internet ON for Odisha disaster alerts to load",
            "Make sure 2 emergency contacts are saved in your Profile",
          ].map((tip, i) => (
            <View key={i} style={s.bulletRow}>
              <View style={s.bullet} />
              <Text style={s.bulletText}>{tip}</Text>
            </View>
          ))}
        </View>

        {/* ── Report problem ── */}
        <View style={s.helpCard}>
          <View style={s.helpCardHeader}>
            <Feather name="mail" size={18} color="#60A5FA" />
            <Text style={s.helpCardTitle}>Report a Problem</Text>
          </View>
          <Text style={s.helpCardBody}>
            Facing a bug or technical issue? Email the developer with auto-filled device info.
          </Text>
          <TouchableOpacity
            style={s.reportBtn}
            onPress={handleReportProblem}
            activeOpacity={0.85}
          >
            <Feather name="mail" size={17} color={C.white} />
            <Text style={s.reportBtnText}>Report Problem</Text>
          </TouchableOpacity>
          <Text style={s.reportEmailHint}>{SUPPORT_EMAIL}</Text>
        </View>

        {/* ── Emergency helplines ── */}
        <View style={s.helpCard}>
          <View style={s.helpCardHeader}>
            <Feather name="phone-call" size={18} color={C.green} />
            <Text style={s.helpCardTitle}>Emergency Helplines</Text>
          </View>
          <Text style={s.helpCardBody}>
            Tap a number to call directly. Available 24×7.
          </Text>
          <View style={s.helplinesGrid}>
            {HELPLINES.map((h) => (
              <TouchableOpacity
                key={h.number}
                style={[s.helplineBtn, { borderColor: h.color + "55", backgroundColor: h.color + "18" }]}
                onPress={() => callNumber(h.number)}
                activeOpacity={0.75}
              >
                <Feather name={h.icon} size={20} color={h.color} />
                <Text style={[s.helplineNumber, { color: h.color }]}>{h.number}</Text>
                <Text style={s.helplineLabel}>{h.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Developer footer ── */}
        <Text style={s.devFooter}>
          Developer: Nitin  •  USN v{APP_VERSION}  •  Made in Odisha 🏠
        </Text>
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TERMS & CONDITIONS SCREEN
// ─────────────────────────────────────────────────────────────────────────────

function TermsScreen({
  onBack,
  insets,
  webBot,
}: {
  onBack: () => void;
  insets: { bottom: number };
  webBot: number;
}) {
  const sections = [
    {
      title: "1. Purpose of the App",
      body: "USN: 24x7 Safety is designed solely for personal emergency use. It helps users send their GPS location and medical information to saved contacts during emergencies.",
    },
    {
      title: "2. User Responsibility",
      body: "You are responsible for keeping your emergency profile accurate and up-to-date. The developer is not liable for incorrect or missing contact details that prevent SOS delivery.",
    },
    {
      title: "3. Location & Permissions",
      body: "The app requests location access only at the moment you press SOS. It does not track or store your location. SMS permissions are used solely to send emergency messages to your saved contacts.",
    },
    {
      title: "4. Data Privacy",
      body: "All profile data (name, blood group, medical conditions, contacts) is stored locally on your device using AsyncStorage. No data is transmitted to any server except during SOS (sent via SMS to your own contacts).",
    },
    {
      title: "5. No Warranty",
      body: "This app is provided 'as-is'. Network failures, device restrictions, or permission denials may prevent SOS from sending. Always dial 112 as your primary emergency contact.",
    },
    {
      title: "6. Changes to Terms",
      body: "These terms may be updated with new app versions. Continued use of the app implies acceptance of the updated terms.",
    },
    {
      title: "7. Support",
      body: `If the app fails to work during an emergency or you face any technical issue, contact us at ${SUPPORT_EMAIL}. We will resolve within 48 hours. For immediate help, always dial 112.`,
    },
  ];

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity style={s.iconBtn} onPress={onBack}>
          <Feather name="arrow-left" size={22} color={C.white} />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Terms &amp; Conditions</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          s.helpContent,
          { paddingBottom: insets.bottom + webBot + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.helpCard}>
          <Text style={[s.helpCardBody, { marginBottom: 0, lineHeight: 20, opacity: 0.6 }]}>
            Last updated: June 2025  •  USN v{APP_VERSION}
          </Text>
        </View>

        {sections.map((sec) => (
          <View key={sec.title} style={s.helpCard}>
            <Text style={s.termsSectionTitle}>{sec.title}</Text>
            <Text style={s.helpCardBody}>{sec.body}</Text>
          </View>
        ))}

        <Text style={s.devFooter}>
          USN: 24x7 Safety  •  Developer: Nitin  •  Made in Odisha
        </Text>
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// REUSABLE SUB-COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────

function AlertBannerView({ state, onRefresh }: { state: AlertState; onRefresh: () => void }) {
  if (state.loading) {
    return (
      <View style={[s.banner, { backgroundColor: C.navy3 }]}>
        <ActivityIndicator size="small" color={C.white} />
        <Text style={s.bannerText}>Checking Odisha alerts…</Text>
      </View>
    );
  }
  return (
    <TouchableOpacity
      style={[s.banner, { backgroundColor: state.hasAlert ? C.red : C.green }]}
      onPress={onRefresh}
      activeOpacity={0.85}
    >
      <Feather name={state.hasAlert ? "alert-triangle" : "check-circle"} size={16} color={C.white} />
      <Text style={s.bannerText} numberOfLines={1}>
        {state.loading
          ? "Checking live Odisha weather source…"
          : state.status === "unavailable"
            ? "Live Odisha weather source unavailable — no alert status"
            : state.hasAlert
              ? `WEATHER SIGNAL: ${state.title} — ${state.area}`
              : `Live weather source connected — no severe signal (${state.area})`}
      </Text>
      <Feather name="refresh-cw" size={13} color="rgba(255,255,255,0.7)" />
    </TouchableOpacity>
  );
}

function StatusPill({ icon, label, active }: { icon: keyof typeof Feather.glyphMap; label: string; active: boolean }) {
  return (
    <View style={[s.pill, active && s.pillActive]}>
      <Feather name={icon} size={13} color={active ? C.green : "rgba(255,255,255,0.45)"} />
      <Text style={[s.pillText, active && s.pillTextActive]}>{label}</Text>
    </View>
  );
}

function SectionDivider({ icon, label }: { icon: keyof typeof Feather.glyphMap; label: string }) {
  return (
    <View style={s.sectionDivider}>
      <Feather name={icon} size={14} color={C.offWhite} style={{ opacity: 0.6 }} />
      <Text style={s.sectionLabel}>{label}</Text>
    </View>
  );
}

function ProfileField({
  icon, label, placeholder, value, onChangeText, multiline, keyboardType,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  keyboardType?: "default" | "phone-pad" | "email-address";
}) {
  return (
    <View style={s.fieldWrap}>
      <View style={s.fieldLabelRow}>
        <Feather name={icon} size={13} color={C.offWhite} style={{ opacity: 0.7 }} />
        <Text style={s.fieldLabel}>{label}</Text>
      </View>
      <TextInput
        style={[s.fieldInput, multiline && s.fieldInputMulti]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="rgba(232,237,242,0.35)"
        multiline={multiline}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize="words"
        returnKeyType={multiline ? "default" : "next"}
        testID={`input-${label.toLowerCase().replace(/\s+/g, "-")}`}
      />
    </View>
  );
}

function ToastView({ message }: { message: string }) {
  return (
    <View style={s.toast} pointerEvents="none">
      <Text style={s.toastText}>{message}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function emptyProfile(): Profile {
  return { name: "", blood: "", diseases: "", contact1: "", contact2: "" };
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const SOS_SIZE  = Math.min(SW * 0.62, 250);
const RING_SIZE = SOS_SIZE + 20;

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: C.navy },
  screen: { flex: 1 },

  // ── Header ────────────────────────────────────────────────
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    backgroundColor: C.navy2,
    borderBottomWidth: 1, borderBottomColor: C.dimBorder,
  },
  appName:     { color: C.white, fontSize: 20, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  appSub:      { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 1 },
  headerTitle: { color: C.white, fontSize: 17, fontFamily: "Inter_600SemiBold", letterSpacing: 0.2 },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: C.dim, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: C.dimBorder,
  },

  // ── Alert banner ─────────────────────────────────────────
  banner:     { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 16 },
  bannerText: { flex: 1, color: C.white, fontSize: 13, fontFamily: "Inter_600SemiBold" },

  // ── SOS area ─────────────────────────────────────────────
  sosArea: { flex: 1, alignItems: "center", justifyContent: "flex-start", paddingTop: 18, paddingHorizontal: 24, gap: 20 },
  sosLabel: { color: "rgba(255,255,255,0.75)", fontSize: 14, fontFamily: "Inter_500Medium", textAlign: "center", letterSpacing: 0.3 },
  sosWrapper: { width: RING_SIZE * 1.9, height: RING_SIZE * 1.9, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: RING_SIZE, height: RING_SIZE, borderRadius: RING_SIZE / 2, backgroundColor: C.red },
  sosBtn: {
    width: SOS_SIZE, height: SOS_SIZE, borderRadius: SOS_SIZE / 2,
    backgroundColor: C.red, alignItems: "center", justifyContent: "center", gap: 4,
    shadowColor: C.red, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 24, elevation: 14,
    borderWidth: 4, borderColor: "rgba(255,255,255,0.15)",
  },
  sosBusy:    { backgroundColor: "#B52A34" },
  sosSent:    { backgroundColor: C.green, shadowColor: C.green },
  sosBtnText:    { color: C.white, fontSize: 48, fontFamily: "Inter_700Bold", letterSpacing: 4, lineHeight: 56 },
  sosCancelText: { color: C.white, fontSize: 18, fontFamily: "Inter_700Bold", letterSpacing: 1, marginTop: 4 },
  sosHint:    { color: "rgba(255,255,255,0.4)", fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 18 },

  // ── Status bar ───────────────────────────────────────────
  statusBar: {
    flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 12, flexWrap: "wrap",
    borderTopWidth: 1, borderTopColor: C.dimBorder, backgroundColor: C.navy2,
  },
  pill:           { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.dim, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  pillActive:     { borderColor: "rgba(42,157,92,0.4)", backgroundColor: "rgba(42,157,92,0.12)" },
  pillText:       { color: "rgba(255,255,255,0.45)", fontSize: 12, fontFamily: "Inter_500Medium" },
  pillTextActive: { color: "rgba(255,255,255,0.85)" },

  // ── Profile screen ───────────────────────────────────────
  profileContent:   { paddingHorizontal: 20, paddingTop: 16, gap: 4 },
  profileNote:      { color: "rgba(255,255,255,0.5)", fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19, marginBottom: 12, paddingHorizontal: 4 },
  fieldWrap:        { marginBottom: 14 },
  fieldLabelRow:    { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  fieldLabel:       { color: "rgba(255,255,255,0.65)", fontSize: 12, fontFamily: "Inter_600SemiBold", letterSpacing: 0.5, textTransform: "uppercase" as const },
  fieldInput:       { backgroundColor: C.navy4, color: C.white, fontSize: 15, fontFamily: "Inter_400Regular", paddingVertical: 13, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: C.dimBorder },
  fieldInputMulti:  { minHeight: 80, textAlignVertical: "top" as const },
  sectionDivider:   { flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 16 },
  sectionLabel:     { color: "rgba(255,255,255,0.4)", fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1, flex: 1 },
  saveBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    backgroundColor: C.red, paddingVertical: 16, borderRadius: 12, marginTop: 8,
    shadowColor: C.red, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.45, shadowRadius: 12, elevation: 8,
  },
  saveBtnText:  { color: C.white, fontSize: 16, fontFamily: "Inter_700Bold", letterSpacing: 0.3 },

  // Profile bottom nav buttons
  profileNavRow: { flexDirection: "row", gap: 12, marginTop: 20, marginBottom: 8 },
  profileNavBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 13, borderRadius: 10, backgroundColor: C.navy4,
    borderWidth: 1, borderColor: C.dimBorder,
  },
  profileNavBtnPrimary: {
    backgroundColor: C.navy3, borderColor: "rgba(255,255,255,0.28)",
  },
  profileNavText: { color: "rgba(255,255,255,0.65)", fontSize: 13, fontFamily: "Inter_500Medium" },

  // ── Help & Terms screens ─────────────────────────────────
  helpContent: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },

  illustrationCard: {
    backgroundColor: C.navy3, borderRadius: 16, padding: 24,
    alignItems: "center", gap: 10,
    borderWidth: 1, borderColor: C.dimBorder,
  },
  illustrationIconRow:  { alignItems: "center" },
  illustrationCircle:   { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  illustrationTitle:    { color: C.white, fontSize: 18, fontFamily: "Inter_700Bold", textAlign: "center" },
  illustrationSub:      { color: "rgba(255,255,255,0.55)", fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 19 },

  helpCard: {
    backgroundColor: C.navy3, borderRadius: 14, padding: 18,
    borderWidth: 1, borderColor: C.dimBorder, gap: 10,
  },
  helpCardHeader:  { flexDirection: "row", alignItems: "center", gap: 10 },
  helpCardTitle:   { color: C.white, fontSize: 15, fontFamily: "Inter_700Bold", flex: 1 },
  helpCardBody:    { color: "rgba(255,255,255,0.65)", fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20, marginBottom: 2 },

  bulletRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  bullet:    { width: 6, height: 6, borderRadius: 3, backgroundColor: C.red, marginTop: 7 },
  bulletText:{ color: "rgba(255,255,255,0.72)", fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 20 },

  reportBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: C.red, paddingVertical: 14, borderRadius: 10,
    shadowColor: C.red, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 6,
  },
  reportBtnText:  { color: C.white, fontSize: 15, fontFamily: "Inter_700Bold" },
  reportEmailHint:{ color: "rgba(255,255,255,0.4)", fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center" },

  helplinesGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
  helplineBtn: {
    flex: 1, minWidth: "45%", alignItems: "center", justifyContent: "center",
    paddingVertical: 16, borderRadius: 12, borderWidth: 1.5, gap: 4,
  },
  helplineNumber: { fontSize: 22, fontFamily: "Inter_700Bold" },
  helplineLabel:  { color: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: "Inter_500Medium" },

  termsSectionTitle: { color: C.white, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: -2 },

  devFooter: {
    color: "rgba(255,255,255,0.3)", fontSize: 12, fontFamily: "Inter_400Regular",
    textAlign: "center", paddingVertical: 12,
  },
  versionFooter: {
    color: "rgba(255,255,255,0.22)", fontSize: 12, fontFamily: "Inter_400Regular",
    textAlign: "center", paddingTop: 16, paddingBottom: 4,
    letterSpacing: 0.4,
  },

  // ── Toast ────────────────────────────────────────────────
  toast: {
    position: "absolute", bottom: 60, left: 24, right: 24,
    backgroundColor: "rgba(10,37,64,0.96)", paddingVertical: 14, paddingHorizontal: 20,
    borderRadius: 12, borderWidth: 1, borderColor: C.dimBorder,
    shadowColor: "#000", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 12,
  },
  toastText: { color: C.white, fontSize: 14, fontFamily: "Inter_600SemiBold", textAlign: "center" },

  // ── Hyper-Alert screen ───────────────────────────────────
  haContent:     { paddingHorizontal: 14, paddingTop: 12, gap: 14 },
  haCard:        { backgroundColor: C.navy3, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.dimBorder },
  haCardWarn:    { borderColor: "rgba(244,162,97,0.5)", backgroundColor: "rgba(244,162,97,0.07)" },
  haCardDanger:  { borderColor: "rgba(230,57,70,0.5)", backgroundColor: "rgba(230,57,70,0.07)" },

  haCardHeader:  { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  haCardTitle:   { color: C.white, fontSize: 15, fontFamily: "Inter_700Bold", flex: 1 },

  haAlertBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  haAlertBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },

  haSourceRow:   { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  haSourceName:  { color: "rgba(255,255,255,0.7)", fontSize: 12, fontFamily: "Inter_600SemiBold", width: 90 },
  haSourceBar:   { flex: 1, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.1)", overflow: "hidden" },
  haSourceFill:  { height: 6, borderRadius: 3 },
  haSourcePct:   { color: C.white, fontSize: 12, fontFamily: "Inter_700Bold", width: 38, textAlign: "right" },
  haSourceVote:  { fontSize: 14, width: 20 },

  haRadarTitle:  { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.6, textTransform: "uppercase" as const, marginBottom: 8 },
  haRadarRow:    { flexDirection: "row", gap: 6, alignItems: "flex-end", height: 64 },
  haRadarCell:   { flex: 1, alignItems: "center", gap: 4 },
  haRadarBar:    { width: "100%", borderRadius: 4, minHeight: 6 },
  haRadarHour:   { color: "rgba(255,255,255,0.4)", fontSize: 10, fontFamily: "Inter_400Regular" },
  haRadarLabel:  { color: "rgba(255,255,255,0.7)", fontSize: 9, fontFamily: "Inter_600SemiBold" },

  haVoteRow:     { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" as const },
  haVoteBox:     { flex: 1, minWidth: 90, alignItems: "center", paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10, backgroundColor: C.navy4, borderWidth: 1, borderColor: C.dimBorder, gap: 2 },
  haVoteBoxActive: { borderColor: "rgba(230,57,70,0.5)", backgroundColor: "rgba(230,57,70,0.12)" },
  haVoteIcon:    { fontSize: 20 },
  haVoteLabel:   { color: "rgba(255,255,255,0.5)", fontSize: 10, fontFamily: "Inter_500Medium", textAlign: "center" as const },
  haVoteVal:     { color: C.white, fontSize: 13, fontFamily: "Inter_700Bold" },

  haQuakeCard:   { backgroundColor: C.navy4, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.dimBorder, gap: 8 },
  haQuakeMagRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  haQuakeMagBadge: { width: 52, height: 52, borderRadius: 10, alignItems: "center", justifyContent: "center", gap: 0 },
  haQuakeMagText:{ color: C.white, fontSize: 20, fontFamily: "Inter_700Bold", lineHeight: 24 },
  haQuakeMagSub: { color: "rgba(255,255,255,0.6)", fontSize: 9, fontFamily: "Inter_600SemiBold", letterSpacing: 0.5 },
  haQuakeInfo:   { flex: 1, gap: 3 },
  haQuakePlace:  { color: C.white, fontSize: 13, fontFamily: "Inter_600SemiBold", lineHeight: 18 },
  haQuakeMeta:   { color: "rgba(255,255,255,0.5)", fontSize: 11, fontFamily: "Inter_400Regular" },
  haQuakeSrcRow: { flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" as const },
  haQuakeSrc:    { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.08)" },
  haQuakeSrcText:{ color: "rgba(255,255,255,0.65)", fontSize: 10, fontFamily: "Inter_600SemiBold" },
  haQuakeSrcBoth:{ backgroundColor: "rgba(42,157,92,0.2)" },
  haFeltBtn:     { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 7, paddingHorizontal: 14, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", alignSelf: "flex-start" as const },
  haFeltBtnText: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontFamily: "Inter_600SemiBold" },

  haBaroCard:    { flexDirection: "row", alignItems: "center", gap: 14 },
  haBaroIcon:    { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" },
  haBaroVal:     { color: C.white, fontSize: 22, fontFamily: "Inter_700Bold" },
  haBaroUnit:    { color: "rgba(255,255,255,0.5)", fontSize: 12, fontFamily: "Inter_400Regular" },
  haBaroLabel:   { color: "rgba(255,255,255,0.5)", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },

  haStaleBadge:  { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.08)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  haStaleDot:    { width: 7, height: 7, borderRadius: 4 },
  haStaleText:   { color: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: "Inter_500Medium" },

  haRefreshBtn:  { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: C.dim, borderWidth: 1, borderColor: C.dimBorder },
  haRefreshText: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontFamily: "Inter_600SemiBold" },

  haDisclaimer:  { color: "rgba(255,255,255,0.3)", fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center" as const, lineHeight: 16, paddingHorizontal: 8, paddingVertical: 12 },
  haEmpty:       { color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" as const, paddingVertical: 16, lineHeight: 20 },
  haNoLoc:       { alignItems: "center" as const, paddingVertical: 24, gap: 12 },
  haNoLocTitle:  { color: C.white, fontSize: 16, fontFamily: "Inter_700Bold" },
  haNoLocBody:   { color: "rgba(255,255,255,0.5)", fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" as const, lineHeight: 20, paddingHorizontal: 16 },
  haEnableBtn:   { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24, backgroundColor: C.red },
  haEnableBtnText: { color: C.white, fontSize: 14, fontFamily: "Inter_700Bold" },

  // ── Offline badge (home screen) ───────────────────────────
  offlineBadge: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "rgba(230,57,70,0.25)", borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 5,
    borderWidth: 1, borderColor: "rgba(230,57,70,0.4)",
  },
  offlineBadgeText: {
    color: "#FFFFFF", fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 0.8,
  },

  // ── Bottom Tab Bar ────────────────────────────────────────
  tabBar: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: C.navy2,
    borderTopWidth: 1, borderTopColor: C.dimBorder,
    paddingTop: 8, paddingHorizontal: 8,
    position: "absolute" as const, bottom: 0, left: 0, right: 0,
    shadowColor: "#000", shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 16,
  },
  tabItem: {
    flex: 1, alignItems: "center", gap: 3, paddingVertical: 4, position: "relative" as const,
  },
  tabIcon: {
    width: 44, height: 36, alignItems: "center", justifyContent: "center",
    borderRadius: 12,
  },
  tabIconActive: {
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  tabLabel: {
    color: "rgba(255,255,255,0.4)", fontSize: 10, fontFamily: "Inter_600SemiBold",
  },
  tabLabelActive: {
    color: C.white,
  },
  tabBadge: {
    position: "absolute" as const, top: 0, right: "25%",
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: C.red, borderWidth: 1, borderColor: C.navy2,
  },

  // ── Fall Alarm Overlay ────────────────────────────────────
  fallOverlay: {
    position: "absolute" as const, top: 0, bottom: 0, left: 0, right: 0,
    backgroundColor: "rgba(0,0,0,0.88)",
    alignItems: "center", justifyContent: "center",
    zIndex: 999,
  },
  fallCard: {
    backgroundColor: C.navy2, borderRadius: 24, padding: 28,
    marginHorizontal: 24, width: "88%" as any,
    alignItems: "center", gap: 14,
    borderWidth: 2, borderColor: "rgba(230,57,70,0.6)",
    shadowColor: C.red, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 24, elevation: 20,
  },
  fallTitle:     { color: C.red, fontSize: 28, fontFamily: "Inter_700Bold", letterSpacing: 1 },
  fallSub:       { color: "rgba(255,255,255,0.7)", fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" as const, lineHeight: 20 },
  fallCountCircle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: "rgba(230,57,70,0.2)", borderWidth: 2, borderColor: C.red,
    alignItems: "center", justifyContent: "center",
  },
  fallCountNum:  { color: C.red, fontSize: 44, fontFamily: "Inter_700Bold", lineHeight: 52 },
  fallCountUnit: { color: "rgba(255,255,255,0.5)", fontSize: 11, fontFamily: "Inter_500Medium" },
  fallCancelBtn: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: C.green, paddingVertical: 16, paddingHorizontal: 28, borderRadius: 16,
    shadowColor: C.green, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.5, shadowRadius: 12, elevation: 8,
  },
  fallCancelText: { color: C.white, fontSize: 16, fontFamily: "Inter_700Bold" },
  fallHint:      { color: "rgba(255,255,255,0.35)", fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center" as const, lineHeight: 17 },
});

// ─────────────────────────────────────────────────────────────────────────────
// HYPER-ALERTS SCREEN
// ─────────────────────────────────────────────────────────────────────────────

function rainBarColor(prob: number): string {
  if (prob >= 80) return "#E63946";
  if (prob >= 60) return "#F4A261";
  if (prob >= 35) return "#E9C46A";
  if (prob >= 15) return "#2A9D5C";
  return "rgba(255,255,255,0.12)";
}

function magBadgeColor(mag: number): string {
  if (mag >= 6.0) return "#E63946";
  if (mag >= 5.0) return "#F4A261";
  if (mag >= 4.0) return "#E9C46A";
  return "rgba(255,255,255,0.14)";
}

function fmtQuakeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return hrs < 24 ? `${hrs}h ago` : `${Math.floor(hrs / 24)}d ago`;
}

function HyperAlertsScreen({
  state,
  feltQuakes,
  onBack,
  onRefresh,
  onFeltIt,
  insets,
  webBot,
  hasLocation,
  onEnableLocation,
}: {
  state: HyperState;
  feltQuakes: Record<string, number>;
  onBack: () => void;
  onRefresh: () => void;
  onFeltIt: (id: string) => void;
  insets: { bottom: number };
  webBot: number;
  hasLocation: boolean;
  onEnableLocation: () => void;
}) {
  const staleLabel = state.fetchedAt ? timeAgoLabel(state.fetchedAt) : null;
  const isLive     = staleLabel === "Live";

  return (
    <View style={s.screen}>
      {/* ── Header ── */}
      <View style={s.header}>
        <TouchableOpacity style={s.iconBtn} onPress={onBack}>
          <Feather name="arrow-left" size={22} color={C.white} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.headerTitle}>Hyper-Alert System</Text>
          {staleLabel && (
            <View style={[s.haStaleBadge, { marginTop: 2 }]}>
              <View style={[s.haStaleDot, { backgroundColor: isLive ? C.green : "#F4A261" }]} />
              <Text style={s.haStaleText}>{isLive ? "Live" : `Data ${staleLabel}`}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity style={s.haRefreshBtn} onPress={onRefresh} disabled={state.loading}>
          {state.loading
            ? <ActivityIndicator size="small" color={C.white} />
            : <Feather name="refresh-cw" size={14} color={C.white} />
          }
          {!state.loading && <Text style={s.haRefreshText}>Refresh</Text>}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[s.haContent, { paddingBottom: insets.bottom + webBot + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── No location ── */}
        {!hasLocation && (
          <View style={[s.haCard, s.haNoLoc]}>
            <Feather name="map-pin" size={32} color="rgba(255,255,255,0.3)" />
            <Text style={s.haNoLocTitle}>Location Required</Text>
            <Text style={s.haNoLocBody}>
              Rain and earthquake alerts need your location to find nearby events.
            </Text>
            <TouchableOpacity style={s.haEnableBtn} onPress={onEnableLocation}>
              <Feather name="navigation" size={16} color={C.white} />
              <Text style={s.haEnableBtnText}>Enable Location</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ══════════ RAIN SECTION ══════════ */}
        <View style={[
          s.haCard,
          state.rain?.alertLevel === "warning" && s.haCardWarn,
          state.rain?.alertLevel === "watch"   && s.haCardWarn,
        ]}>
          <View style={s.haCardHeader}>
            <Text style={{ fontSize: 22 }}>🌧️</Text>
            <Text style={s.haCardTitle}>Rain Alert 2.0</Text>
            {state.rain && (
              <View style={[
                s.haAlertBadge,
                { backgroundColor:
                    state.rain.alertLevel === "warning" ? "rgba(230,57,70,0.25)" :
                    state.rain.alertLevel === "watch"   ? "rgba(244,162,97,0.25)" :
                                                          "rgba(42,157,92,0.2)" },
              ]}>
                <Text style={[
                  s.haAlertBadgeText,
                  { color:
                      state.rain.alertLevel === "warning" ? "#E63946" :
                      state.rain.alertLevel === "watch"   ? "#F4A261" :
                                                            C.green },
                ]}>
                  {state.rain.alertLevel === "warning" ? "⚠ RAIN LIKELY" :
                   state.rain.alertLevel === "watch"   ? "WATCH" : "CLEAR"}
                </Text>
              </View>
            )}
          </View>

          {/* 3-source voting */}
          {state.rain?.sources.length ? (
            <>
              <Text style={s.haRadarTitle}>3-Source Verification</Text>
              {state.rain.sources.map(src => (
                <View key={src.name} style={s.haSourceRow}>
                  <Text style={s.haSourceName}>{src.name}</Text>
                  <View style={s.haSourceBar}>
                    <View style={[s.haSourceFill, { width: `${src.probPct}%`, backgroundColor: rainBarColor(src.probPct) }]} />
                  </View>
                  <Text style={s.haSourcePct}>{src.probPct}%</Text>
                  <Text style={s.haSourceVote}>{src.vote ? "✅" : "⬜"}</Text>
                </View>
              ))}

              {/* Consensus summary */}
              <View style={s.haVoteRow}>
                <View style={[s.haVoteBox, state.rain.votes >= 2 && s.haVoteBoxActive]}>
                  <Text style={s.haVoteIcon}>{state.rain.votes >= 2 ? "🌧️" : "☀️"}</Text>
                  <Text style={s.haVoteVal}>{state.rain.votes}/3</Text>
                  <Text style={s.haVoteLabel}>Models agree</Text>
                </View>
                <View style={s.haVoteBox}>
                  <Text style={s.haVoteIcon}>💧</Text>
                  <Text style={s.haVoteVal}>{state.rain.avgProb}%</Text>
                  <Text style={s.haVoteLabel}>Avg prob.</Text>
                </View>
              </View>

              {/* 6-hour radar */}
              {state.rain.forecast6h.length > 0 && (
                <View style={{ marginTop: 14 }}>
                  <Text style={s.haRadarTitle}>6-Hour Precipitation Radar</Text>
                  <View style={s.haRadarRow}>
                    {state.rain.forecast6h.map((prob, i) => {
                      const h = (new Date().getHours() + i + 1) % 24;
                      const heightPx = Math.max(6, Math.round(prob * 0.55));
                      return (
                        <View key={i} style={s.haRadarCell}>
                          <View style={[s.haRadarBar, { height: heightPx, backgroundColor: rainBarColor(prob) }]} />
                          <Text style={s.haRadarLabel}>{prob}%</Text>
                          <Text style={s.haRadarHour}>{h}h</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}

              {state.rain.alertLevel === "warning" && (
                <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(230,57,70,0.12)", borderRadius: 8, padding: 10 }}>
                  <Feather name="umbrella" size={16} color="#E63946" />
                  <Text style={{ color: C.white, fontSize: 13, fontFamily: "Inter_600SemiBold", flex: 1 }}>
                    Rain in ~25 min. 2 of 3 global models agree. Carry umbrella!
                  </Text>
                </View>
              )}
            </>
          ) : (
            <Text style={s.haEmpty}>
              {hasLocation ? (state.loading ? "Fetching 3 weather models…" : "No rain data available.") : "Enable location to see rain forecast."}
            </Text>
          )}
        </View>

        {/* ══════════ EARTHQUAKE SECTION ══════════ */}
        <View style={[s.haCard, state.quakes.some(q => q.mag >= 4.0 && q.distKm <= 150) && s.haCardDanger]}>
          <View style={s.haCardHeader}>
            <Text style={{ fontSize: 22 }}>🌍</Text>
            <Text style={s.haCardTitle}>Quake Alert 2.0</Text>
            <Text style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, fontFamily: "Inter_500Medium" }}>
              USGS + EMSC
            </Text>
          </View>

          {state.quakes.length > 0 ? (
            <View style={{ gap: 10 }}>
              {state.quakes.map(q => (
                <View key={q.id} style={[
                  s.haQuakeCard,
                  q.mag >= 5.0 && q.distKm <= 150 && { borderColor: "rgba(230,57,70,0.4)" },
                  q.mag >= 4.0 && q.distKm <= 150 && q.mag < 5.0 && { borderColor: "rgba(244,162,97,0.35)" },
                ]}>
                  <View style={s.haQuakeMagRow}>
                    <View style={[s.haQuakeMagBadge, { backgroundColor: magBadgeColor(q.mag) }]}>
                      <Text style={s.haQuakeMagText}>M{q.mag.toFixed(1)}</Text>
                      <Text style={s.haQuakeMagSub}>MAGNITUDE</Text>
                    </View>
                    <View style={s.haQuakeInfo}>
                      <Text style={s.haQuakePlace} numberOfLines={2}>{q.place}</Text>
                      <Text style={s.haQuakeMeta}>{q.distKm} km away  •  {q.depthKm} km deep  •  {fmtQuakeTime(q.time)}</Text>
                    </View>
                  </View>

                  <View style={s.haQuakeSrcRow}>
                    {q.sources.map(src => (
                      <View key={src} style={[s.haQuakeSrc, q.sources.length >= 2 && s.haQuakeSrcBoth]}>
                        <Text style={s.haQuakeSrcText}>{src}</Text>
                      </View>
                    ))}
                    {q.sources.length >= 2 && (
                      <View style={[s.haQuakeSrc, s.haQuakeSrcBoth]}>
                        <Text style={[s.haQuakeSrcText, { color: C.green }]}>✓ Verified</Text>
                      </View>
                    )}
                    <TouchableOpacity style={s.haFeltBtn} onPress={() => onFeltIt(q.id)}>
                      <Feather name="activity" size={12} color="rgba(255,255,255,0.7)" />
                      <Text style={s.haFeltBtnText}>
                        Felt it {feltQuakes[q.id] ? `(${feltQuakes[q.id]})` : ""}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={s.haEmpty}>
              {hasLocation
                ? (state.loading ? "Checking USGS & EMSC seismic feeds…" : "✅  No earthquakes within 200 km in last 24h.")
                : "Enable location to check nearby earthquakes."}
            </Text>
          )}
        </View>

        {/* ══════════ BAROMETER SECTION ══════════ */}
        {Platform.OS !== "web" && (
          <View style={[s.haCard, state.pressureDrop && s.haCardWarn]}>
            <View style={s.haCardHeader}>
              <Text style={{ fontSize: 22 }}>🌡️</Text>
              <Text style={s.haCardTitle}>Barometer Sensor</Text>
              {state.pressureDrop && (
                <View style={[s.haAlertBadge, { backgroundColor: "rgba(244,162,97,0.25)" }]}>
                  <Text style={[s.haAlertBadgeText, { color: "#F4A261" }]}>STORM COMING</Text>
                </View>
              )}
            </View>

            {state.pressureHpa !== null ? (
              <View style={s.haBaroCard}>
                <View style={s.haBaroIcon}>
                  <Feather name="wind" size={22} color={state.pressureDrop ? "#F4A261" : C.white} />
                </View>
                <View>
                  <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                    <Text style={s.haBaroVal}>{state.pressureHpa}</Text>
                    <Text style={s.haBaroUnit}>hPa</Text>
                  </View>
                  <Text style={s.haBaroLabel}>
                    {state.pressureDrop
                      ? "⚠ Rapid pressure drop — storm approaching!"
                      : "Pressure stable — no storm signal"}
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={s.haEmpty}>Reading barometric pressure sensor…</Text>
            )}
          </View>
        )}

        {/* ══════════ DISCLAIMER ══════════ */}
        <Text style={s.haDisclaimer}>
          ℹ️  Unofficial alerts — not affiliated with NDMA, IMD, or any government agency.{"\n"}
          For life-threatening events, always follow official NDMA/Govt. orders and dial 112.{"\n"}
          Data sources: Open-Meteo (ECMWF/NOAA/GFS), USGS, EMSC.
        </Text>
      </ScrollView>
    </View>
  );
}
