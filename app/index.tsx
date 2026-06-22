import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, Session } from "@supabase/supabase-js";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import "react-native-url-polyfill/auto";

// ======= Constants & Data =======
const currencyOptions = [
  { code: "USD", name: "US Dollar", emoji: "🇺🇸", symbol: "$" },
  { code: "PHP", name: "Philippine Peso", emoji: "🇵🇭", symbol: "₱" },
  { code: "EUR", name: "Euro", emoji: "🇪🇺", symbol: "€" },
  { code: "GBP", name: "British Pound", emoji: "🇬🇧", symbol: "£" },
  { code: "JPY", name: "Japanese Yen", emoji: "🇯🇵", symbol: "¥" },
  { code: "CAD", name: "Canadian Dollar", emoji: "🇨🇦", symbol: "CA$" },
  { code: "AUD", name: "Australian Dollar", emoji: "🇦🇺", symbol: "A$" },
  { code: "CHF", name: "Swiss Franc", emoji: "🇨🇭", symbol: "Fr" },
  { code: "SGD", name: "Singapore Dollar", emoji: "🇸🇬", symbol: "S$" },
  { code: "CNY", name: "Chinese Yuan", emoji: "🇨🇳", symbol: "¥" },
];

// Live exchange rates (base USD). Keyless endpoint from exchangerate-api.com.
const RATES_API_URL = "https://open.er-api.com/v6/latest/USD";
const RATES_CACHE_KEY = "rates_cache_v1";
const SUPPORTED_CODES = currencyOptions.map((c) => c.code);

type RatesData = { rates: Record<string, number>; updatedAt: number };

const SUPABASE_URL = "https://sqfinywgyznekwusrkpd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_j_W79xTY8X2LYWIp8q_JGw_sStvTG3b";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const formatAmount = (value: number) =>
  value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  if (hour >= 18 && hour < 23) return "Good evening";
  return "Good night";
};

type HistoryEntry = {
  id: string;
  from: string;
  to: string;
  amount: number;
  result: number;
  fromEmoji?: string;
  toEmoji?: string;
  timestamp: number;
};

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

async function fetchRates(): Promise<RatesData> {
  const res = await fetch(RATES_API_URL);
  if (!res.ok) throw new Error(`Rates request failed (${res.status})`);
  const json = await res.json();
  if (json?.result !== "success" || !json?.rates) throw new Error("Invalid rates response");
  const rates: Record<string, number> = {};
  for (const code of SUPPORTED_CODES) {
    const value = json.rates[code];
    if (typeof value !== "number") throw new Error(`Missing rate for ${code}`);
    rates[code] = value;
  }
  const updatedAt =
    typeof json.time_last_update_unix === "number" ? json.time_last_update_unix * 1000 : Date.now();
  return { rates, updatedAt };
}

function useRates() {
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRates();
      setRates(data.rates);
      setUpdatedAt(data.updatedAt);
      try { await AsyncStorage.setItem(RATES_CACHE_KEY, JSON.stringify(data)); } catch {}
    } catch {
      let cached: RatesData | null = null;
      try {
        const raw = await AsyncStorage.getItem(RATES_CACHE_KEY);
        if (raw) cached = JSON.parse(raw);
      } catch {}
      if (cached) {
        setRates(cached.rates);
        setUpdatedAt(cached.updatedAt);
        setError("Couldn't refresh \u2014 showing saved rates");
      } else {
        setError("Couldn't load exchange rates");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return { rates, updatedAt, loading, error, refresh };
}

// ======= Auth Screen =======
function AuthScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const validate = () => {
    if (!email.trim()) { setError("Email cannot be empty"); return false; }
    if (password.length < 6) { setError("Password must be at least 6 characters"); return false; }
    if (mode === "signup" && password !== confirmPassword) { setError("Passwords do not match"); return false; }
    setError(""); return true;
  };

  const handleSignIn = async () => {
    if (!validate()) return;
    setLoading(true); setError(""); setSuccessMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setLoading(false);
  };

  const handleSignUp = async () => {
    if (!validate()) return;
    setLoading(true); setError(""); setSuccessMessage("");
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) setError(error.message);
    else setSuccessMessage("Account created! You can now sign in.");
    setLoading(false);
  };

  return (
    <ScrollView contentContainerStyle={authStyles.container} keyboardShouldPersistTaps="handled">
      <View style={authStyles.logoWrapper}>
        <Text style={authStyles.logoEmoji}>💱</Text>
      </View>
      <Text style={authStyles.title}>Welcome to CurrEx</Text>
      <View style={authStyles.titleUnderline} />
      <Text style={authStyles.subtitle}>
        {mode === "signin" ? "Sign in to continue" : "Create your account"}
      </Text>

      {/* Mode toggle */}
      <View style={authStyles.modeToggle}>
        <Pressable
          style={[authStyles.modeBtn, mode === "signin" && authStyles.modeBtnActive]}
          onPress={() => { setMode("signin"); setError(""); setSuccessMessage(""); }}
        >
          <Text style={[authStyles.modeBtnText, mode === "signin" && authStyles.modeBtnTextActive]}>Sign In</Text>
        </Pressable>
        <Pressable
          style={[authStyles.modeBtn, mode === "signup" && authStyles.modeBtnActive]}
          onPress={() => { setMode("signup"); setError(""); setSuccessMessage(""); }}
        >
          <Text style={[authStyles.modeBtnText, mode === "signup" && authStyles.modeBtnTextActive]}>Sign Up</Text>
        </Pressable>
      </View>

      <TextInput
        style={authStyles.input}
        placeholder="Email address"
        placeholderTextColor="#AAAAAA"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <View style={authStyles.passwordWrapper}>
        <TextInput
          style={authStyles.passwordInput}
          placeholder="Password"
          placeholderTextColor="#AAAAAA"
          secureTextEntry={!showPassword}
          value={password}
          onChangeText={setPassword}
        />
        <Pressable onPress={() => setShowPassword(!showPassword)} style={authStyles.eyeButton}>
          <Ionicons name={showPassword ? "eye" : "eye-off"} size={20} color="#AAAAAA" />
        </Pressable>
      </View>

      {mode === "signup" && (
        <TextInput
          style={authStyles.input}
          placeholder="Confirm password"
          placeholderTextColor="#AAAAAA"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />
      )}

      {error ? <Text style={authStyles.errorText}>{error}</Text> : null}
      {successMessage ? <Text style={authStyles.successText}>{successMessage}</Text> : null}

      <Pressable
        style={[authStyles.primaryBtn, loading && authStyles.btnDisabled]}
        onPress={mode === "signin" ? handleSignIn : handleSignUp}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color="#fff" />
          : <Text style={authStyles.primaryBtnText}>{mode === "signin" ? "Sign In" : "Create Account"}</Text>
        }
      </Pressable>

      <Text style={authStyles.switchText}>
        {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
        <Text
          style={authStyles.switchLink}
          onPress={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setSuccessMessage(""); }}
        >
          {mode === "signin" ? "Sign Up" : "Sign In"}
        </Text>
      </Text>
    </ScrollView>
  );
}

// ======= Animated Number =======
function AnimatedNumberDisplay({ value, opacity }: { value: number; opacity: Animated.Value }) {
  const animValue = useRef(new Animated.Value(0)).current;
  const [displayValue, setDisplayValue] = useState("0.00");

  useEffect(() => {
    animValue.setValue(0);
    const listener = animValue.addListener(({ value: v }) => setDisplayValue(formatAmount(v)));
    Animated.timing(animValue, { toValue: value, duration: 600, useNativeDriver: false }).start();
    return () => animValue.removeListener(listener);
  }, [value, animValue]);

  return <Animated.Text style={[styles.resultValue, { opacity }]}>{displayValue}</Animated.Text>;
}

// ======= Tab Bar =======
type TabKey = "home" | "rates" | "history" | "profile";
function BottomTabBar({ activeTab, onPress }: { activeTab: TabKey; onPress: (tab: TabKey) => void }) {
  const tabs = [
    { key: "home" as TabKey, label: "Home", icon: "home-outline", activeIcon: "home" },
    { key: "rates" as TabKey, label: "Rates", icon: "stats-chart-outline", activeIcon: "stats-chart" },
    { key: "history" as TabKey, label: "History", icon: "time-outline", activeIcon: "time" },
    { key: "profile" as TabKey, label: "Profile", icon: "person-outline", activeIcon: "person" },
  ];
  return (
    <View style={styles.tabBar}>
      {tabs.map((tab) => {
        const active = activeTab === tab.key;
        return (
          <Pressable key={tab.key} style={styles.tabItem} onPress={() => onPress(tab.key)}>
            <Ionicons
              name={(active ? tab.activeIcon : tab.icon) as any}
              size={22}
              color={active ? "#1A1A1A" : "#AAAAAA"}
            />
            <Text style={[styles.tabLabel, { color: active ? "#1A1A1A" : "#AAAAAA" }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ======= Rates Screen =======
function RatesScreen({
  activeTab, onTabPress, rates, updatedAt, loading,
}: {
  activeTab: TabKey;
  onTabPress: (tab: TabKey) => void;
  rates: Record<string, number> | null;
  updatedAt: number | null;
  loading: boolean;
}) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.brand}>Exchange Rates</Text>
      </View>
      <Text style={styles.ratesSubtitle}>
        {updatedAt ? `All rates relative to 1 USD · Updated ${timeAgo(updatedAt)}` : "All rates relative to 1 USD"}
      </Text>
      {!rates && loading ? (
        <View style={styles.loadingView}>
          <ActivityIndicator size="large" color="#1A1A1A" />
        </View>
      ) : (
        <FlatList
          data={currencyOptions}
          keyExtractor={(i) => i.code}
          style={{ flex: 1 }}
          renderItem={({ item }) => (
            <View style={styles.rateItem}>
              <View style={styles.rateLeft}>
                <Text style={styles.rateEmoji}>{item.emoji}</Text>
                <View>
                  <Text style={styles.rateCode}>{item.code}</Text>
                  <Text style={styles.rateName}>{item.name}</Text>
                </View>
              </View>
              <Text style={styles.rateValue}>{rates ? formatAmount(rates[item.code]) : "—"}</Text>
            </View>
          )}
        />
      )}
      <BottomTabBar activeTab={activeTab} onPress={onTabPress} />
    </View>
  );
}

// ======= History Screen =======
function HistoryScreen({
  activeTab, onTabPress, history, onDelete, onClear,
}: {
  activeTab: TabKey;
  onTabPress: (tab: TabKey) => void;
  history: HistoryEntry[];
  onDelete: (id: string) => void;
  onClear: () => void;
}) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.brand}>History</Text>
        {history.length > 0 && (
          <Pressable onPress={onClear} style={styles.clearBtn}>
            <Ionicons name="trash" size={18} color="#1A1A1A" />
          </Pressable>
        )}
      </View>
      {history.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🕐</Text>
          <Text style={styles.emptyText}>No conversions yet</Text>
          <Text style={styles.emptySubtext}>Your conversion history will appear here</Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(i) => i.id}
          style={{ flex: 1 }}
          renderItem={({ item, index }) => (
            <View style={[styles.historyItem, index % 2 === 0 && styles.historyItemAlt]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.historyText}>
                  {item.fromEmoji} {item.from} → {item.toEmoji} {item.to}
                </Text>
                <Text style={styles.historyAmount}>
                  {formatAmount(item.amount)} → {formatAmount(item.result)}
                </Text>
                <Text style={styles.historyTime}>{timeAgo(item.timestamp)}</Text>
              </View>
              <Pressable onPress={() => onDelete(item.id)} style={styles.deleteBtn}>
                <Ionicons name="close" size={18} color="#AAAAAA" />
              </Pressable>
            </View>
          )}
        />
      )}
      <BottomTabBar activeTab={activeTab} onPress={onTabPress} />
    </View>
  );
}

// ======= Profile Screen =======
function ProfileScreen({
  session, activeTab, onTabPress, onLogout,
}: {
  session: Session | null;
  activeTab: TabKey;
  onTabPress: (tab: TabKey) => void;
  onLogout: () => void;
}) {
  const email = session?.user?.email ?? "";
  const initial = email[0]?.toUpperCase() ?? "U";
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.brand}>Profile</Text>
      </View>
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>{initial}</Text>
        </View>
        <Text style={styles.profileEmail}>{email}</Text>
        <Text style={styles.profileLabel}>CurrEx Member</Text>
      </View>

      <View style={styles.profileSection}>
        <Text style={styles.profileSectionTitle}>App Info</Text>
        <View style={styles.profileRow}>
          <Ionicons name="information-circle-outline" size={20} color="#888888" />
          <Text style={styles.profileRowText}>Version 1.0.0</Text>
        </View>
        <View style={styles.profileRow}>
          <Ionicons name="cash-outline" size={20} color="#888888" />
          <Text style={styles.profileRowText}>10 currencies supported</Text>
        </View>
        <View style={styles.profileRow}>
          <Ionicons name="shield-checkmark-outline" size={20} color="#888888" />
          <Text style={styles.profileRowText}>Powered by Supabase Auth</Text>
        </View>
      </View>

      <Pressable style={styles.logoutBigBtn} onPress={onLogout}>
        <Ionicons name="log-out-outline" size={20} color="#fff" />
        <Text style={styles.logoutBigText}>Sign Out</Text>
      </Pressable>

      <BottomTabBar activeTab={activeTab} onPress={onTabPress} />
    </View>
  );
}

// ======= Currency Converter =======
function CurrencyConverter({ session }: { session: Session | null }) {
  const [amount, setAmount] = useState("1");
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("PHP");
  const [converted, setConverted] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [activePicker, setActivePicker] = useState<"from" | "to" | null>(null);
  const [searchText, setSearchText] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("home");

  const {
    rates,
    updatedAt: ratesUpdatedAt,
    loading: ratesLoading,
    error: ratesError,
    refresh: refreshRates,
  } = useRates();

  const resultOpacity = useRef(new Animated.Value(1)).current;
  const swapRotation = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const [cursorVisible, setCursorVisible] = useState(true);

  useEffect(() => {
    const id = setInterval(() => setCursorVisible((v) => !v), 500);
    return () => clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return currencyOptions;
    return currencyOptions.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [searchText]);

  const HISTORY_KEY = "conversion_history_v1";

  const loadHistory = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(HISTORY_KEY);
      if (raw) setHistory(JSON.parse(raw).slice(0, 10));
    } catch {}
  }, []);

  const saveHistory = useCallback(async (list: typeof history) => {
    try { await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 10))); } catch {}
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const animateResult = useCallback(() => {
    resultOpacity.setValue(0);
    Animated.timing(resultOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }, [resultOpacity]);

  const convertValue = useCallback(() => {
    if (!rates) return;
    const parsed = parseFloat(amount.replace(/,/g, ""));
    if (Number.isNaN(parsed) || parsed <= 0) { setConverted(0); animateResult(); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const result = (parsed / rates[fromCurrency]) * rates[toCurrency];
    setConverted(result);
    animateResult();
    const entry = {
      id: String(Date.now()), from: fromCurrency, to: toCurrency,
      amount: parsed, result,
      fromEmoji: currencyOptions.find((c) => c.code === fromCurrency)?.emoji,
      toEmoji: currencyOptions.find((c) => c.code === toCurrency)?.emoji,
      timestamp: Date.now(),
    };
    const next = [entry, ...history].slice(0, 10);
    setHistory(next);
    saveHistory(next);
  }, [amount, fromCurrency, toCurrency, history, animateResult, saveHistory, rates]);

  const clearHistory = async () => {
    setHistory([]);
    try { await AsyncStorage.removeItem(HISTORY_KEY); } catch {}
  };

  const deleteHistoryItem = async (id: string) => {
    const updated = history.filter((i) => i.id !== id);
    setHistory(updated);
    saveHistory(updated);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg); setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2000);
  };

  const copyResult = async () => {
    if (converted !== null) {
      const sym = currencyOptions.find((c) => c.code === toCurrency)?.symbol ?? "";
      await Clipboard.setStringAsync(`${sym} ${formatAmount(converted)}`);
      showToast("Copied!");
    }
  };

  const onSwap = () => {
    swapRotation.setValue(0);
    Animated.timing(swapRotation, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const handleTabPress = (tab: TabKey) => setActiveTab(tab);
  const handleLogout = async () => { await supabase.auth.signOut(); };

  const fromSymbol = currencyOptions.find((c) => c.code === fromCurrency)?.symbol ?? "";
  const toSymbol = currencyOptions.find((c) => c.code === toCurrency)?.symbol ?? "";
  const rateText = rates
    ? `1 ${fromCurrency} = ${formatAmount(rates[toCurrency] / rates[fromCurrency])} ${toCurrency}`
    : ratesError ?? "Fetching latest rate…";
  const rotation = swapRotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });

  if (activeTab === "rates") {
    return (
      <RatesScreen
        activeTab={activeTab}
        onTabPress={handleTabPress}
        rates={rates}
        updatedAt={ratesUpdatedAt}
        loading={ratesLoading}
      />
    );
  }
  if (activeTab === "history") {
    return (
      <HistoryScreen
        activeTab={activeTab}
        onTabPress={handleTabPress}
        history={history}
        onDelete={deleteHistoryItem}
        onClear={clearHistory}
      />
    );
  }
  if (activeTab === "profile") {
    return <ProfileScreen session={session} activeTab={activeTab} onTabPress={handleTabPress} onLogout={handleLogout} />;
  }

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{getGreeting()}, {session?.user?.email?.split("@")[0]}</Text>
          <Text style={styles.userEmail}>{session?.user?.email}</Text>
          <Text style={styles.brand}>CurrEx</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable onPress={handleLogout} style={styles.logoutButton}>
            <Ionicons name="log-out-outline" size={20} color="#1A1A1A" />
          </Pressable>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{session?.user?.email?.[0]?.toUpperCase() ?? "U"}</Text>
          </View>
        </View>
      </View>

      {/* Rates status */}
      <View style={styles.tickerBar}>
        <View style={[styles.liveDot, ratesError ? styles.liveDotError : null]} />
        <Text style={styles.tickerText} numberOfLines={1}>
          {ratesLoading
            ? "Updating rates…"
            : ratesError
              ? ratesError
              : ratesUpdatedAt
                ? `Rates updated ${timeAgo(ratesUpdatedAt)}`
                : "Rates unavailable"}
        </Text>
        <Pressable onPress={refreshRates} style={styles.refreshBtn} disabled={ratesLoading} hitSlop={8}>
          {ratesLoading
            ? <ActivityIndicator size="small" color="#1A1A1A" />
            : <Ionicons name="refresh" size={16} color="#1A1A1A" />}
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Send card */}
        <View style={styles.sendCard}>
          <Text style={styles.sectionLabel}>YOU SEND</Text>
          <View style={styles.amountRow}>
            <Text style={amount ? styles.amountText : styles.amountPlaceholder}>
              {amount ? `${fromSymbol} ${amount}` : "0.00"}
            </Text>
            <Text style={styles.cursor}>{cursorVisible ? "|" : " "}</Text>
            <TextInput
              style={styles.hiddenInput}
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
              autoFocus
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.selectorRow}>
            <Pressable style={styles.selectorButton} onPress={() => setActivePicker("from")}>
              <Text style={styles.selectorEmoji}>{currencyOptions.find((c) => c.code === fromCurrency)?.emoji}</Text>
              <View>
                <Text style={styles.selectorCode}>{fromCurrency}</Text>
                <Text style={styles.selectorName}>{currencyOptions.find((c) => c.code === fromCurrency)?.name}</Text>
              </View>
              <Ionicons name="chevron-down" size={16} color="#AAAAAA" style={{ marginLeft: "auto" }} />
            </Pressable>

            <Animated.View style={[styles.swapButton, { transform: [{ rotate: rotation }] }]}>
              <Pressable onPress={onSwap} style={styles.swapHit}>
                <Ionicons name="swap-horizontal" size={20} color="#fff" />
              </Pressable>
            </Animated.View>

            <Pressable style={styles.selectorButton} onPress={() => setActivePicker("to")}>
              <Text style={styles.selectorEmoji}>{currencyOptions.find((c) => c.code === toCurrency)?.emoji}</Text>
              <View>
                <Text style={styles.selectorCode}>{toCurrency}</Text>
                <Text style={styles.selectorName}>{currencyOptions.find((c) => c.code === toCurrency)?.name}</Text>
              </View>
              <Ionicons name="chevron-down" size={16} color="#AAAAAA" style={{ marginLeft: "auto" }} />
            </Pressable>
          </View>
        </View>

        {/* Convert button */}
        <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
          <Pressable
            style={[styles.convertBtn, !rates && styles.convertBtnDisabled]}
            onPress={convertValue}
            disabled={!rates}
            onPressIn={() => Animated.spring(buttonScale, { toValue: 0.96, useNativeDriver: true }).start()}
            onPressOut={() => Animated.spring(buttonScale, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
          >
            <Text style={styles.convertBtnText}>{rates ? "Convert Now" : "Loading rates…"}</Text>
          </Pressable>
        </Animated.View>

        {/* Result card */}
        <View style={styles.resultCard}>
          <Text style={styles.resultLabel}>YOU RECEIVE</Text>
          <View style={styles.resultRow}>
            <Animated.Text style={[styles.resultSymbol, { opacity: resultOpacity }]}>{toSymbol}</Animated.Text>
            <AnimatedNumberDisplay value={converted !== null ? converted : 0} opacity={resultOpacity} />
            <Pressable onPress={copyResult} style={styles.copyBtn}>
              <Ionicons name="copy-outline" size={20} color="#888888" />
            </Pressable>
          </View>
          <Text style={styles.rateText}>{rateText}</Text>
          <Text style={styles.bestRate}>✓ Best rate guaranteed</Text>
        </View>

        {/* History preview */}
        <View style={styles.historyCard}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Recent conversions</Text>
            {history.length > 0 && (
              <Pressable onPress={clearHistory}>
                <Ionicons name="trash-outline" size={16} color="#AAAAAA" />
              </Pressable>
            )}
          </View>
          {history.length === 0 ? (
            <Text style={styles.historyEmpty}>No conversions yet</Text>
          ) : (
            history.slice(0, 5).map((item, index) => (
              <View key={item.id} style={[styles.historyItem, index % 2 === 0 && styles.historyItemAlt]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyText}>{item.fromEmoji} {item.from} → {item.toEmoji} {item.to}</Text>
                  <Text style={styles.historyAmount}>{formatAmount(item.amount)} → {formatAmount(item.result)}</Text>
                  <Text style={styles.historyTime}>{timeAgo(item.timestamp)}</Text>
                </View>
                <Pressable onPress={() => deleteHistoryItem(item.id)} style={styles.deleteBtn}>
                  <Ionicons name="close" size={16} color="#AAAAAA" />
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <BottomTabBar activeTab={activeTab} onPress={handleTabPress} />

      {toastVisible && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      {/* Picker modal */}
      <Modal visible={activePicker !== null} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {activePicker === "from" ? "Select source" : "Select target"}
            </Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search currency..."
              placeholderTextColor="#AAAAAA"
              value={searchText}
              onChangeText={setSearchText}
            />
            <FlatList
              data={filtered}
              keyExtractor={(i) => i.code}
              style={{ maxHeight: 360 }}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.currencyItem}
                  onPress={() => {
                    if (activePicker === "from") setFromCurrency(item.code);
                    else setToCurrency(item.code);
                    setActivePicker(null); setSearchText("");
                  }}
                >
                  <Text style={styles.currencyEmoji}>{item.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.currencyCode}>{item.code}</Text>
                    <Text style={styles.currencyName}>{item.name}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#AAAAAA" />
                </Pressable>
              )}
            />
            <Pressable style={styles.modalCloseBtn} onPress={() => { setActivePicker(null); setSearchText(""); }}>
              <Text style={styles.modalCloseTxt}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ======= App Root =======
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then((data: any) => {
      if (mounted) { setSession(data.data.session); setLoadingSession(false); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_: any, s: any) => {
      setSession(s); setLoadingSession(false);
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  if (loadingSession) {
    return (
      <SafeAreaView style={styles.wrapper}>
        <StatusBar barStyle="dark-content" backgroundColor="#F5F0EB" />
        <View style={styles.loadingView}>
          <ActivityIndicator size="large" color="#1A1A1A" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.wrapper}>
      <StatusBar barStyle="dark-content" backgroundColor="#F5F0EB" />
      {session ? <CurrencyConverter session={session} /> : <AuthScreen />}
    </SafeAreaView>
  );
}

// ======= Auth Styles =======
const authStyles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: "#F5F0EB", paddingHorizontal: 24, paddingTop: 60, paddingBottom: 40 },
  logoWrapper: { width: 96, height: 96, borderRadius: 48, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 20, borderWidth: 1, borderColor: "#E5E5E5" },
  logoEmoji: { fontSize: 48 },
  title: { color: "#1A1A1A", fontSize: 32, fontWeight: "900", textAlign: "center" },
  titleUnderline: { width: 56, height: 4, borderRadius: 2, backgroundColor: "#1A1A1A", alignSelf: "center", marginTop: 8, marginBottom: 8 },
  subtitle: { color: "#888888", fontSize: 15, textAlign: "center", marginBottom: 24 },
  modeToggle: { flexDirection: "row", backgroundColor: "#EBEBEB", borderRadius: 16, padding: 4, marginBottom: 24 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  modeBtnActive: { backgroundColor: "#FFFFFF", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 3 },
  modeBtnText: { color: "#888888", fontSize: 14, fontWeight: "700" },
  modeBtnTextActive: { color: "#1A1A1A" },
  input: { backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#E5E5E5", color: "#1A1A1A", paddingVertical: 14, paddingHorizontal: 16, marginBottom: 14, fontSize: 15 },
  passwordWrapper: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#E5E5E5", marginBottom: 14 },
  passwordInput: { flex: 1, color: "#1A1A1A", paddingVertical: 14, paddingHorizontal: 16, fontSize: 15 },
  eyeButton: { paddingHorizontal: 14 },
  errorText: { color: "#E53E3E", fontSize: 13, marginBottom: 12, textAlign: "center" },
  successText: { color: "#166534", fontSize: 13, marginBottom: 12, textAlign: "center" },
  primaryBtn: { backgroundColor: "#1A1A1A", borderRadius: 30, paddingVertical: 18, alignItems: "center", marginBottom: 16, marginTop: 4 },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  switchText: { color: "#888888", fontSize: 14, textAlign: "center" },
  switchLink: { color: "#1A1A1A", fontWeight: "800" },
});

// ======= Main Styles =======
const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: "#F5F0EB" },
  screen: { flex: 1, paddingHorizontal: 20, paddingTop: 16, backgroundColor: "#F5F0EB" },
  loadingView: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F5F0EB" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  greeting: { color: "#888888", fontSize: 12 },
  userEmail: { color: "#AAAAAA", fontSize: 11, marginBottom: 2 },
  brand: { color: "#1A1A1A", fontSize: 26, fontWeight: "900" },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoutButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#EBEBEB", alignItems: "center", justifyContent: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  tickerBar: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#166534", marginRight: 8 },
  liveDotError: { backgroundColor: "#E53E3E" },
  tickerText: { color: "#888888", fontSize: 12, flex: 1 },
  refreshBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  sendCard: { backgroundColor: "#FFFFFF", borderRadius: 24, borderWidth: 1, borderColor: "#E5E5E5", padding: 22, marginBottom: 14, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.04, shadowRadius: 12, elevation: 3 },
  sectionLabel: { color: "#AAAAAA", fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10, fontWeight: "700" },
  amountRow: { flexDirection: "row", alignItems: "flex-end", marginBottom: 4 },
  amountText: { color: "#1A1A1A", fontSize: 52, fontWeight: "900", letterSpacing: -1 },
  amountPlaceholder: { color: "#CCCCCC", fontSize: 52, fontWeight: "900", letterSpacing: -1 },
  cursor: { color: "#1A1A1A", fontSize: 52, fontWeight: "300", marginLeft: 2 },
  hiddenInput: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.01, zIndex: 1 },
  divider: { height: 1, backgroundColor: "#F0F0F0", marginVertical: 16 },
  selectorRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  selectorButton: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: "#F9F9F9", borderRadius: 18, paddingVertical: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: "#E5E5E5", gap: 8 },
  selectorEmoji: { fontSize: 22 },
  selectorCode: { color: "#1A1A1A", fontSize: 15, fontWeight: "800" },
  selectorName: { color: "#AAAAAA", fontSize: 10, marginTop: 1 },
  swapButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center" },
  swapHit: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  convertBtn: { backgroundColor: "#1A1A1A", borderRadius: 30, paddingVertical: 18, alignItems: "center", marginBottom: 14 },
  convertBtnDisabled: { opacity: 0.5 },
  convertBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  resultCard: { backgroundColor: "#FFFFFF", borderRadius: 24, borderWidth: 1.5, borderColor: "#1A1A1A", padding: 22, marginBottom: 14 },
  resultLabel: { color: "#AAAAAA", fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10, fontWeight: "700" },
  resultRow: { flexDirection: "row", alignItems: "flex-end", marginBottom: 8, gap: 4 },
  resultSymbol: { color: "#1A1A1A", fontSize: 44, fontWeight: "900" },
  resultValue: { color: "#1A1A1A", fontSize: 44, fontWeight: "900" },
  copyBtn: { marginLeft: "auto", padding: 8 },
  rateText: { color: "#888888", fontSize: 12, marginBottom: 4 },
  bestRate: { color: "#166534", fontSize: 11, fontWeight: "700" },
  historyCard: { backgroundColor: "#FFFFFF", borderRadius: 24, borderWidth: 1, borderColor: "#E5E5E5", padding: 18, marginBottom: 16 },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  historyTitle: { color: "#1A1A1A", fontSize: 14, fontWeight: "800" },
  historyEmpty: { color: "#AAAAAA", fontSize: 13, paddingVertical: 8 },
  historyItem: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, marginBottom: 4 },
  historyItemAlt: { backgroundColor: "#F5F0EB" },
  historyText: { color: "#1A1A1A", fontSize: 13, fontWeight: "700" },
  historyAmount: { color: "#888888", fontSize: 12, marginTop: 2 },
  historyTime: { color: "#AAAAAA", fontSize: 11, marginTop: 2 },
  deleteBtn: { padding: 6 },
  clearBtn: { padding: 6 },
  ratesSubtitle: { color: "#888888", fontSize: 13, marginBottom: 14 },
  rateItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 10, borderWidth: 1, borderColor: "#E5E5E5" },
  rateLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  rateEmoji: { fontSize: 26 },
  rateCode: { color: "#1A1A1A", fontSize: 15, fontWeight: "800" },
  rateName: { color: "#888888", fontSize: 11, marginTop: 2 },
  rateValue: { color: "#1A1A1A", fontSize: 15, fontWeight: "700" },
  profileCard: { backgroundColor: "#FFFFFF", borderRadius: 24, borderWidth: 1, borderColor: "#E5E5E5", padding: 24, alignItems: "center", marginBottom: 16 },
  profileAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  profileAvatarText: { color: "#FFFFFF", fontSize: 28, fontWeight: "900" },
  profileEmail: { color: "#1A1A1A", fontSize: 15, fontWeight: "700", marginBottom: 4 },
  profileLabel: { color: "#AAAAAA", fontSize: 12 },
  profileSection: { backgroundColor: "#FFFFFF", borderRadius: 20, borderWidth: 1, borderColor: "#E5E5E5", padding: 18, marginBottom: 16 },
  profileSectionTitle: { color: "#1A1A1A", fontSize: 13, fontWeight: "800", marginBottom: 12, textTransform: "uppercase", letterSpacing: 1 },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F0F0F0" },
  profileRowText: { color: "#1A1A1A", fontSize: 14 },
  logoutBigBtn: { backgroundColor: "#1A1A1A", borderRadius: 30, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 16 },
  logoutBigText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { color: "#1A1A1A", fontSize: 18, fontWeight: "800", marginBottom: 8 },
  emptySubtext: { color: "#AAAAAA", fontSize: 13, textAlign: "center" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.08)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, borderWidth: 1, borderColor: "#E5E5E5" },
  modalTitle: { color: "#1A1A1A", fontSize: 18, fontWeight: "900", marginBottom: 14 },
  searchInput: { backgroundColor: "#F5F0EB", borderRadius: 16, color: "#1A1A1A", paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12, fontSize: 14 },
  currencyItem: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#F0F0F0", gap: 12 },
  currencyEmoji: { fontSize: 22 },
  currencyCode: { color: "#1A1A1A", fontSize: 14, fontWeight: "800" },
  currencyName: { color: "#888888", fontSize: 12, marginTop: 1 },
  modalCloseBtn: { marginTop: 16, backgroundColor: "#F5F0EB", borderRadius: 16, paddingVertical: 14, alignItems: "center" },
  modalCloseTxt: { color: "#1A1A1A", fontSize: 15, fontWeight: "800" },
  tabBar: { flexDirection: "row", backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E5E5E5", paddingVertical: 10, paddingHorizontal: 8 },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4 },
  tabLabel: { fontSize: 10, marginTop: 3, fontWeight: "600" },
  toast: { position: "absolute", bottom: 90, left: 20, right: 20, backgroundColor: "#1A1A1A", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, alignItems: "center" },
  toastText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});