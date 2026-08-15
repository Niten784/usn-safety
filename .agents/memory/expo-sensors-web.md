---
name: expo-sensors web crash
description: expo-sensors (Barometer, Accelerometer) crash on web at module initialization with "Cannot read properties of undefined (reading 'GRANTED')". Must use dynamic imports for all expo-sensors usages.
---

# expo-sensors crashes on web at module init time

## The rule
Never statically import from `expo-sensors` in `artifacts/usn-safety/app/index.tsx` (or any other web-compiled Expo file). Always use dynamic imports.

**Wrong:**
```typescript
import { Barometer, Accelerometer } from "expo-sensors";
```

**Correct:**
```typescript
// Inside a function gated by Platform.OS !== "web":
const { Barometer } = await import("expo-sensors");
```

## Why
`expo-sensors` reads `PermissionStatus.GRANTED` from a native module at module initialization time. On web, the native module returns `undefined`, causing a crash before any React component renders. The error shows as "Cannot read properties of undefined (reading 'GRANTED')" at the import line in the React Native error overlay.

This also affects `expo-av`, `expo-camera`, and `expo-image-picker` to varying degrees — use dynamic imports for all of them.

## How to apply
- Any new expo sensor module: dynamic import inside a `if (Platform.OS !== "web")` guard
- `expo-av` Audio: `const { Audio } = await import("expo-av")` inside native-only function
- `expo-image-picker`: `const ImagePicker = await import("expo-image-picker")` inside native-only function
- `expo-camera`: avoided entirely (use ImagePicker instead)
