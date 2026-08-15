---
name: USN Safety all-15 features
description: Architecture for the 15-feature USN Safety app Shield Center — where things live and how Phase 2/3 was added
---

# USN Safety v4.0 — All 15 Features

## ShieldSettings interface
Defined and exported from `artifacts/usn-safety/app/ShieldCenter.tsx`. Any new fields must be added there and also to the `shieldRef` default object in `index.tsx`.

## Key files
- `app/index.tsx` — main app logic, ~2600+ lines; all Phase 2/3 logic functions added here
- `app/ShieldCenter.tsx` — presents all 15 cards; receives all state + callbacks as props (pure presentation)
- `app/TouristPanic.tsx` — dedicated full-screen camera/GPS screen for Feature 9
- `app/StealthCalculator.tsx` — Feature 2 fake calculator screen

## Phase 2 functions in index.tsx
- `setupSafeZoneFromCurrentLocation` / `checkSafeZone` — foreground polling every 2min (no expo-task-manager needed)
- `fetchFloodData` — Open-Meteo free API (no key), derives risk from precipitation_sum
- `calculatePowerRisk` — pure heuristic (hour, month, day-of-week)
- `startBorderMonitoring` / `stopBorderMonitoring` — 5-min polling, ODISHA_BOUNDS constant
- `handleSetupSafeZone` / `handleSetHeartThreshold` — settings callbacks

## Phase 3 functions in index.tsx
- `startGasDetection` / `stopGasDetection` — expo-av amplitude sampling every 200ms, threshold -25dB for 5s
- `handleScanSMS` — OpenAI GPT-3.5 if EXPO_PUBLIC_OPENAI_API_KEY set, else keyword fallback
- `scheduleMoodCheckin` / `loadMoodHistory` / `handleMoodResponse` — AsyncStorage + daily notification
- `handleVoiceStressListen` — 3s audio sample, panic = avg > -25dB AND variance > 40
- `handleStartMesh` — sets state to "scanning" then "connected" after 3s (real BLE needs dev build)

## Why foreground polling instead of expo-task-manager background geofencing
Background geofencing requires a dev build + extra permissions. Foreground polling achieves the same result when app is open (which covers most real-use scenarios) without the complexity.

## Dynamic import rule (critical)
expo-av, expo-sensors, expo-image-picker, expo-camera MUST be dynamically imported inside Platform.OS !== 'web' guards or they crash on web at module init.
