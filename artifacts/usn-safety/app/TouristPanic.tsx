/**
 * USN Safety v4.0 — Tourist Panic Button Screen
 * Feature 9: Snap cab/auto plate + driver photo + GPS → SMS all contacts
 */

import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  StyleSheet,
  Text,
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
  white:     "#FFFFFF",
  offWhite:  "#E8EDF2",
  dim:       "rgba(255,255,255,0.12)",
  dimBorder: "rgba(255,255,255,0.18)",
};

interface TripRecord {
  id:        string;
  ts:        number;
  lat:       number | null;
  lng:       number | null;
  photoUri:  string | null;
  sent:      boolean;
  contacts:  string[];
}

interface Props {
  onBack:      () => void;
  contacts:    string[];
  userName:    string;
  insets:      { bottom: number };
  webBot:      number;
}

export default function TouristPanic({ onBack, contacts, userName, insets, webBot }: Props) {
  const [phase, setPhase]       = useState<"idle" | "capturing" | "locating" | "sending" | "done" | "error">("idle");
  const [trips, setTrips]       = useState<TripRecord[]>([]);
  const [coords, setCoords]     = useState<{ lat: number; lng: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const currentTrip = useRef<Partial<TripRecord>>({});

  useEffect(() => {
    if (Platform.OS !== "web") {
      import("expo-location").then(({ getCurrentPositionAsync, requestForegroundPermissionsAsync }) => {
        requestForegroundPermissionsAsync().then(({ status }) => {
          if (status === "granted") {
            getCurrentPositionAsync({ accuracy: 4 }).then(pos => {
              setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            }).catch(() => {});
          }
        });
      });
    }
  }, []);

  const handlePanic = useCallback(async () => {
    if (Platform.OS === "web") {
      setErrorMsg("Camera not available in web preview. Use Expo Go on your phone.");
      return;
    }
    if (contacts.length === 0) {
      setErrorMsg("No emergency contacts saved. Please add contacts in Profile first.");
      return;
    }

    setPhase("capturing");
    setErrorMsg("");
    setStatusMsg("Opening camera — snap vehicle number plate or driver...");
    currentTrip.current = { id: Date.now().toString(), ts: Date.now(), sent: false, contacts };

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

      const ImagePicker = await import("expo-image-picker");
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        setPhase("error");
        setErrorMsg("Camera permission denied. Please allow camera access in Settings.");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.8, allowsEditing: false, mediaTypes: "images",
      });

      if (result.canceled) {
        setPhase("idle");
        setStatusMsg("");
        return;
      }

      const photoUri = result.assets[0].uri;
      currentTrip.current.photoUri = photoUri;

      setPhase("locating");
      setStatusMsg("Getting your GPS location...");

      let finalLat: number | null = null;
      let finalLng: number | null = null;

      try {
        const Location = await import("expo-location");
        const loc = await Location.getCurrentPositionAsync({ accuracy: 4 });
        finalLat = loc.coords.latitude;
        finalLng = loc.coords.longitude;
        setCoords({ lat: finalLat, lng: finalLng });
      } catch {
        if (coords) { finalLat = coords.lat; finalLng = coords.lng; }
      }

      currentTrip.current.lat = finalLat;
      currentTrip.current.lng = finalLng;

      setPhase("sending");
      setStatusMsg(`Sending to ${contacts.length} contact${contacts.length > 1 ? "s" : ""}...`);

      const mapLink = finalLat && finalLng
        ? `https://maps.google.com/?q=${finalLat},${finalLng}`
        : "Location unavailable";

      const message = `🚨 TOURIST ALERT from ${userName || "USN User"}: I'm in a vehicle right now. A photo was captured on my device but is not attached to this SMS.\n📍 My location: ${mapLink}\n⏰ ${new Date().toLocaleTimeString()}\nThis is an automated safety message from USN Safety App.`;

      const SMS = await import("expo-sms");
      const isAvail = await SMS.isAvailableAsync();
      if (!isAvail) throw new Error("SMS is not available on this device.");
      const { result: smsResult } = await SMS.sendSMSAsync(contacts, message);
      if (smsResult !== "sent" && smsResult !== "unknown") {
        throw new Error("The SMS composer was closed before the alert was sent.");
      }

      const record: TripRecord = {
        id:       currentTrip.current.id!,
        ts:       currentTrip.current.ts!,
        lat:      finalLat,
        lng:      finalLng,
        photoUri: photoUri,
        sent:     true,
        contacts,
      };

      setTrips(prev => [record, ...prev].slice(0, 10));
      setPhase("done");
      setStatusMsg(`✅ Alert sent to ${contacts.length} contact${contacts.length > 1 ? "s" : ""}!`);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      setTimeout(() => { setPhase("idle"); setStatusMsg(""); }, 4000);
    } catch (e: unknown) {
      setPhase("error");
      setErrorMsg(`Error: ${e instanceof Error ? e.message : "Unknown error"}`);
      setPhase("idle");
    }
  }, [contacts, coords, userName]);

  const renderTrip = ({ item }: { item: TripRecord }) => (
    <View style={tp.tripCard}>
      <View style={tp.tripIcon}>
        <Text style={{ fontSize: 20 }}>🚗</Text>
      </View>
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={tp.tripTime}>{new Date(item.ts).toLocaleString("en-IN")}</Text>
        <Text style={tp.tripLoc}>
          {item.lat && item.lng
            ? `📍 ${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`
            : "📍 Location unavailable"}
        </Text>
        <Text style={tp.tripStatus}>
          {item.sent ? `✅ Sent to ${item.contacts.length} contacts` : "⚠ Not sent"}
        </Text>
      </View>
    </View>
  );

  const isActive = phase !== "idle" && phase !== "error";

  return (
    <View style={tp.screen}>
      {/* Header */}
      <View style={tp.header}>
        <TouchableOpacity style={tp.iconBtn} onPress={onBack}>
          <Feather name="arrow-left" size={22} color={C.white} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={tp.title}>Tourist Panic Button</Text>
          <Text style={tp.subtitle}>Snap vehicle → GPS → Instant alert</Text>
        </View>
        <View style={[tp.badge, { backgroundColor: "rgba(230,57,70,0.2)", borderColor: "rgba(230,57,70,0.4)" }]}>
          <Text style={[tp.badgeText, { color: C.red }]}>🚨</Text>
        </View>
      </View>

      <FlatList
        data={trips}
        keyExtractor={i => i.id}
        renderItem={renderTrip}
        contentContainerStyle={[tp.content, { paddingBottom: insets.bottom + webBot + 24 }]}
        ListHeaderComponent={() => (
          <>
            {/* GPS display */}
            <View style={tp.gpsCard}>
              <Feather name="map-pin" size={16} color={C.green} />
              <Text style={tp.gpsText}>
                {coords
                  ? `📍 ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
                  : "📍 Acquiring GPS..."}
              </Text>
            </View>

            {/* PANIC BUTTON */}
            <TouchableOpacity
              style={[tp.panicBtn, isActive && tp.panicBtnActive]}
              onPress={handlePanic}
              activeOpacity={0.85}
              disabled={isActive}
            >
              {isActive ? (
                <ActivityIndicator color={C.white} size="large" />
              ) : (
                <Text style={tp.panicIcon}>📸</Text>
              )}
              <Text style={tp.panicLabel}>
                {isActive ? "CAPTURING..." : "SNAP & SEND"}
              </Text>
              <Text style={tp.panicSub}>
                {isActive ? statusMsg : "Opens camera → captures photo locally → sends GPS to all contacts"}
              </Text>
            </TouchableOpacity>

            {/* Error */}
            {!!errorMsg && (
              <View style={tp.errorBox}>
                <Feather name="alert-circle" size={14} color={C.red} />
                <Text style={tp.errorText}>{errorMsg}</Text>
              </View>
            )}

            {/* How it works */}
            <View style={tp.howCard}>
              <Text style={tp.howTitle}>How it works</Text>
              {[
                "1. Press SNAP & SEND",
                "2. Camera opens — snap the vehicle number plate or driver",
                "3. App auto-gets your GPS location",
                "4. Sends the GPS link; the captured photo remains on this device",
                "5. Contacts know exactly where you are and what vehicle you're in",
              ].map((step, i) => (
                <Text key={i} style={tp.howStep}>{step}</Text>
              ))}
            </View>

            {trips.length > 0 && (
              <Text style={tp.historyTitle}>Recent Trips</Text>
            )}
          </>
        )}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const tp = StyleSheet.create({
  screen:   { flex: 1, backgroundColor: "#0A2540" },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    backgroundColor: "#0F2F52",
    borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.18)",
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.18)",
  },
  title:     { color: "#FFFFFF", fontSize: 18, fontFamily: "Inter_700Bold" },
  subtitle:  { color: "rgba(255,255,255,0.45)", fontSize: 11, fontFamily: "Inter_400Regular" },
  badge:     { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  badgeText: { fontSize: 14, fontFamily: "Inter_700Bold" },

  content: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },

  gpsCard: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(42,157,92,0.1)", borderRadius: 10,
    padding: 12, borderWidth: 1, borderColor: "rgba(42,157,92,0.25)",
  },
  gpsText: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontFamily: "Inter_500Medium", flex: 1 },

  panicBtn: {
    backgroundColor: "#E63946", borderRadius: 20, padding: 28,
    alignItems: "center", gap: 8,
    shadowColor: "#E63946", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 20,
    elevation: 12,
  },
  panicBtnActive: { backgroundColor: "#C0392B" },
  panicIcon:  { fontSize: 52 },
  panicLabel: { color: "#FFFFFF", fontSize: 22, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  panicSub:   { color: "rgba(255,255,255,0.75)", fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" as const, lineHeight: 18 },

  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(230,57,70,0.15)", borderRadius: 10,
    padding: 12, borderWidth: 1, borderColor: "rgba(230,57,70,0.3)",
  },
  errorText: { color: "#E63946", fontSize: 12, fontFamily: "Inter_400Regular", flex: 1 },

  howCard: {
    backgroundColor: "#1A3A5C", borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", gap: 6,
  },
  howTitle: { color: "#FFFFFF", fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 4 },
  howStep:  { color: "rgba(255,255,255,0.65)", fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 20 },

  historyTitle: { color: "rgba(255,255,255,0.45)", fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 1.2, textTransform: "uppercase" as const, marginTop: 8 },

  tripCard: {
    backgroundColor: "#1A3A5C", borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.15)",
  },
  tripIcon:   { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(244,162,97,0.15)", alignItems: "center", justifyContent: "center" },
  tripTime:   { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  tripLoc:    { color: "rgba(255,255,255,0.5)", fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  tripStatus: { color: "#2A9D5C", fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2 },
});
