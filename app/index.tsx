import { Ionicons } from "@expo/vector-icons";
import { createClient, Session } from "@supabase/supabase-js";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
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

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// ======= Design Tokens =======
const COLORS = {
  primary: "#C8185A",
  primaryLight: "#E8457A",
  primaryDark: "#8B0F3E",
  gradient1: "#C8185A",
  gradient2: "#8B0F3E",
  accent: "#FF6B9D",
  bg: "#F8F5FA",
  card: "#FFFFFF",
  text: "#1A0A12",
  textMid: "#6B5060",
  textLight: "#B09AAA",
  border: "#F0E8ED",
  success: "#12B76A",
  error: "#E53E3E",
  tabBg: "#FFFFFF",
};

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

const FALLBACK_RATES: Record<string, number> = {
  USD: 1, PHP: 56.5, EUR: 0.92, GBP: 0.79, JPY: 149.5,
  CAD: 1.36, AUD: 1.53, CHF: 0.9, SGD: 1.34, CNY: 7.24,
};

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

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ======= Gradient Card Component =======
function GradientCard({ children, style }: { children: React.ReactNode; style?: any }) {
  return (
    <View style={[gradientCardStyles.outer, style]}>
      <View style={gradientCardStyles.inner}>
        {/* Simulated gradient using layered views */}
        <View style={gradientCardStyles.bg1} />
        <View style={gradientCardStyles.bg2} />
        <View style={gradientCardStyles.bg3} />
        {/* Decorative circles */}
        <View style={gradientCardStyles.circle1} />
        <View style={gradientCardStyles.circle2} />
        <View style={gradientCardStyles.circle3} />
        <View style={gradientCardStyles.content}>{children}</View>
      </View>
    </View>
  );
}

const gradientCardStyles = StyleSheet.create({
  outer: {
    borderRadius: 28,
    overflow: "hidden",
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  inner: { borderRadius: 28, overflow: "hidden", position: "relative" },
  bg1: { ...StyleSheet.absoluteFillObject, backgroundColor: "#C8185A" },
  bg2: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#8B0F3E",
    opacity: 0.6,
    transform: [{ skewY: "20deg" }, { translateY: 40 }],
  },
  bg3: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#FF6B9D",
    opacity: 0.15,
    transform: [{ skewY: "-15deg" }, { translateY: -20 }],
  },
  circle1: {
    position: "absolute", width: 180, height: 180, borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.07)", top: -60, right: -40,
  },
  circle2: {
    position: "absolute", width: 100, height: 100, borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.05)", bottom: -30, left: 20,
  },
  circle3: {
    position: "absolute", width: 60, height: 60, borderRadius: 30,
    backgroundColor: "rgba(255,255,255,0.08)", top: 20, left: -10,
  },
  content: { position: "relative", zIndex: 10 },
});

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
    else setSuccessMessage("Account created! Check your email to confirm, then sign in.");
    setLoading(false);
  };

  return (
    <ScrollView contentContainerStyle={authStyles.container} keyboardShouldPersistTaps="handled">
      {/* Hero top */}
      <GradientCard style={{ marginBottom: 32 }}>
        <View style={authStyles.heroCard}>
          <Text style={authStyles.heroEmoji}>💱</Text>
          <Text style={authStyles.heroTitle}>CurrEx</Text>
          <Text style={authStyles.heroSub}>Real-time currency exchange</Text>
        </View>
      </GradientCard>

      <Text style={authStyles.title}>
        {mode === "signin" ? "Welcome back 👋" : "Create account"}
      </Text>
      <Text style={authStyles.subtitle}>
        {mode === "signin" ? "Sign in to your account" : "Join CurrEx today"}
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

      <View style={authStyles.inputWrapper}>
        <Ionicons name="mail-outline" size={18} color={COLORS.textLight} style={authStyles.inputIcon} />
        <TextInput
          style={authStyles.input}
          placeholder="Email address"
          placeholderTextColor={COLORS.textLight}
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
      </View>

      <View style={authStyles.inputWrapper}>
        <Ionicons name="lock-closed-outline" size={18} color={COLORS.textLight} style={authStyles.inputIcon} />
        <TextInput
          style={authStyles.input}
          placeholder="Password"
          placeholderTextColor={COLORS.textLight}
          secureTextEntry={!showPassword}
          value={password}
          onChangeText={setPassword}
        />
        <Pressable onPress={() => setShowPassword(!showPassword)} style={authStyles.eyeButton}>
          <Ionicons name={showPassword ? "eye" : "eye-off"} size={18} color={COLORS.textLight} />
        </Pressable>
      </View>

      {mode === "signup" && (
        <View style={authStyles.inputWrapper}>
          <Ionicons name="lock-closed-outline" size={18} color={COLORS.textLight} style={authStyles.inputIcon} />
          <TextInput
            style={authStyles.input}
            placeholder="Confirm password"
            placeholderTextColor={COLORS.textLight}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
        </View>
      )}

      {error ? <Text style={authStyles.errorText}>⚠️ {error}</Text> : null}
      {successMessage ? <Text style={authStyles.successText}>✓ {successMessage}</Text> : null}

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
function AnimatedNumberDisplay({ value, opacity, style }: { value: number; opacity: Animated.Value; style?: any }) {
  const animValue = useRef(new Animated.Value(0)).current;
  const [displayValue, setDisplayValue] = useState("0.00");

  useEffect(() => {
    animValue.setValue(0);
    const listener = animValue.addListener(({ value: v }) => setDisplayValue(formatAmount(v)));
    Animated.timing(animValue, { toValue: value, duration: 600, useNativeDriver: false }).start();
    return () => animValue.removeListener(listener);
  }, [value]);

  return <Animated.Text style={[{ opacity }, style]}>{displayValue}</Animated.Text>;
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
            {active && <View style={styles.tabActivePill} />}
            <Ionicons
              name={(active ? tab.activeIcon : tab.icon) as any}
              size={22}
              color={active ? COLORS.primary : COLORS.textLight}
            />
            <Text style={[styles.tabLabel, { color: active ? COLORS.primary : COLORS.textLight }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ======= Rates Screen =======
function RatesScreen({
  activeTab, onTabPress, rates, ratesUpdatedAt, ratesError, onRefresh, refreshing,
}: {
  activeTab: TabKey; onTabPress: (tab: TabKey) => void;
  rates: Record<string, number>; ratesUpdatedAt: number | null;
  ratesError: boolean; onRefresh: () => void; refreshing: boolean;
}) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.screenEyebrow}>LIVE MARKET</Text>
          <Text style={styles.screenTitle}>Exchange Rates</Text>
        </View>
        <Pressable onPress={onRefresh} style={styles.iconBtn}>
          {refreshing
            ? <ActivityIndicator size="small" color={COLORS.primary} />
            : <Ionicons name="refresh" size={20} color={COLORS.primary} />}
        </Pressable>
      </View>

      <View style={styles.ratesInfoBar}>
        <View style={[styles.liveDot, ratesError && { backgroundColor: COLORS.error }]} />
        <Text style={styles.ratesInfoText}>
          {ratesError ? "Using cached rates" : ratesUpdatedAt ? `Updated ${timeAgo(ratesUpdatedAt)}` : "Fetching rates..."}
        </Text>
        {!ratesError && ratesUpdatedAt && (
          <View style={styles.livePill}>
            <Text style={styles.livePillText}>LIVE</Text>
          </View>
        )}
      </View>

      <FlatList
        data={currencyOptions}
        keyExtractor={(i) => i.code}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        renderItem={({ item, index }) => (
          <View style={[styles.rateCard, index === 0 && { marginTop: 4 }]}>
            <View style={styles.rateLeft}>
              <View style={styles.rateEmojiBox}>
                <Text style={styles.rateEmoji}>{item.emoji}</Text>
              </View>
              <View>
                <Text style={styles.rateCode}>{item.code}</Text>
                <Text style={styles.rateName}>{item.name}</Text>
              </View>
            </View>
            <View style={styles.rateRight}>
              <Text style={styles.rateValue}>{formatAmount(rates[item.code] ?? 0)}</Text>
              <Text style={styles.rateSymbol}>{item.symbol}</Text>
            </View>
          </View>
        )}
      />
      <BottomTabBar activeTab={activeTab} onPress={onTabPress} />
    </View>
  );
}

// ======= History Screen =======
function HistoryScreen({
  activeTab, onTabPress, history, onDelete, onClear, loading,
}: {
  activeTab: TabKey; onTabPress: (tab: TabKey) => void;
  history: any[]; onDelete: (id: string) => void; onClear: () => void; loading: boolean;
}) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.screenEyebrow}>YOUR ACTIVITY</Text>
          <Text style={styles.screenTitle}>History</Text>
        </View>
        {history.length > 0 && (
          <Pressable onPress={onClear} style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={20} color={COLORS.primary} />
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={styles.emptyState}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : history.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconBox}>
            <Text style={styles.emptyIcon}>🕐</Text>
          </View>
          <Text style={styles.emptyText}>No conversions yet</Text>
          <Text style={styles.emptySubtext}>Your conversion history will appear here</Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(i) => i.id}
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 100 }}
          renderItem={({ item }) => (
            <View style={styles.historyCard}>
              <View style={styles.historyLeft}>
                <View style={styles.historyRoute}>
                  <Text style={styles.historyEmoji}>{item.fromEmoji}</Text>
                  <Text style={styles.historyCurrency}>{item.from}</Text>
                  <Ionicons name="arrow-forward" size={12} color={COLORS.textLight} style={{ marginHorizontal: 4 }} />
                  <Text style={styles.historyEmoji}>{item.toEmoji}</Text>
                  <Text style={styles.historyCurrency}>{item.to}</Text>
                </View>
                <Text style={styles.historyAmounts}>
                  {formatAmount(item.amount)} → <Text style={{ color: COLORS.primary, fontWeight: "800" }}>{formatAmount(item.result)}</Text>
                </Text>
                <Text style={styles.historyTime}>{timeAgo(item.timestamp)}</Text>
              </View>
              <Pressable onPress={() => onDelete(item.id)} style={styles.deleteBtn}>
                <Ionicons name="close-circle" size={22} color={COLORS.border} />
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
  session: Session | null; activeTab: TabKey;
  onTabPress: (tab: TabKey) => void; onLogout: () => void;
}) {
  const email = session?.user?.email ?? "";
  const initial = email[0]?.toUpperCase() ?? "U";
  const username = email.split("@")[0];

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.screenEyebrow}>ACCOUNT</Text>
          <Text style={styles.screenTitle}>Profile</Text>
        </View>
      </View>

      {/* Profile hero card */}
      <GradientCard style={{ marginBottom: 20 }}>
        <View style={profileStyles.heroCard}>
          <View style={profileStyles.avatarRing}>
            <Text style={profileStyles.avatarText}>{initial}</Text>
          </View>
          <Text style={profileStyles.name}>{username}</Text>
          <Text style={profileStyles.email}>{email}</Text>
          <View style={profileStyles.badge}>
            <Text style={profileStyles.badgeText}>✦ CurrEx Member</Text>
          </View>
        </View>
      </GradientCard>

      {/* Stats row */}
      <View style={profileStyles.statsRow}>
        <View style={profileStyles.statCard}>
          <Text style={profileStyles.statValue}>10</Text>
          <Text style={profileStyles.statLabel}>Currencies</Text>
        </View>
        <View style={profileStyles.statCard}>
          <Text style={profileStyles.statValue}>Live</Text>
          <Text style={profileStyles.statLabel}>Rates</Text>
        </View>
        <View style={profileStyles.statCard}>
          <Text style={profileStyles.statValue}>v1.0</Text>
          <Text style={profileStyles.statLabel}>Version</Text>
        </View>
      </View>

      {/* Info section */}
      <View style={profileStyles.section}>
        {[
          { icon: "shield-checkmark-outline", text: "Secured by Supabase Auth" },
          { icon: "globe-outline", text: "Rates from open.er-api.com" },
          { icon: "phone-portrait-outline", text: "Built with Expo & React Native" },
        ].map((item, i) => (
          <View key={i} style={[profileStyles.row, i < 2 && profileStyles.rowBorder]}>
            <View style={profileStyles.rowIcon}>
              <Ionicons name={item.icon as any} size={18} color={COLORS.primary} />
            </View>
            <Text style={profileStyles.rowText}>{item.text}</Text>
            <Ionicons name="chevron-forward" size={16} color={COLORS.border} />
          </View>
        ))}
      </View>

      <Pressable style={styles.logoutBtn} onPress={onLogout}>
        <Ionicons name="log-out-outline" size={20} color="#fff" />
        <Text style={styles.logoutBtnText}>Sign Out</Text>
      </Pressable>

      <BottomTabBar activeTab={activeTab} onPress={onTabPress} />
    </View>
  );
}

// ======= Currency Converter (Home) =======
function CurrencyConverter({ session }: { session: Session | null }) {
  const [amount, setAmount] = useState("1");
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("PHP");
  const [converted, setConverted] = useState<number | null>(null);
  const [history, setHistory] = useState<Array<{
    id: string; from: string; to: string; amount: number;
    result: number; fromEmoji?: string; toEmoji?: string; timestamp: number;
  }>>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [activePicker, setActivePicker] = useState<"from" | "to" | null>(null);
  const [searchText, setSearchText] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("home");

  // Live rates
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_RATES);
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<number | null>(null);
  const [ratesError, setRatesError] = useState(false);
  const [refreshingRates, setRefreshingRates] = useState(false);

  const resultOpacity = useRef(new Animated.Value(1)).current;
  const swapRotation = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const cardScale = useRef(new Animated.Value(1)).current;
  const [cursorVisible, setCursorVisible] = useState(true);

  useEffect(() => {
    const id = setInterval(() => setCursorVisible((v) => !v), 500);
    return () => clearInterval(id);
  }, []);

  const fetchRates = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshingRates(true);
    try {
      const res = await fetch("https://open.er-api.com/v6/latest/USD");
      const data = await res.json();
      if (data?.result === "success" && data?.rates) {
        const fetched: Record<string, number> = { USD: 1 };
        for (const c of currencyOptions) {
          if (data.rates[c.code]) fetched[c.code] = data.rates[c.code];
        }
        setRates(fetched);
        setRatesUpdatedAt(Date.now());
        setRatesError(false);
      } else {
        setRatesError(true);
      }
    } catch {
      setRatesError(true);
    } finally {
      setRefreshingRates(false);
    }
  }, []);

  useEffect(() => { fetchRates(); }, [fetchRates]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return currencyOptions;
    return currencyOptions.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [searchText]);

  const loadHistory = useCallback(async () => {
    if (!session?.user?.id) return;
    setHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from("conversion_history")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (!error && data) {
        setHistory(data.map((row: any) => ({
          id: row.id, from: row.from_currency, to: row.to_currency,
          amount: row.amount, result: row.result,
          fromEmoji: row.from_emoji, toEmoji: row.to_emoji,
          timestamp: new Date(row.created_at).getTime(),
        })));
      }
    } catch {}
    setHistoryLoading(false);
  }, [session]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const saveToSupabase = useCallback(async (entry: typeof history[0]) => {
    if (!session?.user?.id) return;
    await supabase.from("conversion_history").insert({
      user_id: session.user.id,
      from_currency: entry.from, to_currency: entry.to,
      amount: entry.amount, result: entry.result,
      from_emoji: entry.fromEmoji, to_emoji: entry.toEmoji,
    });
  }, [session]);

  const deleteHistoryItem = async (id: string) => {
    setHistory((prev) => prev.filter((i) => i.id !== id));
    await supabase.from("conversion_history").delete().eq("id", id);
  };

  const clearHistory = async () => {
    if (!session?.user?.id) return;
    setHistory([]);
    await supabase.from("conversion_history").delete().eq("user_id", session.user.id);
  };

  const animateResult = () => {
    resultOpacity.setValue(0);
    Animated.timing(resultOpacity, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    cardScale.setValue(0.96);
    Animated.spring(cardScale, { toValue: 1, friction: 6, useNativeDriver: true }).start();
  };

  const convertValue = useCallback(() => {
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
    setHistory((prev) => [entry, ...prev].slice(0, 20));
    saveToSupabase(entry);
  }, [amount, fromCurrency, toCurrency, rates, saveToSupabase]);

  const showToast = (msg: string) => {
    setToastMessage(msg); setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2000);
  };

  const copyResult = async () => {
    if (converted !== null) {
      const sym = currencyOptions.find((c) => c.code === toCurrency)?.symbol ?? "";
      await Clipboard.setStringAsync(`${sym} ${formatAmount(converted)}`);
      showToast("Copied to clipboard!");
    }
  };

  const onSwap = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    swapRotation.setValue(0);
    Animated.timing(swapRotation, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const handleTabPress = (tab: TabKey) => setActiveTab(tab);
  const handleLogout = async () => { await supabase.auth.signOut(); };

  const fromCurrencyData = currencyOptions.find((c) => c.code === fromCurrency);
  const toCurrencyData = currencyOptions.find((c) => c.code === toCurrency);
  const fromSymbol = fromCurrencyData?.symbol ?? "";
  const toSymbol = toCurrencyData?.symbol ?? "";
  const rateText = `1 ${fromCurrency} = ${formatAmount((rates[toCurrency] ?? 1) / (rates[fromCurrency] ?? 1))} ${toCurrency}`;
  const rotation = swapRotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });

  if (activeTab === "rates") {
    return <RatesScreen activeTab={activeTab} onTabPress={handleTabPress} rates={rates}
      ratesUpdatedAt={ratesUpdatedAt} ratesError={ratesError}
      onRefresh={() => fetchRates(true)} refreshing={refreshingRates} />;
  }
  if (activeTab === "history") {
    return <HistoryScreen activeTab={activeTab} onTabPress={handleTabPress}
      history={history} onDelete={deleteHistoryItem} onClear={clearHistory} loading={historyLoading} />;
  }
  if (activeTab === "profile") {
    return <ProfileScreen session={session} activeTab={activeTab} onTabPress={handleTabPress} onLogout={handleLogout} />;
  }

  const username = session?.user?.email?.split("@")[0] ?? "";
  const initial = (session?.user?.email?.[0] ?? "U").toUpperCase();

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{getGreeting()}, {username} 👋</Text>
          <Text style={styles.screenTitle}>CurrEx</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable onPress={() => fetchRates(true)} style={styles.iconBtn}>
            {refreshingRates
              ? <ActivityIndicator size="small" color={COLORS.primary} />
              : <Ionicons name="refresh-outline" size={20} color={COLORS.primary} />}
          </Pressable>
          <Pressable onPress={handleLogout} style={styles.avatarBtn}>
            <Text style={styles.avatarText}>{initial}</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 110 }}>

        {/* Hero gradient card */}
        <GradientCard style={{ marginBottom: 20 }}>
          <View style={homeStyles.heroCard}>
            <View style={homeStyles.heroTop}>
              <View>
                <Text style={homeStyles.heroLabel}>YOU SEND</Text>
                <View style={homeStyles.heroAmountRow}>
                  <Text style={homeStyles.heroSymbol}>{fromSymbol}</Text>
                  <TextInput
                    style={homeStyles.heroInput}
                    keyboardType="numeric"
                    value={amount}
                    onChangeText={setAmount}
                    placeholderTextColor="rgba(255,255,255,0.5)"
                    placeholder="0"
                    selectionColor="rgba(255,255,255,0.8)"
                  />
                </View>
                <Text style={homeStyles.rateHint}>{rateText}</Text>
              </View>
              <View style={homeStyles.currencyBadge}>
                <Text style={homeStyles.currencyBadgeEmoji}>{fromCurrencyData?.emoji}</Text>
                <Text style={homeStyles.currencyBadgeCode}>{fromCurrency}</Text>
              </View>
            </View>

            {/* Swap row */}
            <View style={homeStyles.swapRow}>
              <View style={homeStyles.swapLine} />
              <Animated.View style={{ transform: [{ rotate: rotation }] }}>
                <Pressable onPress={onSwap} style={homeStyles.swapBtn}>
                  <Ionicons name="swap-vertical" size={18} color={COLORS.primary} />
                </Pressable>
              </Animated.View>
              <View style={homeStyles.swapLine} />
            </View>

            {/* You receive */}
            <View style={homeStyles.receiveRow}>
              <View>
                <Text style={homeStyles.receiveLabel}>YOU RECEIVE</Text>
                <View style={homeStyles.receiveAmountRow}>
                  <Text style={homeStyles.receiveSymbol}>{toSymbol}</Text>
                  <AnimatedNumberDisplay
                    value={converted !== null ? converted : 0}
                    opacity={resultOpacity}
                    style={homeStyles.receiveAmount}
                  />
                </View>
              </View>
              <Pressable onPress={() => setActivePicker("to")} style={homeStyles.currencyBadgeTo}>
                <Text style={homeStyles.currencyBadgeEmoji}>{toCurrencyData?.emoji}</Text>
                <Text style={homeStyles.currencyBadgeCode}>{toCurrency}</Text>
                <Ionicons name="chevron-down" size={12} color="rgba(255,255,255,0.7)" />
              </Pressable>
            </View>
          </View>
        </GradientCard>

        {/* From currency selector */}
        <View style={homeStyles.selectorRow}>
          <Pressable style={homeStyles.selectorBtn} onPress={() => setActivePicker("from")}>
            <Text style={homeStyles.selectorEmoji}>{fromCurrencyData?.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={homeStyles.selectorCode}>{fromCurrency}</Text>
              <Text style={homeStyles.selectorName}>{fromCurrencyData?.name}</Text>
            </View>
            <Ionicons name="chevron-down" size={16} color={COLORS.textLight} />
          </Pressable>

          <View style={homeStyles.rateBox}>
            <Text style={homeStyles.rateBoxValue}>
              {formatAmount((rates[toCurrency] ?? 1) / (rates[fromCurrency] ?? 1))}
            </Text>
            <Text style={homeStyles.rateBoxLabel}>rate</Text>
          </View>

          <Pressable style={homeStyles.selectorBtn} onPress={() => setActivePicker("to")}>
            <Text style={homeStyles.selectorEmoji}>{toCurrencyData?.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={homeStyles.selectorCode}>{toCurrency}</Text>
              <Text style={homeStyles.selectorName}>{toCurrencyData?.name}</Text>
            </View>
            <Ionicons name="chevron-down" size={16} color={COLORS.textLight} />
          </Pressable>
        </View>

        {/* Convert button */}
        <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
          <Pressable
            style={homeStyles.convertBtn}
            onPress={convertValue}
            onPressIn={() => Animated.spring(buttonScale, { toValue: 0.96, useNativeDriver: true }).start()}
            onPressOut={() => Animated.spring(buttonScale, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
          >
            <Ionicons name="swap-horizontal" size={20} color="#fff" style={{ marginRight: 8 }} />
            <Text style={homeStyles.convertBtnText}>Convert Now</Text>
          </Pressable>
        </Animated.View>

        {/* Rate info bar */}
        <Pressable style={homeStyles.rateBar} onPress={() => fetchRates(true)}>
          <View style={[homeStyles.rateBarDot, ratesError && { backgroundColor: COLORS.error }]} />
          <Text style={homeStyles.rateBarText}>
            {ratesError ? "Cached rates · tap to retry" : ratesUpdatedAt ? `Rates updated ${timeAgo(ratesUpdatedAt)}` : "Loading rates..."}
          </Text>
          {!ratesError && ratesUpdatedAt && (
            <View style={homeStyles.livePill}>
              <Text style={homeStyles.livePillText}>LIVE</Text>
            </View>
          )}
        </Pressable>

        {/* Recent history */}
        {history.length > 0 && (
          <View style={homeStyles.recentSection}>
            <View style={homeStyles.recentHeader}>
              <Text style={homeStyles.recentTitle}>Recent</Text>
              <Pressable onPress={() => handleTabPress("history")}>
                <Text style={homeStyles.recentSeeAll}>See all →</Text>
              </Pressable>
            </View>
            {historyLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ paddingVertical: 16 }} />
            ) : (
              history.slice(0, 3).map((item) => (
                <View key={item.id} style={homeStyles.recentItem}>
                  <View style={homeStyles.recentLeft}>
                    <Text style={homeStyles.recentEmojis}>{item.fromEmoji} → {item.toEmoji}</Text>
                    <View>
                      <Text style={homeStyles.recentCurrencies}>{item.from} → {item.to}</Text>
                      <Text style={homeStyles.recentTime}>{timeAgo(item.timestamp)}</Text>
                    </View>
                  </View>
                  <View style={homeStyles.recentRight}>
                    <Text style={homeStyles.recentResult}>+{formatAmount(item.result)}</Text>
                    <Text style={homeStyles.recentAmount}>{formatAmount(item.amount)} {item.from}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      <BottomTabBar activeTab={activeTab} onPress={handleTabPress} />

      {toastVisible && (
        <View style={styles.toast}>
          <Ionicons name="checkmark-circle" size={18} color="#fff" style={{ marginRight: 6 }} />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      {/* Picker modal */}
      <Modal visible={activePicker !== null} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>
              {activePicker === "from" ? "Send from" : "Convert to"}
            </Text>
            <View style={styles.modalSearchWrapper}>
              <Ionicons name="search" size={16} color={COLORS.textLight} style={{ marginRight: 8 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search currency..."
                placeholderTextColor={COLORS.textLight}
                value={searchText}
                onChangeText={setSearchText}
              />
            </View>
            <FlatList
              data={filtered}
              keyExtractor={(i) => i.code}
              style={{ maxHeight: 360 }}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isSelected = (activePicker === "from" ? fromCurrency : toCurrency) === item.code;
                return (
                  <Pressable
                    style={[styles.currencyItem, isSelected && styles.currencyItemSelected]}
                    onPress={() => {
                      if (activePicker === "from") setFromCurrency(item.code);
                      else setToCurrency(item.code);
                      setActivePicker(null); setSearchText("");
                    }}
                  >
                    <View style={styles.currencyEmojiBox}>
                      <Text style={styles.currencyEmoji}>{item.emoji}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.currencyCode, isSelected && { color: COLORS.primary }]}>{item.code}</Text>
                      <Text style={styles.currencyName}>{item.name}</Text>
                    </View>
                    {isSelected
                      ? <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                      : <Ionicons name="chevron-forward" size={16} color={COLORS.border} />}
                  </Pressable>
                );
              }}
            />
            <Pressable style={styles.modalCloseBtn} onPress={() => { setActivePicker(null); setSearchText(""); }}>
              <Text style={styles.modalCloseTxt}>Cancel</Text>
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
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.bg} />
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <Text style={{ fontSize: 40, marginBottom: 16 }}>💱</Text>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.bg} />
      {session ? <CurrencyConverter session={session} /> : <AuthScreen />}
    </SafeAreaView>
  );
}

// ======= Auth Styles =======
const authStyles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: COLORS.bg, paddingHorizontal: 24, paddingTop: 48, paddingBottom: 40 },
  heroCard: { padding: 32, alignItems: "center" },
  heroEmoji: { fontSize: 52, marginBottom: 8 },
  heroTitle: { color: "#fff", fontSize: 34, fontWeight: "900", letterSpacing: -1 },
  heroSub: { color: "rgba(255,255,255,0.75)", fontSize: 14, marginTop: 4 },
  title: { color: COLORS.text, fontSize: 26, fontWeight: "900", marginBottom: 4 },
  subtitle: { color: COLORS.textMid, fontSize: 14, marginBottom: 24 },
  modeToggle: { flexDirection: "row", backgroundColor: "#F0EAF0", borderRadius: 16, padding: 4, marginBottom: 24 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  modeBtnActive: { backgroundColor: COLORS.primary, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  modeBtnText: { color: COLORS.textMid, fontSize: 14, fontWeight: "700" },
  modeBtnTextActive: { color: "#fff" },
  inputWrapper: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.border, marginBottom: 14, paddingHorizontal: 14 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, color: COLORS.text, paddingVertical: 14, fontSize: 15 },
  eyeButton: { paddingLeft: 10 },
  errorText: { color: COLORS.error, fontSize: 13, marginBottom: 12, textAlign: "center" },
  successText: { color: COLORS.success, fontSize: 13, marginBottom: 12, textAlign: "center" },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 30, paddingVertical: 18, alignItems: "center", marginBottom: 16, marginTop: 4, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 16, elevation: 8 },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  switchText: { color: COLORS.textMid, fontSize: 14, textAlign: "center" },
  switchLink: { color: COLORS.primary, fontWeight: "800" },
});

// ======= Home Styles =======
const homeStyles = StyleSheet.create({
  heroCard: { padding: 24 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  heroLabel: { color: "rgba(255,255,255,0.65)", fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginBottom: 4 },
  heroAmountRow: { flexDirection: "row", alignItems: "flex-end" },
  heroSymbol: { color: "rgba(255,255,255,0.8)", fontSize: 28, fontWeight: "700", marginBottom: 4, marginRight: 4 },
  heroInput: { color: "#fff", fontSize: 48, fontWeight: "900", letterSpacing: -2, minWidth: 80 },
  rateHint: { color: "rgba(255,255,255,0.55)", fontSize: 11, marginTop: 4 },
  currencyBadge: { backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, alignItems: "center" },
  currencyBadgeTo: { backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, alignItems: "center", flexDirection: "row", gap: 6 },
  currencyBadgeEmoji: { fontSize: 20, marginBottom: 2 },
  currencyBadgeCode: { color: "#fff", fontSize: 13, fontWeight: "800" },
  swapRow: { flexDirection: "row", alignItems: "center", marginVertical: 12 },
  swapLine: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.2)" },
  swapBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginHorizontal: 12, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8 },
  receiveRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  receiveLabel: { color: "rgba(255,255,255,0.65)", fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginBottom: 4 },
  receiveAmountRow: { flexDirection: "row", alignItems: "flex-end" },
  receiveSymbol: { color: "rgba(255,255,255,0.8)", fontSize: 22, fontWeight: "700", marginBottom: 3, marginRight: 4 },
  receiveAmount: { color: "#fff", fontSize: 38, fontWeight: "900", letterSpacing: -1 },
  selectorRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  selectorBtn: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: COLORS.border, gap: 8 },
  selectorEmoji: { fontSize: 22 },
  selectorCode: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  selectorName: { color: COLORS.textLight, fontSize: 10, marginTop: 1 },
  rateBox: { alignItems: "center", paddingHorizontal: 8 },
  rateBoxValue: { color: COLORS.primary, fontSize: 13, fontWeight: "900" },
  rateBoxLabel: { color: COLORS.textLight, fontSize: 9, textTransform: "uppercase", letterSpacing: 1 },
  convertBtn: { backgroundColor: COLORS.primary, borderRadius: 30, paddingVertical: 18, alignItems: "center", marginBottom: 14, flexDirection: "row", justifyContent: "center", shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8 },
  convertBtnText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  rateBar: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 20, borderWidth: 1.5, borderColor: COLORS.border },
  rateBarDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.success, marginRight: 8 },
  rateBarText: { color: COLORS.textMid, fontSize: 12, flex: 1 },
  livePill: { backgroundColor: "rgba(200,24,90,0.1)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  livePillText: { color: COLORS.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  recentSection: { backgroundColor: COLORS.card, borderRadius: 24, padding: 18, borderWidth: 1.5, borderColor: COLORS.border },
  recentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  recentTitle: { color: COLORS.text, fontSize: 15, fontWeight: "900" },
  recentSeeAll: { color: COLORS.primary, fontSize: 13, fontWeight: "700" },
  recentItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  recentLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  recentEmojis: { fontSize: 20 },
  recentCurrencies: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
  recentTime: { color: COLORS.textLight, fontSize: 11, marginTop: 2 },
  recentRight: { alignItems: "flex-end" },
  recentResult: { color: COLORS.success, fontSize: 14, fontWeight: "800" },
  recentAmount: { color: COLORS.textLight, fontSize: 11, marginTop: 2 },
});

// ======= Profile Styles =======
const profileStyles = StyleSheet.create({
  heroCard: { padding: 28, alignItems: "center" },
  avatarRing: { width: 80, height: 80, borderRadius: 40, backgroundColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", marginBottom: 12, borderWidth: 3, borderColor: "rgba(255,255,255,0.4)" },
  avatarText: { color: "#fff", fontSize: 32, fontWeight: "900" },
  name: { color: "#fff", fontSize: 22, fontWeight: "900", marginBottom: 2 },
  email: { color: "rgba(255,255,255,0.7)", fontSize: 13, marginBottom: 12 },
  badge: { backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  statCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 18, padding: 16, alignItems: "center", borderWidth: 1.5, borderColor: COLORS.border },
  statValue: { color: COLORS.primary, fontSize: 20, fontWeight: "900", marginBottom: 2 },
  statLabel: { color: COLORS.textLight, fontSize: 11, fontWeight: "600" },
  section: { backgroundColor: COLORS.card, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.border, overflow: "hidden", marginBottom: 20 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(200,24,90,0.08)", alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: "600" },
});

// ======= Main Styles =======
const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, paddingTop: 16, backgroundColor: COLORS.bg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  greeting: { color: COLORS.textMid, fontSize: 13, marginBottom: 2 },
  screenEyebrow: { color: COLORS.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.5, marginBottom: 2 },
  screenTitle: { color: COLORS.text, fontSize: 26, fontWeight: "900", letterSpacing: -0.5 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(200,24,90,0.08)", alignItems: "center", justifyContent: "center" },
  avatarBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
  avatarText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  ratesInfoBar: { flexDirection: "row", alignItems: "center", marginBottom: 16, gap: 8 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.success },
  ratesInfoText: { flex: 1, color: COLORS.textMid, fontSize: 12 },
  livePill: { backgroundColor: "rgba(200,24,90,0.1)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  livePillText: { color: COLORS.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  rateCard: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 10, borderWidth: 1.5, borderColor: COLORS.border },
  rateLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  rateEmojiBox: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center" },
  rateEmoji: { fontSize: 24 },
  rateCode: { color: COLORS.text, fontSize: 15, fontWeight: "800" },
  rateName: { color: COLORS.textLight, fontSize: 11, marginTop: 2 },
  rateRight: { alignItems: "flex-end" },
  rateValue: { color: COLORS.text, fontSize: 16, fontWeight: "900" },
  rateSymbol: { color: COLORS.textLight, fontSize: 11, marginTop: 1 },
  historyCard: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 18, padding: 16, marginBottom: 10, borderWidth: 1.5, borderColor: COLORS.border },
  historyLeft: { flex: 1 },
  historyRoute: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  historyEmoji: { fontSize: 16 },
  historyCurrency: { color: COLORS.textMid, fontSize: 12, fontWeight: "700", marginHorizontal: 3 },
  historyAmounts: { color: COLORS.text, fontSize: 15, fontWeight: "700", marginBottom: 4 },
  historyTime: { color: COLORS.textLight, fontSize: 11 },
  deleteBtn: { padding: 4 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 60 },
  emptyIconBox: { width: 80, height: 80, borderRadius: 40, backgroundColor: "rgba(200,24,90,0.08)", alignItems: "center", justifyContent: "center", marginBottom: 16 },
  emptyIcon: { fontSize: 40 },
  emptyText: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginBottom: 8 },
  emptySubtext: { color: COLORS.textLight, fontSize: 13, textAlign: "center" },
  logoutBtn: { backgroundColor: COLORS.primary, borderRadius: 30, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 16, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16 },
  logoutBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  tabBar: { flexDirection: "row", backgroundColor: COLORS.tabBg, borderTopWidth: 1.5, borderTopColor: COLORS.border, paddingVertical: 10, paddingHorizontal: 8, position: "relative" },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4 },
  tabActivePill: { position: "absolute", top: -12, width: 32, height: 3, borderRadius: 2, backgroundColor: COLORS.primary },
  tabLabel: { fontSize: 10, marginTop: 3, fontWeight: "600" },
  toast: { position: "absolute", bottom: 90, left: 20, right: 20, backgroundColor: COLORS.text, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16 },
  toastText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: COLORS.card, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingTop: 16 },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: "center", marginBottom: 20 },
  modalTitle: { color: COLORS.text, fontSize: 20, fontWeight: "900", marginBottom: 16 },
  modalSearchWrapper: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.bg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, borderWidth: 1.5, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 14 },
  currencyItem: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: 12 },
  currencyItemSelected: { backgroundColor: "rgba(200,24,90,0.04)", marginHorizontal: -24, paddingHorizontal: 24, borderRadius: 0 },
  currencyEmojiBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center" },
  currencyEmoji: { fontSize: 20 },
  currencyCode: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  currencyName: { color: COLORS.textLight, fontSize: 12, marginTop: 1 },
  modalCloseBtn: { marginTop: 16, backgroundColor: COLORS.bg, borderRadius: 16, paddingVertical: 14, alignItems: "center", borderWidth: 1.5, borderColor: COLORS.border },
  modalCloseTxt: { color: COLORS.text, fontSize: 15, fontWeight: "800" },
});