/**
 * USN Safety v4.0 — Stealth Calculator Screen
 * Secret code: 3 + 2 + 1 = → Silent SOS (vibrate only, no sound/UI)
 */

import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useRef, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface Props {
  onBack:        () => void;
  onStealthSOS:  () => void;
  insets:        { bottom: number };
}

const SECRET_SEQUENCE = ["3", "+", "2", "+", "1", "="];

export default function StealthCalculator({ onBack, onStealthSOS, insets }: Props) {
  const [display, setDisplay]         = useState("0");
  const [operator, setOperator]       = useState<string | null>(null);
  const [prevVal, setPrevVal]         = useState<number | null>(null);
  const [waitingForOperand, setWaiting] = useState(false);
  const [sosSent, setSOSSent]         = useState(false);
  const sequenceRef                   = useRef<string[]>([]);

  const resetCalc = () => {
    setDisplay("0");
    setOperator(null);
    setPrevVal(null);
    setWaiting(false);
  };

  const checkSecret = useCallback(
    async (seq: string[]) => {
      if (seq.length < SECRET_SEQUENCE.length) return;
      const last = seq.slice(-SECRET_SEQUENCE.length);
      if (last.join("") === SECRET_SEQUENCE.join("")) {
        sequenceRef.current = [];
        if (Platform.OS !== "web") {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          await new Promise(r => setTimeout(r, 200));
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          await new Promise(r => setTimeout(r, 200));
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
        setSOSSent(true);
        onStealthSOS();
        setTimeout(() => setSOSSent(false), 3000);
      }
    },
    [onStealthSOS]
  );

  const handleDigit = (d: string) => {
    const newSeq = [...sequenceRef.current, d];
    sequenceRef.current = newSeq.slice(-10);
    checkSecret(newSeq);

    if (waitingForOperand) {
      setDisplay(d);
      setWaiting(false);
    } else {
      setDisplay(prev => (prev === "0" ? d : prev.length < 12 ? prev + d : prev));
    }
  };

  const handleOperator = (op: string) => {
    const newSeq = [...sequenceRef.current, op];
    sequenceRef.current = newSeq.slice(-10);
    checkSecret(newSeq);

    const current = parseFloat(display);
    if (prevVal !== null && operator && !waitingForOperand) {
      const result = calculate(prevVal, current, operator);
      setDisplay(String(result));
      setPrevVal(result);
    } else {
      setPrevVal(current);
    }
    setOperator(op);
    setWaiting(true);
  };

  const handleEquals = () => {
    const newSeq = [...sequenceRef.current, "="];
    sequenceRef.current = newSeq.slice(-10);
    checkSecret(newSeq);

    if (prevVal !== null && operator) {
      const current = parseFloat(display);
      const result = calculate(prevVal, current, operator);
      const resultStr = Number.isFinite(result)
        ? parseFloat(result.toFixed(8)).toString()
        : "Error";
      setDisplay(resultStr);
      setPrevVal(null);
      setOperator(null);
      setWaiting(false);
    }
  };

  const handleDecimal = () => {
    if (!display.includes(".")) {
      setDisplay(prev => prev + ".");
    }
  };

  const handleToggleSign = () => {
    setDisplay(prev => (parseFloat(prev) * -1).toString());
  };

  const handlePercent = () => {
    setDisplay(prev => (parseFloat(prev) / 100).toString());
  };

  const handleClear = () => {
    sequenceRef.current = [];
    resetCalc();
  };

  const handleDelete = () => {
    setDisplay(prev => (prev.length > 1 ? prev.slice(0, -1) : "0"));
  };

  const calculate = (a: number, b: number, op: string): number => {
    switch (op) {
      case "+": return a + b;
      case "−": return a - b;
      case "×": return a * b;
      case "÷": return b !== 0 ? a / b : 0;
      default:  return b;
    }
  };

  const fmtDisplay = (val: string) => {
    if (val === "Error") return "Error";
    if (val.includes(".")) return val;
    const n = parseFloat(val);
    if (isNaN(n)) return val;
    if (Math.abs(n) >= 1e12) return n.toExponential(4);
    return n.toLocaleString("en-US");
  };

  const fontSize = display.replace(/[^0-9.e+-]/g, "").length > 9 ? 36 : display.length > 7 ? 48 : 64;

  return (
    <View style={[calc.root, { paddingBottom: insets.bottom }]}>
      {/* Hidden back button — triple tap top-left corner */}
      <TouchableOpacity
        style={calc.hiddenBack}
        onPress={onBack}
        hitSlop={{ top: 20, left: 20, bottom: 20, right: 20 }}
        activeOpacity={1}
      >
        <View />
      </TouchableOpacity>

      {/* ── Display ── */}
      <View style={calc.display}>
        <Text style={calc.opIndicator}>
          {operator ? `${prevVal} ${operator}` : ""}
        </Text>
        <Text style={[calc.displayText, { fontSize }]} numberOfLines={1} adjustsFontSizeToFit>
          {sosSent ? "6" : fmtDisplay(display)}
        </Text>
      </View>

      {/* ── Keys ── */}
      <View style={calc.pad}>
        {/* Row 1 */}
        <View style={calc.row}>
          <CalcKey label="AC"  color="func"  onPress={handleClear} />
          <CalcKey label="+/−" color="func"  onPress={handleToggleSign} />
          <CalcKey label="%"   color="func"  onPress={handlePercent} />
          <CalcKey label="÷"   color="op"    onPress={() => handleOperator("÷")} active={operator === "÷"} />
        </View>
        {/* Row 2 */}
        <View style={calc.row}>
          <CalcKey label="7"   onPress={() => handleDigit("7")} />
          <CalcKey label="8"   onPress={() => handleDigit("8")} />
          <CalcKey label="9"   onPress={() => handleDigit("9")} />
          <CalcKey label="×"   color="op" onPress={() => handleOperator("×")} active={operator === "×"} />
        </View>
        {/* Row 3 */}
        <View style={calc.row}>
          <CalcKey label="4"   onPress={() => handleDigit("4")} />
          <CalcKey label="5"   onPress={() => handleDigit("5")} />
          <CalcKey label="6"   onPress={() => handleDigit("6")} />
          <CalcKey label="−"   color="op" onPress={() => handleOperator("−")} active={operator === "−"} />
        </View>
        {/* Row 4 */}
        <View style={calc.row}>
          <CalcKey label="1"   onPress={() => handleDigit("1")} />
          <CalcKey label="2"   onPress={() => handleDigit("2")} />
          <CalcKey label="3"   onPress={() => handleDigit("3")} />
          <CalcKey label="+"   color="op" onPress={() => handleOperator("+")} active={operator === "+"} />
        </View>
        {/* Row 5 */}
        <View style={calc.row}>
          <CalcKey label="0"   wide onPress={() => handleDigit("0")} />
          <CalcKey label="."   onPress={handleDecimal} />
          <CalcKey label="="   color="op" onPress={handleEquals} />
        </View>
      </View>
    </View>
  );
}

function CalcKey({
  label,
  color = "num",
  wide,
  active,
  onPress,
}: {
  label:   string;
  color?:  "num" | "func" | "op";
  wide?:   boolean;
  active?: boolean;
  onPress: () => void;
}) {
  const bg =
    color === "op"   ? (active ? "#FFF" : "#FF9F0A") :
    color === "func" ? "#505050" :
                       "#1C1C1E";
  const fg =
    color === "op" && active ? "#FF9F0A" :
    color === "op"           ? "#FFF"    :
                               "#FFF";

  return (
    <TouchableOpacity
      style={[calc.key, wide && calc.keyWide, { backgroundColor: bg }]}
      onPress={onPress}
      activeOpacity={0.65}
    >
      <Text style={[calc.keyText, wide && calc.keyTextWide, { color: fg }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const KEY_SIZE = 80;
const KEY_GAP  = 12;

const calc = StyleSheet.create({
  root: {
    flex: 1, backgroundColor: "#000",
    justifyContent: "flex-end",
  },
  hiddenBack: {
    position: "absolute", top: 0, left: 0,
    width: 50, height: 50, zIndex: 99,
  },
  display: {
    paddingHorizontal: 24, paddingBottom: 8, alignItems: "flex-end",
    minHeight: 120, justifyContent: "flex-end",
  },
  opIndicator: {
    color: "rgba(255,255,255,0.35)", fontSize: 22, fontWeight: "300",
    marginBottom: 4, fontFamily: Platform.OS === "ios" ? "System" : "sans-serif-light",
  },
  displayText: {
    color: "#FFF",
    fontFamily: Platform.OS === "ios" ? "System" : "sans-serif-thin",
    fontWeight: "200",
  },

  pad: { paddingHorizontal: KEY_GAP, paddingBottom: KEY_GAP, gap: KEY_GAP },
  row: { flexDirection: "row", gap: KEY_GAP },

  key: {
    width: KEY_SIZE, height: KEY_SIZE, borderRadius: KEY_SIZE / 2,
    alignItems: "center", justifyContent: "center",
  },
  keyWide: { flex: 1, borderRadius: KEY_SIZE / 2, paddingLeft: 28, alignItems: "flex-start" },

  keyText:     { color: "#FFF", fontSize: 28, fontWeight: "400" },
  keyTextWide: { fontSize: 28, fontWeight: "400" },
});
