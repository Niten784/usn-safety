# USN: 24×7 Safety

An Odisha-focused emergency-safety Expo app with SMS SOS, live weather signals, location sharing, local Shield automations, and a companion Express API.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080 in this workspace)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required for server-side threat analysis: `OPENAI_API_KEY`
- Optional media upload: `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME` and `EXPO_PUBLIC_CLOUDINARY_PRESET`
- Optional mobile API override: `EXPO_PUBLIC_API_URL`; the Replit preview uses `EXPO_PUBLIC_DOMAIN`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/usn-safety/app/index.tsx` — mobile app state, SOS flow, live data polling, and Shield callbacks
- `artifacts/usn-safety/app/ShieldCenter.tsx` — Shield UI and truthful feature availability states
- `artifacts/usn-safety/app/TouristPanic.tsx` — camera/GPS/SMS tourist panic flow
- `artifacts/api-server/src/routes/safety.ts` — server-side threat analysis endpoint
- `lib/api-spec/openapi.yaml` — API source of truth; regenerate clients after edits
- `lib/api-client-react` and `lib/api-zod` — generated client and validation packages

## Architecture decisions

- Emergency messages use SMS and cached/last-known GPS only when explicitly labeled; the app never sends `0,0` as a fake location.
- Weather-based cards are clearly described as live rainfall/weather signals, not river-gauge readings, utility outage reports, or government alerts.
- Threat scanning runs through the API server so an OpenAI key is not bundled into the Expo app; provider failures remain visible to the user.
- Hardware integrations that are not present in this Expo build (Health Connect, BLE mesh, validated voice-stress detection) are disabled rather than simulated.

## Product

The app lets a user configure emergency contacts, send an SOS with live or last-known location, use SMS offline, monitor fall/inactivity/safe-zone conditions, review live Odisha weather-derived risk signals, and use the tourist camera/GPS alert flow. Optional media is captured locally and only gets an SMS URL when upload succeeds.

## User preferences

The user wants the project kept honest: no demo readings, fabricated fallbacks, keyword matching presented as AI, or claims of attachment/delivery that did not happen.

## Gotchas

- The Expo app requires a native device for camera, microphone, GPS, notifications, and SMS; web preview only covers UI and live HTTP data.
- Open-Meteo values are forecasts/signals, not official flood or outage data.
- OpenAI quota/auth failures intentionally make threat scanning unavailable; do not add an offline heuristic fallback.
- After changing `lib/api-spec/openapi.yaml`, run `pnpm --filter @workspace/api-spec run codegen` before building the API.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
