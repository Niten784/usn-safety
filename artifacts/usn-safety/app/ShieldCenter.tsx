/**
 * USN Safety v4.0 — Shield Center Screen
 * All 15 features across 3 phases — fully interactive
 */

import { Feather } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const C = {
  navy:      "#0A2540",
  navy2:     "#0F2F52",
  navy3:     "#1A3A5C",
  navy4:     "#243E63",
  red:       "#E63946",
  green:     "#2A9D5C",
  amber:     "#F4A261",
  blue:      "#3B82F6",
  purple:    "#8B5CF6",
  teal:      "#14B8A6",
  white:     "#FFFFFF",
  offWhite:  "#E8EDF2",
  dim:       "rgba(255,255,255,0.12)",
  dimBorder: "rgba(255,255,255,0.18)",
};

// ── Exported types ─────────────────────────────────────────────────────────────

export interface ShieldSettings {
  // Phase 1
  fallDetection:      boolean;
  stealthMode:        boolean;
  audioProof:         boolean;
  inactivityAlert:    boolean;
  inactivityHours:    number;
  // Phase 2
  heartRateSOS:       boolean;
  heartRateThreshold: number;
  safeZone:           boolean;
  safeZoneRadius:     number;
  safeZoneName:       string;
  floodAlert:         boolean;
  powerCutPredict:    boolean;
  touristPanic:       boolean;
  borderAlert:        boolean;
  // Phase 3
  betaFeatures:       boolean;
  gasDetect:          boolean;
  aiScanner:          boolean;
  moodCheckin:        boolean;
  voiceStress:        boolean;
  meshSOS:            boolean;
}

export interface FloodAlert {
  district:   string;
  river:      string;
  level:      number;
  risk:       "low" | "medium" | "high" | "critical";
  rainfall24h: number;
}

export interface AIResult {
  threat: boolean;
  level:  "none" | "low" | "medium" | "high";
  reason: string;
  available?: boolean;
}

// ── Component props ────────────────────────────────────────────────────────────

interface FallState {
  phase:     "idle" | "freefall" | "impact" | "alarm";
  countdown: number;
}

interface ShieldCenterProps {
  settings:          ShieldSettings;
  fallState:         FallState;
  lastActiveLabel:   string;
  insets:            { bottom: number };
  webBot:            number;

  // Phase 1 callbacks
  onToggle:          (key: keyof ShieldSettings) => void;
  onSetHours:        (h: number) => void;
  onGoStealth:       () => void;
  onCancelFallAlarm: () => void;
  onBack:            () => void;
  onTestFall:        () => void;
  onCheckIn:         () => void;

  // Phase 2 state
  heartRateData:     { hr: number; ts: number } | null;
  safeZoneStatus:    "inside" | "outside" | "unknown";
  floodAlerts:       FloodAlert[];
  powerRisk:         number | null;
  borderStatus:      "in_odisha" | "outside" | "unknown";
  roamingActive:     boolean;

  // Phase 2 callbacks
  onOpenTouristPanic: () => void;
  onSetupSafeZone:    (radiusM: number, name: string) => void;
  onRefreshFlood:     () => void;
  onSetHeartThreshold:(bpm: number) => void;

  // Phase 3 state
  gasDetecting:      boolean;
  gasAlertActive:    boolean;
  moodStreak:        number;
  lastMoodSafe:      boolean | null;
  aiScanBusy:        boolean;
  meshStatus:        "idle" | "scanning" | "connected";

  // Phase 3 callbacks
  onStartGasDetect:  () => void;
  onStopGasDetect:   () => void;
  onRespondGasAlert: (sendSOS: boolean) => void;
  onScanSMS:         (text: string) => Promise<AIResult>;
  onMoodSafe:        () => void;
  onMoodUnsafe:      () => void;
  onStartMesh:       () => void;
  onVoiceStressListen: () => void;
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ShieldCenter(p: ShieldCenterProps) {
  const [hoursInput,    setHoursInput]    = useState(String(p.settings.inactivityHours));
  const [hrInput,       setHrInput]       = useState(String(p.settings.heartRateThreshold || 140));
  const [zoneRadInput,  setZoneRadInput]  = useState(String(p.settings.safeZoneRadius || 200));
  const [zoneNameInput, setZoneNameInput] = useState(p.settings.safeZoneName || "Home");
  const [smsInput,      setSmsInput]      = useState("");
  const [scanResult,    setScanResult]    = useState<AIResult | null>(null);

  const handleHoursBlur = () => {
    const n = parseInt(hoursInput, 10);
    if (!isNaN(n) && n >= 1 && n <= 72) p.onSetHours(n);
    else setHoursInput(String(p.settings.inactivityHours));
  };

  const handleHRBlur = () => {
    const n = parseInt(hrInput, 10);
    if (!isNaN(n) && n >= 100 && n <= 200) p.onSetHeartThreshold(n);
    else setHrInput(String(p.settings.heartRateThreshold || 140));
  };

  const handleSafeZoneApply = () => {
    const r = parseInt(zoneRadInput, 10);
    if (!isNaN(r) && r >= 50 && r <= 2000)
      p.onSetupSafeZone(r, zoneNameInput || "Home");
  };

  const handleScan = async () => {
    if (!smsInput.trim()) return;
    const result = await p.onScanSMS(smsInput.trim());
    setScanResult(result);
  };

  const riskColor = (r: FloodAlert["risk"]) => {
    if (r === "critical") return C.red;
    if (r === "high")     return "#FF6B35";
    if (r === "medium")   return C.amber;
    return C.green;
  };

  return (
    <View style={sc.screen}>
      {/* Header */}
      <View style={sc.header}>
        <TouchableOpacity style={sc.iconBtn} onPress={p.onBack}>
          <Feather name="arrow-left" size={22} color={C.white} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={sc.title}>Shield Center</Text>
          <Text style={sc.subtitle}>Ultimate Shield v4.0 — 15 AI Features</Text>
        </View>
        <View style={[sc.badge, { backgroundColor: "rgba(59,130,246,0.2)", borderColor: "rgba(59,130,246,0.4)" }]}>
          <Text style={[sc.badgeText, { color: C.blue }]}>AI</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[sc.content, { paddingBottom: p.insets.bottom + p.webBot + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* AI Status banner */}
        <View style={sc.aiBanner}>
          <View style={sc.aiDot} />
          <Text style={sc.aiText}>USN Shield runs enabled sensors and live checks. Each card below shows when a source is unavailable.</Text>
          <Feather name="cpu" size={14} color={C.blue} />
        </View>

        {/* ════════════ PHASE 1 — CORE LIFE SAVING ════════════ */}
        <SectionHeader color={C.red} label="PHASE 1 — CORE LIFE SAVING" badge="ACTIVE" badgeColor={C.green} />

        {/* 1. Fall Detection */}
        <View style={[sc.card, p.settings.fallDetection && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.fallDetection ? "rgba(230,57,70,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🚨</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>1. Fall Detection</Text>
              <Text style={sc.cardSub}>
                {p.fallState.phase === "alarm"    ? `⚠ FALL DETECTED — ${p.fallState.countdown}s to SOS`
                : p.fallState.phase === "freefall" ? "Free-fall detected…"
                : p.fallState.phase === "impact"   ? "Impact detected — checking stillness…"
                : p.settings.fallDetection         ? "Active — Accelerometer monitoring" : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.fallDetection}
              onValueChange={() => p.onToggle("fallDetection")}
              trackColor={{ false: C.dim, true: "rgba(230,57,70,0.5)" }}
              thumbColor={p.settings.fallDetection ? C.red : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>
            Free-fall {">"}1.5s + impact spike + 10s stillness = 15-sec alarm then auto-SOS with "Auto Fall Detected".
          </Text>
          {p.settings.fallDetection && (
            <View style={sc.cardActions}>
              {p.fallState.phase === "alarm" && (
                <TouchableOpacity style={[sc.actionBtn, { backgroundColor: "rgba(230,57,70,0.2)", borderColor: C.red }]} onPress={p.onCancelFallAlarm}>
                  <Feather name="x-circle" size={13} color={C.red} />
                  <Text style={[sc.actionText, { color: C.red }]}>I'm OK — Cancel</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* 2. Stealth Mode */}
        <View style={[sc.card, p.settings.stealthMode && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.stealthMode ? "rgba(139,92,246,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🧮</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>2. Stealth Mode</Text>
              <Text style={sc.cardSub}>{p.settings.stealthMode ? "Calculator disguise active" : "Off"}</Text>
            </View>
            <Switch
              value={p.settings.stealthMode}
              onValueChange={() => p.onToggle("stealthMode")}
              trackColor={{ false: C.dim, true: "rgba(139,92,246,0.5)" }}
              thumbColor={p.settings.stealthMode ? C.purple : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Type 3+2+1= in fake Calculator → Silent SOS (vibration only, no sound, no UI change).</Text>
          {p.settings.stealthMode && (
            <View style={sc.cardActions}>
              <TouchableOpacity style={[sc.actionBtn, { backgroundColor: "rgba(139,92,246,0.15)", borderColor: "rgba(139,92,246,0.4)" }]} onPress={p.onGoStealth}>
                <Feather name="grid" size={13} color={C.purple} />
                <Text style={[sc.actionText, { color: C.purple }]}>Open Calculator</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 3. Audio + Photo Proof */}
        <View style={[sc.card, p.settings.audioProof && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.audioProof ? "rgba(59,130,246,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🎤</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>3. Audio + Photo Proof</Text>
              <Text style={sc.cardSub}>{p.settings.audioProof ? "Records on every SOS" : "Off"}</Text>
            </View>
            <Switch
              value={p.settings.audioProof}
              onValueChange={() => p.onToggle("audioProof")}
              trackColor={{ false: C.dim, true: "rgba(59,130,246,0.5)" }}
              thumbColor={p.settings.audioProof ? C.blue : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>On SOS: records up to 30 seconds of audio and opens the camera. A usable link is sent only when cloud upload is configured; otherwise media stays on this device.</Text>
          {p.settings.audioProof && (
            <View style={[sc.infoRow, { marginTop: 4 }]}>
              <Feather name="cloud" size={12} color="rgba(255,255,255,0.4)" />
              <Text style={sc.infoText}>Cloud upload is optional. An SMS never claims a photo or recording was attached unless a real URL was returned.</Text>
            </View>
          )}
        </View>

        {/* 4. Inactivity Alert */}
        <View style={[sc.card, p.settings.inactivityAlert && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.inactivityAlert ? "rgba(244,162,97,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>⏰</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>4. Inactivity Alert</Text>
              <Text style={sc.cardSub}>{p.settings.inactivityAlert ? `Alert after ${p.settings.inactivityHours}h silence` : "Off"}</Text>
            </View>
            <Switch
              value={p.settings.inactivityAlert}
              onValueChange={() => p.onToggle("inactivityAlert")}
              trackColor={{ false: C.dim, true: "rgba(244,162,97,0.5)" }}
              thumbColor={p.settings.inactivityAlert ? C.amber : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>No app activity for set hours → sends "Please check on me" + last location to emergency contacts.</Text>
          {p.settings.inactivityAlert && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <View style={sc.infoRow}>
                <Feather name="clock" size={12} color="rgba(255,255,255,0.5)" />
                <Text style={sc.infoText}>Last seen: {p.lastActiveLabel}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={sc.cardSub}>Alert after:</Text>
                <TextInput style={sc.miniInput} value={hoursInput} onChangeText={setHoursInput} onBlur={handleHoursBlur} keyboardType="number-pad" maxLength={2} />
                <Text style={sc.cardSub}>hours</Text>
              </View>
              <TouchableOpacity style={sc.checkInBtn} onPress={p.onCheckIn}>
                <Feather name="check-circle" size={14} color={C.green} />
                <Text style={[sc.actionText, { color: C.green }]}>I'm Safe — Check In Now</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ════════════ PHASE 2 — SMART DISASTER + GEO ════════════ */}
        <SectionHeader color={C.amber} label="PHASE 2 — SMART DISASTER + GEO" badge="LIVE" badgeColor={C.amber} />

        {/* 5. Heart Rate SOS */}
        <View style={[sc.card, p.settings.heartRateSOS && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.heartRateSOS ? "rgba(230,57,70,0.15)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>💓</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>5. Heart Rate SOS</Text>
              <Text style={sc.cardSub}>
                {p.heartRateData
                  ? `HR: ${p.heartRateData.hr} BPM — ${p.heartRateData.hr >= (p.settings.heartRateThreshold || 140) ? "⚠ HIGH" : "Normal"}`
                  : p.settings.heartRateSOS ? "Unavailable in this build" : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.heartRateSOS}
              onValueChange={() => p.onToggle("heartRateSOS")}
              disabled
              trackColor={{ false: C.dim, true: "rgba(230,57,70,0.5)" }}
              thumbColor={p.settings.heartRateSOS ? C.red : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>
             Health Connect / Samsung Health integration is not installed in this build, so no heart-rate reading or SOS monitoring is active.
          </Text>
          {p.settings.heartRateSOS && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={sc.cardSub}>Alert above:</Text>
                <TextInput style={sc.miniInput} value={hrInput} onChangeText={setHrInput} onBlur={handleHRBlur} keyboardType="number-pad" maxLength={3} />
                <Text style={sc.cardSub}>BPM</Text>
              </View>
              {p.heartRateData ? (
                <View style={[sc.statRow, { backgroundColor: "rgba(230,57,70,0.1)" }]}>
                  <Text style={sc.statLabel}>Current HR</Text>
                  <Text style={[sc.statValue, { color: p.heartRateData.hr >= (p.settings.heartRateThreshold || 140) ? C.red : C.green }]}>
                    {p.heartRateData.hr} BPM
                  </Text>
                </View>
              ) : (
                <View style={[sc.infoRow]}>
                  <Feather name="info" size={12} color={C.amber} />
                   <Text style={sc.infoText}>Unavailable — this build has no Health Connect or Samsung Health reader.</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* 6. Safe Zone Alert */}
        <View style={[sc.card, p.settings.safeZone && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.safeZone ? "rgba(42,157,92,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🏠</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>6. Safe Zone Alert</Text>
              <Text style={sc.cardSub}>
                {p.safeZoneStatus === "inside" ? `✅ Inside ${p.settings.safeZoneName || "zone"}`
                : p.safeZoneStatus === "outside" ? `⚠ Outside ${p.settings.safeZoneName || "zone"}`
                : p.settings.safeZone ? "Monitoring location…" : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.safeZone}
              onValueChange={() => p.onToggle("safeZone")}
              trackColor={{ false: C.dim, true: "rgba(42,157,92,0.5)" }}
              thumbColor={p.settings.safeZone ? C.green : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Sets your current location as a safe zone. Guardians notified when you enter or exit.</Text>
          {p.settings.safeZone && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={sc.cardSub}>Name:</Text>
                <TextInput
                  style={[sc.miniInput, { flex: 1, textAlign: "left" as const, paddingHorizontal: 10 }]}
                  value={zoneNameInput} onChangeText={setZoneNameInput}
                  placeholder="Home / Work / School" placeholderTextColor="rgba(255,255,255,0.25)"
                  maxLength={20}
                />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={sc.cardSub}>Radius:</Text>
                <TextInput style={sc.miniInput} value={zoneRadInput} onChangeText={setZoneRadInput} keyboardType="number-pad" maxLength={4} />
                <Text style={sc.cardSub}>m</Text>
              </View>
              <TouchableOpacity style={[sc.actionBtn, { backgroundColor: "rgba(42,157,92,0.15)", borderColor: "rgba(42,157,92,0.4)" }]} onPress={handleSafeZoneApply}>
                <Feather name="map-pin" size={13} color={C.green} />
                <Text style={[sc.actionText, { color: C.green }]}>Set Current Location as Zone Center</Text>
              </TouchableOpacity>
              <View style={[sc.statRow, { backgroundColor: p.safeZoneStatus === "inside" ? "rgba(42,157,92,0.1)" : p.safeZoneStatus === "outside" ? "rgba(230,57,70,0.1)" : "rgba(255,255,255,0.05)" }]}>
                <Text style={sc.statLabel}>Status</Text>
                <Text style={[sc.statValue, { color: p.safeZoneStatus === "inside" ? C.green : p.safeZoneStatus === "outside" ? C.red : "rgba(255,255,255,0.5)" }]}>
                  {p.safeZoneStatus === "inside" ? "INSIDE ZONE" : p.safeZoneStatus === "outside" ? "OUTSIDE ZONE" : "LOCATING…"}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* 7. Live Rainfall Risk */}
        <View style={[sc.card, p.settings.floodAlert && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.floodAlert ? "rgba(59,130,246,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🌊</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>7. Live Rainfall Risk</Text>
              <Text style={sc.cardSub}>
                {p.settings.floodAlert
                  ? p.floodAlerts.length > 0
                    ? `${p.floodAlerts.filter(f => f.risk !== "low").length} at-risk area(s) in Odisha`
                     : "Live data unavailable — no estimate shown"
                  : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.floodAlert}
              onValueChange={() => p.onToggle("floodAlert")}
              trackColor={{ false: C.dim, true: "rgba(59,130,246,0.5)" }}
              thumbColor={p.settings.floodAlert ? C.blue : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Uses live Open-Meteo rainfall forecasts for Odisha districts. This is a rainfall-derived signal, not a river-gauge or government flood warning.</Text>
          {p.settings.floodAlert && (
            <View style={{ marginTop: 8, gap: 6 }}>
              {p.floodAlerts.length > 0 ? p.floodAlerts.map((f, i) => (
                <View key={i} style={[sc.floodRow, { borderLeftColor: riskColor(f.risk) }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={sc.floodName}>{f.district} — {f.river}</Text>
                    <Text style={sc.floodSub}>Rain: {f.rainfall24h}mm/24h</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[sc.floodLevel, { color: riskColor(f.risk) }]}>{f.level}%</Text>
                    <Text style={[sc.floodRisk, { color: riskColor(f.risk) }]}>{f.risk.toUpperCase()}</Text>
                  </View>
                </View>
              )) : (
                <View style={[sc.infoRow]}>
                  <Feather name="alert-circle" size={12} color={C.amber} />
                  <Text style={[sc.infoText, { color: C.amber }]}>Live district rainfall data is unavailable — no flood estimate shown</Text>
                </View>
              )}
              <TouchableOpacity style={[sc.actionBtn, { alignSelf: "flex-start" as const }]} onPress={p.onRefreshFlood}>
                <Feather name="refresh-cw" size={12} color={C.blue} />
                <Text style={[sc.actionText, { color: C.blue }]}>Refresh Data</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 8. Weather Disruption Signal */}
        <View style={[sc.card, p.settings.powerCutPredict && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.powerCutPredict ? "rgba(244,162,97,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>⚡</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>8. Weather Disruption Signal</Text>
              <Text style={sc.cardSub}>
                 {p.settings.powerCutPredict
                   ? p.powerRisk === null
                     ? "Live weather unavailable"
                     : `Weather impact: ${p.powerRisk}%`
                   : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.powerCutPredict}
              onValueChange={() => p.onToggle("powerCutPredict")}
              trackColor={{ false: C.dim, true: "rgba(244,162,97,0.5)" }}
              thumbColor={p.settings.powerCutPredict ? C.amber : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>A live weather signal based on wind, precipitation, and severe-weather codes. It is not a utility outage report or a prediction of when power will fail.</Text>
          {p.settings.powerCutPredict && (
            <View style={{ marginTop: 8 }}>
              <View style={sc.powerBar}>
                <View style={[sc.powerFill, {
                   width: `${p.powerRisk ?? 0}%` as any,
                   backgroundColor: (p.powerRisk ?? 0) >= 70 ? C.red : (p.powerRisk ?? 0) >= 40 ? C.amber : C.green,
                }]} />
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                <Text style={sc.cardSub}>Low risk</Text>
                 <Text style={[sc.cardSub, { color: (p.powerRisk ?? 0) >= 70 ? C.red : (p.powerRisk ?? 0) >= 40 ? C.amber : C.green }]}>
                   {p.powerRisk === null ? "No live signal" : `${p.powerRisk}% weather impact`}
                </Text>
                <Text style={sc.cardSub}>High risk</Text>
              </View>
               {p.powerRisk !== null && p.powerRisk >= 65 && (
                <View style={[sc.infoRow, { marginTop: 6, backgroundColor: "rgba(244,162,97,0.1)", padding: 8, borderRadius: 8 }]}>
                  <Feather name="alert-triangle" size={12} color={C.amber} />
                   <Text style={[sc.infoText, { color: C.amber }]}>Severe weather may disrupt services. This does not confirm an outage; check your utility provider.</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* 9. Tourist Panic Button */}
        <View style={[sc.card, p.settings.touristPanic && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: "rgba(230,57,70,0.15)" }]}>
              <Text style={{ fontSize: 22 }}>🚗</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>9. Tourist Panic Button</Text>
              <Text style={sc.cardSub}>Snap cab/auto plate + GPS → instant alert</Text>
            </View>
            <Switch
              value={p.settings.touristPanic}
              onValueChange={() => p.onToggle("touristPanic")}
              trackColor={{ false: C.dim, true: "rgba(230,57,70,0.5)" }}
              thumbColor={p.settings.touristPanic ? C.red : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>One tap: opens camera to snap vehicle plate + driver, auto-saves GPS, sends to all contacts with "I'm in this vehicle".</Text>
          {p.settings.touristPanic && (
            <TouchableOpacity
              style={[sc.actionBtn, { backgroundColor: "rgba(230,57,70,0.2)", borderColor: "rgba(230,57,70,0.5)", alignSelf: "flex-start" as const }]}
              onPress={p.onOpenTouristPanic}
            >
              <Feather name="camera" size={13} color={C.red} />
              <Text style={[sc.actionText, { color: C.red }]}>Open Tourist Panic Screen</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 10. Border Alert */}
        <View style={[sc.card, p.settings.borderAlert && sc.cardActive]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.borderAlert ? "rgba(20,184,166,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🗺️</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>10. Border Alert</Text>
              <Text style={sc.cardSub}>
                {p.borderStatus === "in_odisha"  ? "✅ Inside Odisha"
                : p.borderStatus === "outside"   ? "⚠ Outside Odisha — Roaming Mode"
                : p.settings.borderAlert         ? "Monitoring…" : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.borderAlert}
              onValueChange={() => p.onToggle("borderAlert")}
              trackColor={{ false: C.dim, true: "rgba(20,184,166,0.5)" }}
              thumbColor={p.settings.borderAlert ? C.teal : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Detects when you leave Odisha state. Auto-enables Roaming Mode: location ping every 5 min to all contacts.</Text>
          {p.settings.borderAlert && (
            <View style={{ marginTop: 6, gap: 6 }}>
              <View style={[sc.statRow, {
                backgroundColor: p.borderStatus === "in_odisha" ? "rgba(20,184,166,0.1)" : p.borderStatus === "outside" ? "rgba(230,57,70,0.1)" : "rgba(255,255,255,0.05)"
              }]}>
                <Text style={sc.statLabel}>Location</Text>
                <Text style={[sc.statValue, {
                  color: p.borderStatus === "in_odisha" ? C.teal : p.borderStatus === "outside" ? C.red : "rgba(255,255,255,0.45)"
                }]}>
                  {p.borderStatus === "in_odisha" ? "ODISHA" : p.borderStatus === "outside" ? "OUTSIDE ODISHA" : "DETECTING…"}
                </Text>
              </View>
              {p.roamingActive && (
                <View style={[sc.infoRow, { backgroundColor: "rgba(230,57,70,0.1)", padding: 8, borderRadius: 8 }]}>
                  <Feather name="wifi" size={12} color={C.red} />
                  <Text style={[sc.infoText, { color: C.red }]}>Roaming Mode active — pinging contacts every 5 min</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ════════════ PHASE 3 — AI + ADVANCED ════════════ */}
        <SectionHeader color={C.purple} label="PHASE 3 — AI + ADVANCED" badge="BETA" badgeColor={C.purple} />

        {/* Beta toggle */}
        <View style={sc.card}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.betaFeatures ? "rgba(139,92,246,0.2)" : C.dim }]}>
              <Feather name="cpu" size={20} color={p.settings.betaFeatures ? C.purple : "rgba(255,255,255,0.4)"} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>Enable AI Beta Features</Text>
              <Text style={sc.cardSub}>AI-powered safety — advanced on-device analysis</Text>
            </View>
            <Switch
              value={p.settings.betaFeatures}
              onValueChange={() => p.onToggle("betaFeatures")}
              trackColor={{ false: C.dim, true: "rgba(139,92,246,0.5)" }}
              thumbColor={p.settings.betaFeatures ? C.purple : C.offWhite}
            />
          </View>
        </View>

        {/* 11. Alarm Sound Monitor */}
        <View style={[sc.card, p.settings.gasDetect && sc.cardActive, !p.settings.betaFeatures && { opacity: 0.45 }]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.gasDetect ? "rgba(230,57,70,0.15)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>☠️</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>11. Alarm Sound Monitor</Text>
              <Text style={sc.cardSub}>
                {p.gasAlertActive    ? "🚨 ALARM SOUND DETECTED!"
                 : p.gasDetecting     ? "🎤 Listening for an alarm sound…"
                : p.settings.gasDetect ? "Ready — tap to start listening" : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.gasDetect}
              onValueChange={() => p.onToggle("gasDetect")}
              disabled={!p.settings.betaFeatures}
              trackColor={{ false: C.dim, true: "rgba(230,57,70,0.5)" }}
              thumbColor={p.settings.gasDetect ? C.red : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Measures microphone loudness while listening for a possible alarm sound. It cannot detect gas concentration or identify smoke/CO by itself.</Text>
          {p.settings.gasDetect && p.settings.betaFeatures && (
            <View style={{ marginTop: 6, gap: 8 }}>
              {p.gasAlertActive ? (
                <View style={{ gap: 8 }}>
                  <View style={[sc.alertBanner]}>
                    <Text style={sc.alertBannerText}>🚨 Loud alarm-like sound detected. Send SOS?</Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity style={[sc.actionBtn, { flex: 1, justifyContent: "center" as const, backgroundColor: "rgba(230,57,70,0.25)", borderColor: C.red }]} onPress={() => p.onRespondGasAlert(true)}>
                      <Text style={[sc.actionText, { color: C.red }]}>Yes — Send SOS</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[sc.actionBtn, { flex: 1, justifyContent: "center" as const }]} onPress={() => p.onRespondGasAlert(false)}>
                      <Text style={sc.actionText}>False Alarm</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {!p.gasDetecting ? (
                    <TouchableOpacity style={[sc.actionBtn, { backgroundColor: "rgba(230,57,70,0.15)", borderColor: "rgba(230,57,70,0.4)" }]} onPress={p.onStartGasDetect}>
                      <Feather name="mic" size={13} color={C.red} />
                      <Text style={[sc.actionText, { color: C.red }]}>Start Listening</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity style={[sc.actionBtn, { backgroundColor: "rgba(42,157,92,0.15)", borderColor: "rgba(42,157,92,0.4)" }]} onPress={p.onStopGasDetect}>
                      <Feather name="mic-off" size={13} color={C.green} />
                      <Text style={[sc.actionText, { color: C.green }]}>Stop Listening</Text>
                    </TouchableOpacity>
                  )}
                  {p.gasDetecting && (
                    <View style={[sc.infoRow, { flex: 1 }]}>
                      <ActivityIndicator size="small" color={C.red} />
                      <Text style={[sc.infoText, { color: C.red }]}>Analyzing audio…</Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          )}
        </View>

        {/* 12. AI Threat Scanner */}
        <View style={[sc.card, p.settings.aiScanner && sc.cardActive, !p.settings.betaFeatures && { opacity: 0.45 }]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.aiScanner ? "rgba(59,130,246,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🔍</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>12. AI Threat Scanner</Text>
              <Text style={sc.cardSub}>{p.settings.aiScanner ? "Paste any suspicious message to scan" : "Off"}</Text>
            </View>
            <Switch
              value={p.settings.aiScanner}
              onValueChange={() => p.onToggle("aiScanner")}
              disabled={!p.settings.betaFeatures}
              trackColor={{ false: C.dim, true: "rgba(59,130,246,0.5)" }}
              thumbColor={p.settings.aiScanner ? C.blue : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Sends pasted message text to the configured server-side analysis service. If that service is unavailable, the app shows an error instead of guessing.</Text>
          {p.settings.aiScanner && p.settings.betaFeatures && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <TextInput
                style={sc.scanInput}
                value={smsInput}
                onChangeText={t => { setSmsInput(t); setScanResult(null); }}
                placeholder="Paste suspicious SMS or message here…"
                placeholderTextColor="rgba(255,255,255,0.25)"
                multiline
                numberOfLines={3}
              />
              <TouchableOpacity
                style={[sc.actionBtn, { backgroundColor: "rgba(59,130,246,0.15)", borderColor: "rgba(59,130,246,0.4)", alignSelf: "flex-start" as const }]}
                onPress={handleScan}
                disabled={p.aiScanBusy || !smsInput.trim()}
              >
                {p.aiScanBusy
                  ? <ActivityIndicator size="small" color={C.blue} />
                  : <Feather name="search" size={13} color={C.blue} />}
                <Text style={[sc.actionText, { color: C.blue }]}>{p.aiScanBusy ? "Scanning…" : "Scan for Threats"}</Text>
              </TouchableOpacity>
              {scanResult && (
                <View style={[sc.scanResult, { borderLeftColor: scanResult.threat ? (scanResult.level === "high" ? C.red : C.amber) : C.green }]}>
                  <Text style={[sc.scanResultTitle, { color: scanResult.threat ? (scanResult.level === "high" ? C.red : C.amber) : C.green }]}>
                    {scanResult.available === false
                      ? "⚠ Threat scan unavailable"
                      : scanResult.threat
                        ? `⚠ ${scanResult.level.toUpperCase()} THREAT DETECTED`
                        : "✅ No Threat Detected"}
                  </Text>
                  <Text style={sc.scanResultReason}>{scanResult.reason}</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* 13. Mood Check-in */}
        <View style={[sc.card, p.settings.moodCheckin && sc.cardActive, !p.settings.betaFeatures && { opacity: 0.45 }]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.moodCheckin ? "rgba(244,162,97,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>😌</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>13. Mood Check-in</Text>
              <Text style={sc.cardSub}>
                {p.settings.moodCheckin
                  ? p.moodStreak >= 2 && !p.lastMoodSafe
                    ? `⚠ Unsafe ${p.moodStreak} days — contacts alerted`
                    : `Daily 9PM check-in active${p.moodStreak > 0 ? ` — ${p.moodStreak} day streak` : ""}`
                  : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.moodCheckin}
              onValueChange={() => p.onToggle("moodCheckin")}
              disabled={!p.settings.betaFeatures}
              trackColor={{ false: C.dim, true: "rgba(244,162,97,0.5)" }}
              thumbColor={p.settings.moodCheckin ? C.amber : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Daily 9PM push notification. If you tap "Not Safe" 2 days in a row → auto-alerts emergency contacts.</Text>
          {p.settings.moodCheckin && p.settings.betaFeatures && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <Text style={sc.cardSub}>How are you feeling right now?</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity style={[sc.actionBtn, { flex: 1, justifyContent: "center" as const, backgroundColor: "rgba(42,157,92,0.15)", borderColor: "rgba(42,157,92,0.4)" }]} onPress={p.onMoodSafe}>
                  <Text style={[sc.actionText, { color: C.green }]}>😊 I'm Safe</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[sc.actionBtn, { flex: 1, justifyContent: "center" as const, backgroundColor: "rgba(230,57,70,0.1)", borderColor: "rgba(230,57,70,0.35)" }]} onPress={p.onMoodUnsafe}>
                  <Text style={[sc.actionText, { color: C.red }]}>😟 Not Safe</Text>
                </TouchableOpacity>
              </View>
              {p.moodStreak > 0 && (
                <View style={[sc.infoRow, { backgroundColor: p.lastMoodSafe === false ? "rgba(230,57,70,0.1)" : "rgba(42,157,92,0.1)", padding: 8, borderRadius: 8 }]}>
                  <Feather name="calendar" size={12} color={p.lastMoodSafe === false ? C.red : C.green} />
                  <Text style={[sc.infoText, { color: p.lastMoodSafe === false ? C.red : C.green }]}>
                    {p.lastMoodSafe === false ? `${p.moodStreak} consecutive unsafe day(s)` : `Feeling safe — ${p.moodStreak} day(s)`}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* 14. Voice Stress Detect */}
        <View style={[sc.card, p.settings.voiceStress && sc.cardActive, !p.settings.betaFeatures && { opacity: 0.45 }]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.voiceStress ? "rgba(139,92,246,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>🎙️</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>14. Voice Stress Detect</Text>
              <Text style={sc.cardSub}>{p.settings.voiceStress ? "Unavailable in this build" : "Off"}</Text>
            </View>
            <Switch
              value={p.settings.voiceStress}
              onValueChange={() => p.onToggle("voiceStress")}
              disabled
              trackColor={{ false: C.dim, true: "rgba(139,92,246,0.5)" }}
              thumbColor={p.settings.voiceStress ? C.purple : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Unavailable: this build has no validated speech or stress model. Loudness alone is not enough to infer distress or trigger an SOS.</Text>
          {p.settings.voiceStress && p.settings.betaFeatures && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <View style={[sc.infoRow]}>
                <Feather name="info" size={12} color="rgba(255,255,255,0.4)" />
                <Text style={sc.infoText}>No voice-based SOS will be triggered by this build.</Text>
              </View>
            </View>
          )}
        </View>

        {/* 15. Community Mesh SOS */}
        <View style={[sc.card, p.settings.meshSOS && sc.cardActive, !p.settings.betaFeatures && { opacity: 0.45 }]}>
          <View style={sc.cardTop}>
            <View style={[sc.iconCircle, { backgroundColor: p.settings.meshSOS ? "rgba(20,184,166,0.2)" : C.dim }]}>
              <Text style={{ fontSize: 22 }}>📡</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={sc.cardTitle}>15. Community Mesh SOS</Text>
              <Text style={sc.cardSub}>
                {p.meshStatus === "scanning"   ? "Bluetooth mesh unavailable"
                : p.meshStatus === "connected"  ? "Bluetooth mesh unavailable"
                : p.settings.meshSOS           ? "Unavailable in this build" : "Off"}
              </Text>
            </View>
            <Switch
              value={p.settings.meshSOS}
              onValueChange={() => p.onToggle("meshSOS")}
              disabled
              trackColor={{ false: C.dim, true: "rgba(20,184,166,0.5)" }}
              thumbColor={p.settings.meshSOS ? C.teal : C.offWhite}
            />
          </View>
          <Text style={sc.cardDesc}>Unavailable: no BLE relay implementation is included in this build. The app never claims a peer connection or offline relay.</Text>
          {p.settings.meshSOS && p.settings.betaFeatures && (
            <View style={{ marginTop: 8, gap: 8 }}>
              {p.meshStatus === "idle" && (
                <TouchableOpacity style={[sc.actionBtn, { backgroundColor: "rgba(20,184,166,0.15)", borderColor: "rgba(20,184,166,0.4)" }]} onPress={p.onStartMesh}>
                  <Feather name="bluetooth" size={13} color={C.teal} />
                  <Text style={[sc.actionText, { color: C.teal }]}>Check BLE Availability</Text>
                </TouchableOpacity>
              )}
              {p.meshStatus === "scanning" && (
                <View style={[sc.infoRow, { backgroundColor: "rgba(20,184,166,0.1)", padding: 8, borderRadius: 8 }]}>
                  <ActivityIndicator size="small" color={C.teal} />
                 <Text style={[sc.infoText, { color: C.teal }]}>BLE relay is not implemented; no scan is running.</Text>
                </View>
              )}
              {p.meshStatus === "connected" && (
                <View style={[sc.infoRow, { backgroundColor: "rgba(20,184,166,0.1)", padding: 8, borderRadius: 8 }]}>
                  <Feather name="wifi" size={12} color={C.teal} />
                 <Text style={[sc.infoText, { color: C.teal }]}>No mesh connection exists in this build.</Text>
                </View>
              )}
              <View style={[sc.infoRow]}>
                <Feather name="info" size={12} color="rgba(255,255,255,0.4)" />
                 <Text style={sc.infoText}>A future native build would need a tested BLE protocol and peer relay service before this can be enabled.</Text>
              </View>
            </View>
          )}
        </View>

        <Text style={sc.footer}>
          USN Shield v4.0 — All data stays on your device except during SOS.{"\n"}
          Features marked Beta require the Enable AI Beta toggle to be on.
        </Text>
      </ScrollView>
    </View>
  );
}

// ── Helper sub-component ───────────────────────────────────────────────────────
function SectionHeader({ color, label, badge, badgeColor }: { color: string; label: string; badge: string; badgeColor: string }) {
  return (
    <View style={sc.sectionHeader}>
      <View style={[sc.sectionDot, { backgroundColor: color }]} />
      <Text style={sc.sectionTitle}>{label}</Text>
      <View style={[sc.sectionBadge, { backgroundColor: `${badgeColor}22` }]}>
        <Text style={[sc.sectionBadgeText, { color: badgeColor }]}>{badge}</Text>
      </View>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────
const sc = StyleSheet.create({
  screen:  { flex: 1, backgroundColor: "#0A2540" },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    backgroundColor: "#0F2F52",
    borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.18)",
  },
  iconBtn:   { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  title:     { color: "#FFFFFF", fontSize: 18, fontFamily: "Inter_700Bold" },
  subtitle:  { color: "rgba(255,255,255,0.45)", fontSize: 11, fontFamily: "Inter_400Regular" },
  badge:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, borderWidth: 1 },
  badgeText: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 1 },

  content: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },

  aiBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(59,130,246,0.1)", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "rgba(59,130,246,0.25)" },
  aiDot:    { width: 8, height: 8, borderRadius: 4, backgroundColor: "#3B82F6" },
  aiText:   { flex: 1, color: "rgba(255,255,255,0.75)", fontSize: 12, fontFamily: "Inter_500Medium" },

  sectionHeader:    { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, marginBottom: 2 },
  sectionDot:       { width: 8, height: 8, borderRadius: 4 },
  sectionTitle:     { flex: 1, color: "rgba(255,255,255,0.45)", fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 1.2, textTransform: "uppercase" as const },
  sectionBadge:     { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  sectionBadgeText: { fontSize: 9, fontFamily: "Inter_700Bold", letterSpacing: 0.8 },

  card:        { backgroundColor: "#1A3A5C", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", gap: 8 },
  cardActive:  { borderColor: "rgba(42,157,92,0.4)", backgroundColor: "rgba(42,157,92,0.04)" },
  cardTop:     { flexDirection: "row", alignItems: "center" },
  iconCircle:  { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  cardTitle:   { color: "#FFFFFF", fontSize: 14, fontFamily: "Inter_700Bold" },
  cardSub:     { color: "rgba(255,255,255,0.5)", fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  cardDesc:    { color: "rgba(255,255,255,0.6)", fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },

  cardActions: { flexDirection: "row", gap: 8, flexWrap: "wrap" as const, marginTop: 2 },
  actionBtn: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingVertical: 7, paddingHorizontal: 12, borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.07)", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)",
  },
  actionText: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.7)" },

  infoRow:  { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  infoText: { color: "rgba(255,255,255,0.4)", fontSize: 11, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 16 },

  miniInput: {
    backgroundColor: "#243E63", color: "#FFFFFF",
    fontSize: 14, fontFamily: "Inter_700Bold",
    paddingVertical: 6, paddingHorizontal: 10,
    borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)",
    width: 64, textAlign: "center" as const,
  },

  checkInBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(42,157,92,0.15)", borderRadius: 10,
    paddingVertical: 10, paddingHorizontal: 14,
    borderWidth: 1, borderColor: "rgba(42,157,92,0.35)",
  },

  statRow:   { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  statLabel: { color: "rgba(255,255,255,0.5)", fontSize: 11, fontFamily: "Inter_400Regular" },
  statValue: { fontSize: 12, fontFamily: "Inter_700Bold" },

  floodRow:       { backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 8, padding: 10, flexDirection: "row", alignItems: "center", borderLeftWidth: 3 },
  floodName:      { color: "#FFFFFF", fontSize: 12, fontFamily: "Inter_600SemiBold" },
  floodSub:       { color: "rgba(255,255,255,0.45)", fontSize: 10, fontFamily: "Inter_400Regular" },
  floodLevel:     { fontSize: 16, fontFamily: "Inter_700Bold" },
  floodRisk:      { fontSize: 9, fontFamily: "Inter_700Bold", letterSpacing: 0.8 },

  powerBar:  { height: 10, backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 5, overflow: "hidden" as const },
  powerFill: { height: "100%", borderRadius: 5 },

  alertBanner:     { backgroundColor: "rgba(230,57,70,0.2)", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "rgba(230,57,70,0.4)" },
  alertBannerText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_700Bold", textAlign: "center" as const },

  scanInput: {
    backgroundColor: "#243E63", color: "#FFFFFF",
    fontSize: 13, fontFamily: "Inter_400Regular",
    padding: 12, borderRadius: 10,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.2)",
    minHeight: 80, textAlignVertical: "top" as const,
  },
  scanResult:      { backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 8, padding: 12, borderLeftWidth: 4, gap: 4 },
  scanResultTitle: { fontSize: 12, fontFamily: "Inter_700Bold" },
  scanResultReason:{ color: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: "Inter_400Regular", lineHeight: 17 },

  footer: { color: "rgba(255,255,255,0.25)", fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center" as const, lineHeight: 17, paddingVertical: 12 },
});
