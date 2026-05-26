"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Save, Droplet, Sparkles, Eye, EyeOff, Flame, Landmark, TrendingUp, Palette as PaletteIcon, Volume2, Play, MessageSquare, Bell, BellOff, Clock, CheckCircle2, AlertTriangle, CalendarDays, ListChecks, Send, MoonStar, Moon, Sun, Pill, CircleAlert, Sunrise, BellRing, User, Mail, Lock, Pencil, Check, X, Globe, CreditCard, ExternalLink, Bug, Upload, ArrowLeft } from "lucide-react";
import { BugReportModal } from "@/components/bug-report/bug-report-modal";
import { ImportModal } from "@/components/import/import-modal";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { useRouter } from "next/navigation";
import { useTheme, type Palette } from "@/contexts/theme-context";
import { LanguageSelector } from "@/components/settings/language-selector";
import { cn } from "@/lib/utils";
import type { Settings, UserStats } from "@/types";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

export type SettingsSection =
  | "conta"
  | "aparencia"
  | "dia"
  | "refeicoes"
  | "financas"
  | "notificacoes"
  | "sobre";

interface SettingsSectionsProps {
  section: SettingsSection;
}

const SECTION_TITLE_KEYS: Record<SettingsSection, string> = {
  conta: "menu.account",
  aparencia: "menu.appearance",
  dia: "menu.day",
  refeicoes: "menu.meals",
  financas: "menu.finances",
  notificacoes: "menu.notifications",
  sobre: "menu.about",
};

const COUNTRY_CODES = [
  { code: "+55", flag: "🇧🇷", name: "Brasil" },
  { code: "+1",  flag: "🇺🇸", name: "EUA / Canadá" },
  { code: "+351", flag: "🇵🇹", name: "Portugal" },
  { code: "+54", flag: "🇦🇷", name: "Argentina" },
  { code: "+57", flag: "🇨🇴", name: "Colômbia" },
  { code: "+52", flag: "🇲🇽", name: "México" },
  { code: "+44", flag: "🇬🇧", name: "Reino Unido" },
  { code: "+34", flag: "🇪🇸", name: "Espanha" },
  { code: "+33", flag: "🇫🇷", name: "França" },
  { code: "+49", flag: "🇩🇪", name: "Alemanha" },
  { code: "+39", flag: "🇮🇹", name: "Itália" },
  { code: "+61", flag: "🇦🇺", name: "Austrália" },
  { code: "+81", flag: "🇯🇵", name: "Japão" },
];

export default function SettingsSections({ section }: SettingsSectionsProps) {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const title = t(SECTION_TITLE_KEYS[section]);
  // Helper para filtrar quais Cards aparecem nesta sub-página.
  const show = (s: SettingsSection) => s === section;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [patternSuggestion, setPatternSuggestion] = useState<{
    hasSuggestion: boolean;
    suggestedCheckIn?: string;
    suggestedCheckOut?: string;
    daysAnalyzed?: number;
    configured?: { checkIn: string; checkOut: string };
    actual?: { checkIn: string; checkOut: string };
  } | null>(null);
  const [mealPlanDismissed, setMealPlanDismissed] = useState(false);
  const [macrosDismissed, setMacrosDismissed] = useState(false);
  const [openFinanceEnabled, setOpenFinanceEnabled] = useState(false);
  const [showBusinessFinances, setShowBusinessFinances] = useState(false);
  // Manual macro goals
  const [macroCalories, setMacroCalories] = useState("");
  const [macroProtein, setMacroProtein] = useState("");
  const [macroCarbs, setMacroCarbs] = useState("");
  const [macroFat, setMacroFat] = useState("");
  const [macroSaving, setMacroSaving] = useState(false);
  // WhatsApp notifications
  const [wppPhone, setWppPhone] = useState("");
  const [wppVerified, setWppVerified] = useState(false);
  const [wppOptIn, setWppOptIn] = useState(false);
  const [wppVerifyStep, setWppVerifyStep] = useState<"idle" | "sent" | "verifying">("idle");
  const [wppCode, setWppCode] = useState("");
  const [wppError, setWppError] = useState("");
  const [wppSending, setWppSending] = useState(false);
  const [wppCountryCode, setWppCountryCode] = useState("+55");
  const [wppLocalPhone, setWppLocalPhone] = useState("");
  const [wppShowCountries, setWppShowCountries] = useState(false);
  const [notifToggles, setNotifToggles] = useState({
    notifCheckIn: false,
    notifCheckOut: false,
    notifHabitReminder: false,
    notifReminderDue: false,
    notifDailySummary: false,
    notifEventReminder: false,
    notifEventReminder30: true,
    notifEventReminder60: false,
    notifEventReminder120: false,
    notifMedicineReminder: false,
    notifMedicineFollowup: false,
    notifMedicineFollowup30: true,
    notifMedicineFollowup60: false,
    notifMedicineFollowup90: false,
    notifHabitIncomplete: false,
    notifAgendaMorning: false,
  });
  const [quietStart, setQuietStart] = useState("");
  const [quietEnd, setQuietEnd] = useState("");
  // Push (app) — canal preferido
  const [pushEnabled, setPushEnabled] = useState(true);
  // Razão de pausa das notificações ("inactivity" | "user_kept" | null)
  const [notifPausedReason, setNotifPausedReason] = useState<string | null>(null);
  const [reactivating, setReactivating] = useState(false);
  const [testResult, setTestResult] = useState<{ push: boolean; whatsapp: boolean } | null>(null);
  const [testError, setTestError] = useState("");
  // Account
  const [accountName, setAccountName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountUsername, setAccountUsername] = useState("");
  const [profilePublic, setProfilePublic] = useState(false);
  const [editingField, setEditingField] = useState<"name" | "email" | "password" | "username" | null>(null);
  const [fieldValue, setFieldValue] = useState("");
  const [fieldValue2, setFieldValue2] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountSuccess, setAccountSuccess] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  // Plan / billing
  const [planData, setPlanData] = useState<{ plan: string | null; planStatus: string | null; planExpiresAt: string | null; canceledRenewal: boolean } | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const usernameCheckRef = useRef<NodeJS.Timeout | null>(null);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const router = useRouter();
  const { palette, setPalette, colorMode, toggleColorMode } = useTheme();

  const [ttsVoice, setTtsVoice] = useState(() => {
    if (typeof window === "undefined") return "nova";
    return localStorage.getItem("lumeon-tts-voice") || "nova";
  });
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);

  const voices = [
    { id: "nova",  name: "Nova",  desc: t("voice.novaDesc") },
    { id: "onyx",  name: "Onyx",  desc: t("voice.onyxDesc") },
    { id: "alloy", name: "Alloy", desc: t("voice.alloyDesc") },
    { id: "coral", name: "Coral", desc: t("voice.coralDesc") },
  ];

  const previewVoice = useCallback(async (voiceId: string) => {
    if (previewingVoice) return;
    setPreviewingVoice(voiceId);
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Olá! Eu sou o Lumeon, seu assistente pessoal.", voice: voiceId }),
      });
      if (!res.ok) throw new Error("TTS failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setPreviewingVoice(null);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setPreviewingVoice(null);
      };
      await audio.play();
    } catch {
      setPreviewingVoice(null);
    }
  }, [previewingVoice]);

  const palettes: { id: Palette; name: string; color: string }[] = [
    { id: "violet", name: t("appearance.paletteViolet"), color: "bg-violet-500" },
    { id: "blue",   name: t("appearance.paletteBlue"),   color: "bg-blue-500" },
    { id: "green",  name: t("appearance.paletteGreen"),  color: "bg-emerald-500" },
    { id: "rose",   name: t("appearance.paletteRose"),   color: "bg-rose-500" },
    { id: "amber",  name: t("appearance.paletteAmber"),  color: "bg-amber-500" },
  ];

  const loadData = useCallback(async () => {
    try {
      const [settingsRes, statsRes, profileRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/stats"),
        fetch("/api/profile"),
      ]);
      const settingsData = await settingsRes.json();
      const statsData = await statsRes.json();
      const profileData = await profileRes.json();
      setSettings(settingsData);
      setStats(statsData);
      setAccountName(profileData.name || "");
      setAccountEmail(profileData.email || "");
      setAccountUsername(profileData.username || "");
      setProfilePublic(!!profileData.profilePublic);
      setPlanData({ plan: profileData.plan || null, planStatus: profileData.planStatus || null, planExpiresAt: profileData.planExpiresAt || null, canceledRenewal: !!profileData.canceledRenewal });
      setMealPlanDismissed(!!settingsData.mealPlanDismissed);
      setMacrosDismissed(!!settingsData.macrosDismissed);
      setOpenFinanceEnabled(!!settingsData.openFinanceEnabled);
      setShowBusinessFinances(!!settingsData.showBusinessFinances);
      // Macro goals
      const mg = settingsData.macroGoals as { calories?: number; protein?: number; carbs?: number; fat?: number } | null;
      if (mg) {
        setMacroCalories(mg.calories ? String(mg.calories) : "");
        setMacroProtein(mg.protein ? String(mg.protein) : "");
        setMacroCarbs(mg.carbs ? String(mg.carbs) : "");
        setMacroFat(mg.fat ? String(mg.fat) : "");
      }
      // WhatsApp
      const savedPhone: string = settingsData.whatsappPhone || "";
      setWppPhone(savedPhone);
      setWppVerified(!!settingsData.whatsappVerified);
      setWppOptIn(!!settingsData.whatsappOptIn);
      // Parse country code from saved phone for the input form
      if (savedPhone) {
        const matched = COUNTRY_CODES.find(c => savedPhone.startsWith(c.code));
        if (matched) {
          setWppCountryCode(matched.code);
          setWppLocalPhone(savedPhone.slice(matched.code.length));
        } else {
          setWppLocalPhone(savedPhone.replace(/^\+/, ""));
        }
      }
      setNotifToggles({
        notifCheckIn: settingsData.notifCheckIn === true,
        notifCheckOut: settingsData.notifCheckOut === true,
        notifHabitReminder: settingsData.notifHabitReminder === true,
        notifReminderDue: settingsData.notifReminderDue === true,
        notifDailySummary: settingsData.notifDailySummary === true,
        notifEventReminder: settingsData.notifEventReminder === true,
        notifEventReminder30: settingsData.notifEventReminder30 !== false, // default true quando categoria ativa
        notifEventReminder60: settingsData.notifEventReminder60 === true,
        notifEventReminder120: settingsData.notifEventReminder120 === true,
        notifMedicineReminder: settingsData.notifMedicineReminder === true,
        notifMedicineFollowup: settingsData.notifMedicineFollowup === true,
        notifMedicineFollowup30: settingsData.notifMedicineFollowup30 !== false,
        notifMedicineFollowup60: settingsData.notifMedicineFollowup60 === true,
        notifMedicineFollowup90: settingsData.notifMedicineFollowup90 === true,
        notifHabitIncomplete: settingsData.notifHabitIncomplete === true,
        notifAgendaMorning: settingsData.notifAgendaMorning === true,
      });
      setQuietStart(settingsData.notifQuietStart || "");
      setQuietEnd(settingsData.notifQuietEnd || "");
      setPushEnabled(settingsData.pushEnabled !== false);
      setNotifPausedReason(settingsData.notifPausedReason ?? null);

      // Buscar análise de padrão
      try {
        const patternRes = await fetch("/api/day/pattern-analysis");
        const patternData = await patternRes.json();
        setPatternSuggestion(patternData);
      } catch {}
    } catch (error) {
      console.error("Error loading settings:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAccountSave = async () => {
    setAccountError("");
    setAccountSuccess("");
    setAccountSaving(true);
    try {
      const payload: Record<string, string> = {};
      if (editingField === "name") {
        payload.name = fieldValue;
      } else if (editingField === "email") {
        payload.email = fieldValue;
        payload.currentPassword = currentPassword;
      } else if (editingField === "password") {
        payload.newPassword = fieldValue;
        payload.currentPassword = currentPassword;
        if (fieldValue !== fieldValue2) {
          setAccountError(t("account.passwordsDontMatch"));
          setAccountSaving(false);
          return;
        }
      } else if (editingField === "username") {
        payload.username = usernameInput.toLowerCase().trim();
      }
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAccountError(data.error || t("account.errorSaving"));
        return;
      }
      if (editingField === "name") setAccountName(data.name);
      if (editingField === "email") setAccountEmail(data.email);
      if (editingField === "username") setAccountUsername(data.username || "");
      setAccountSuccess(
        editingField === "name" ? t("account.nameUpdated") :
        editingField === "email" ? t("account.emailUpdated") :
        editingField === "username" ? t("account.usernameUpdated") :
        t("account.passwordUpdated")
      );
      setEditingField(null);
      setFieldValue("");
      setFieldValue2("");
      setCurrentPassword("");
      setTimeout(() => setAccountSuccess(""), 3000);
    } catch {
      setAccountError(t("account.connectionError"));
    } finally {
      setAccountSaving(false);
    }
  };

  const startEditing = (field: "name" | "email" | "password" | "username") => {
    setEditingField(field);
    setAccountError("");
    setAccountSuccess("");
    setCurrentPassword("");
    setFieldValue2("");
    setShowCurrentPw(false);
    setShowNewPw(false);
    if (field === "name") setFieldValue(accountName);
    else if (field === "email") setFieldValue(accountEmail);
    else if (field === "username") {
      setUsernameInput(accountUsername);
      setUsernameAvailable(null);
      setUsernameChecking(false);
    }
    else setFieldValue("");
  };

  const cancelEditing = () => {
    setEditingField(null);
    setFieldValue("");
    setFieldValue2("");
    setCurrentPassword("");
    setAccountError("");
    setUsernameInput("");
    setUsernameAvailable(null);
    setUsernameChecking(false);
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkInTime: settings.checkInTime,
          checkOutTime: settings.checkOutTime,
          waterGoalMl: settings.waterGoalMl,
          nightRoutine: settings.nightRoutine,
        }),
      });
    } catch (error) {
      console.error("Error saving settings:", error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="dot-spinner">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="dot-spinner__dot" style={{ animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-18px)` }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-base text-white">
      <div className="max-w-md lg:max-w-2xl mx-auto px-4 lg:px-6 py-6 pb-32 space-y-6">
        {/* Header com voltar */}
        <div className="flex items-center gap-3 mb-2">
          <Link
            href="/settings"
            className="p-2 -ml-2 rounded-lg text-[#8A8F98] hover:text-white hover:bg-surface-elevated transition-colors"
            aria-label={t("back")}
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-xl font-bold">{title}</h1>
        </div>

        {/* Conta */}
        {show("conta") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-5">
            <User className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("account.title")}</h3>
          </div>

          {accountSuccess && (
            <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-green-500/10 border border-green-500/20">
              <Check className="w-4 h-4 text-green-500 shrink-0" />
              <span className="text-sm text-green-400">{accountSuccess}</span>
            </div>
          )}

          <div className="space-y-3">
            {/* Nome */}
            {editingField === "name" ? (
              <div className="p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated space-y-3">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.name")}</label>
                <input
                  type="text"
                  value={fieldValue}
                  onChange={(e) => setFieldValue(e.target.value)}
                  autoFocus
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                />
                {accountError && <p className="text-xs text-red-400">{accountError}</p>}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={cancelEditing} className="flex-1 gap-1" size="sm">
                    <X className="w-3.5 h-3.5" /> {tCommon("cancel")}
                  </Button>
                  <Button onClick={handleAccountSave} disabled={accountSaving || fieldValue.trim().length < 2} className="flex-1 gap-1" size="sm">
                    {accountSaving ? <DotSpinner size="xs" /> : <Check className="w-3.5 h-3.5" />}
                    {tCommon("save")}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => startEditing("name")}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <User className="w-4 h-4 text-zinc-500 shrink-0" />
                <div className="text-left flex-1 min-w-0">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("account.name")}</p>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate">{accountName || "—"}</p>
                </div>
                <Pencil className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            )}

            {/* Username */}
            {editingField === "username" ? (
              <div className="p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated space-y-3">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.username")}</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">@</span>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => {
                      const val = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
                      setUsernameInput(val);
                      setUsernameAvailable(null);
                      if (usernameCheckRef.current) clearTimeout(usernameCheckRef.current);
                      if (val.length >= 3 && val !== accountUsername) {
                        setUsernameChecking(true);
                        usernameCheckRef.current = setTimeout(async () => {
                          try {
                            const res = await fetch(`/api/username/check?username=${encodeURIComponent(val)}`);
                            const data = await res.json();
                            setUsernameAvailable(data.available);
                          } catch {
                            setUsernameAvailable(null);
                          } finally {
                            setUsernameChecking(false);
                          }
                        }, 500);
                      } else {
                        setUsernameChecking(false);
                      }
                    }}
                    autoFocus
                    maxLength={20}
                    placeholder={t("account.usernamePlaceholder")}
                    className="w-full pl-8 pr-10 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    {usernameChecking && <DotSpinner size="sm" className="text-zinc-400" />}
                    {!usernameChecking && usernameAvailable === true && <Check className="w-4 h-4 text-green-500" />}
                    {!usernameChecking && usernameAvailable === false && <X className="w-4 h-4 text-red-500" />}
                  </div>
                </div>
                <p className="text-xs text-zinc-500">{t("account.usernameHint")}</p>
                {accountError && <p className="text-xs text-red-400">{accountError}</p>}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={cancelEditing} className="flex-1 gap-1" size="sm">
                    <X className="w-3.5 h-3.5" /> {tCommon("cancel")}
                  </Button>
                  <Button
                    onClick={handleAccountSave}
                    disabled={accountSaving || usernameInput.length < 3 || usernameChecking || usernameAvailable === false || usernameInput === accountUsername}
                    className="flex-1 gap-1"
                    size="sm"
                  >
                    {accountSaving ? <DotSpinner size="xs" /> : <Check className="w-3.5 h-3.5" />}
                    {tCommon("save")}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => startEditing("username")}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <span className="w-4 h-4 text-zinc-500 shrink-0 text-sm font-bold text-center">@</span>
                <div className="text-left flex-1 min-w-0">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("account.username")}</p>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate">{accountUsername ? `@${accountUsername}` : t("account.setUsername")}</p>
                </div>
                <Pencil className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            )}

            {/* Email */}
            {editingField === "email" ? (
              <div className="p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated space-y-3">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.newEmail")}</label>
                <input
                  type="email"
                  value={fieldValue}
                  onChange={(e) => setFieldValue(e.target.value)}
                  autoFocus
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                />
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.currentPasswordConfirm")}</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={t("account.currentPasswordPlaceholder")}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                  />
                  <button type="button" onClick={() => setShowCurrentPw(!showCurrentPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400">
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {accountError && <p className="text-xs text-red-400">{accountError}</p>}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={cancelEditing} className="flex-1 gap-1" size="sm">
                    <X className="w-3.5 h-3.5" /> {tCommon("cancel")}
                  </Button>
                  <Button onClick={handleAccountSave} disabled={accountSaving || !fieldValue.includes("@") || !currentPassword} className="flex-1 gap-1" size="sm">
                    {accountSaving ? <DotSpinner size="xs" /> : <Check className="w-3.5 h-3.5" />}
                    {tCommon("save")}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => startEditing("email")}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <Mail className="w-4 h-4 text-zinc-500 shrink-0" />
                <div className="text-left flex-1 min-w-0">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("account.email")}</p>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate">{accountEmail || "—"}</p>
                </div>
                <Pencil className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            )}

            {/* Senha */}
            {editingField === "password" ? (
              <div className="p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated space-y-3">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.currentPassword")}</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoFocus
                    placeholder={t("account.currentPasswordPlaceholder")}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                  />
                  <button type="button" onClick={() => setShowCurrentPw(!showCurrentPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400">
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.newPassword")}</label>
                <div className="relative">
                  <input
                    type={showNewPw ? "text" : "password"}
                    value={fieldValue}
                    onChange={(e) => setFieldValue(e.target.value)}
                    placeholder={t("account.newPasswordPlaceholder")}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                  />
                  <button type="button" onClick={() => setShowNewPw(!showNewPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400">
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldValue && (
                  <div className="flex flex-wrap gap-2">
                    <span className={cn("text-xs px-2 py-0.5 rounded-full", fieldValue.length >= 8 ? "bg-green-500/20 text-green-400" : "bg-zinc-200 dark:bg-zinc-700 text-zinc-400")}>{t("account.reqChars")}</span>
                    <span className={cn("text-xs px-2 py-0.5 rounded-full", /[A-Z]/.test(fieldValue) ? "bg-green-500/20 text-green-400" : "bg-zinc-200 dark:bg-zinc-700 text-zinc-400")}>{t("account.reqUppercase")}</span>
                    <span className={cn("text-xs px-2 py-0.5 rounded-full", /[0-9]/.test(fieldValue) ? "bg-green-500/20 text-green-400" : "bg-zinc-200 dark:bg-zinc-700 text-zinc-400")}>{t("account.reqNumber")}</span>
                  </div>
                )}
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("account.confirmNewPassword")}</label>
                <input
                  type={showNewPw ? "text" : "password"}
                  value={fieldValue2}
                  onChange={(e) => setFieldValue2(e.target.value)}
                  placeholder={t("account.repeatNewPassword")}
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                />
                {fieldValue2 && fieldValue !== fieldValue2 && (
                  <p className="text-xs text-red-400">{t("account.passwordsDontMatch")}</p>
                )}
                {accountError && <p className="text-xs text-red-400">{accountError}</p>}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={cancelEditing} className="flex-1 gap-1" size="sm">
                    <X className="w-3.5 h-3.5" /> {tCommon("cancel")}
                  </Button>
                  <Button
                    onClick={handleAccountSave}
                    disabled={accountSaving || !currentPassword || fieldValue.length < 8 || !/[A-Z]/.test(fieldValue) || !/[0-9]/.test(fieldValue) || fieldValue !== fieldValue2}
                    className="flex-1 gap-1"
                    size="sm"
                  >
                    {accountSaving ? <DotSpinner size="xs" /> : <Check className="w-3.5 h-3.5" />}
                    {tCommon("save")}
                  </Button>
                </div>
                <a href="/reset-password" className="text-xs text-primary-500 hover:text-primary-400 font-medium text-center block mt-1">
                  {t("account.forgotPassword")}
                </a>
              </div>
            ) : (
              <button
                onClick={() => startEditing("password")}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <Lock className="w-4 h-4 text-zinc-500 shrink-0" />
                <div className="text-left flex-1 min-w-0">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("account.password")}</p>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">••••••••</p>
                </div>
                <Pencil className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            )}
          </div>
        </Card>
        )}

        {/* Privacidade */}
        {show("conta") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-5">
            <Globe className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("privacy.title")}</h3>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("privacy.privateProfile")}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {profilePublic
                  ? t("privacy.publicDescription")
                  : t("privacy.privateDescription")}
              </p>
            </div>
            <button
              onClick={async () => {
                const newVal = !profilePublic;
                setProfilePublic(newVal);
                await fetch("/api/profile", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ profilePublic: newVal }),
                });
              }}
              className={cn(
                "relative w-12 h-7 rounded-full transition-colors shrink-0",
                !profilePublic ? "bg-primary-500" : "bg-zinc-300 dark:bg-zinc-700"
              )}
            >
              <div className={cn(
                "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all",
                !profilePublic ? "left-5.5" : "left-0.5"
              )} />
            </button>
          </div>
        </Card>
        )}

        {/* Aparência */}
        {show("aparencia") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-5">
            <PaletteIcon className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("appearance.title")}
            </h3>
          </div>

          {/* Color mode toggle */}
          <div className="mb-6">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">{t("appearance.theme")}</p>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: "dark" as const, name: t("appearance.dark"), icon: Moon },
                { id: "light" as const, name: t("appearance.light"), icon: Sun },
              ]).map((m) => (
                <button
                  key={m.id}
                  onClick={(e) => {
                    if (colorMode !== m.id) toggleColorMode(e);
                  }}
                  className={cn(
                    "flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 transition-all",
                    colorMode === m.id
                      ? "border-primary-500 bg-primary-500/10"
                      : "border-transparent bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  )}
                >
                  <m.icon className={cn(
                    "w-4 h-4",
                    colorMode === m.id ? "text-primary-400" : "text-zinc-500 dark:text-zinc-400"
                  )} />
                  <span className={cn(
                    "text-sm font-medium",
                    colorMode === m.id ? "text-primary-400" : "text-zinc-700 dark:text-zinc-300"
                  )}>
                    {m.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Palette selector */}
          <div>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">{t("appearance.colorPalette")}</p>
            <div className="grid grid-cols-5 gap-2">
              {palettes.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPalette(p.id)}
                  className={cn(
                    "flex flex-col items-center gap-2 p-2.5 rounded-xl border-2 transition-all",
                    palette === p.id
                      ? "border-primary-500 bg-primary-500/10"
                      : "border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-full transition-transform",
                    p.color,
                    palette === p.id && "scale-110 ring-2 ring-offset-2 ring-offset-surface-card ring-white/30"
                  )} />
                  <span className="text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                    {p.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </Card>
        )}

        {/* Idioma */}
        {show("aparencia") && (
        <Card className="p-4">
          <LanguageSelector />
        </Card>
        )}

        {/* Voz do Assistente */}
        {show("aparencia") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Volume2 className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("voice.title")}
            </h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
            {t("voice.description")}
          </p>
          <div className="space-y-2">
            {voices.map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setTtsVoice(v.id);
                  localStorage.setItem("lumeon-tts-voice", v.id);
                }}
                className={cn(
                  "w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-all",
                  ttsVoice === v.id
                    ? "border-primary-500 bg-primary-500/10"
                    : "border-transparent bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800"
                )}
              >
                <div className="text-left">
                  <p className={cn(
                    "text-sm font-medium",
                    ttsVoice === v.id ? "text-primary-400" : "text-zinc-700 dark:text-zinc-300"
                  )}>
                    {v.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{v.desc}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    previewVoice(v.id);
                  }}
                  disabled={previewingVoice !== null}
                  className={cn(
                    "p-2 rounded-full transition-colors",
                    previewingVoice === v.id
                      ? "bg-primary-500/20 text-primary-400"
                      : "bg-zinc-200 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400 hover:text-primary-400"
                  )}
                >
                  {previewingVoice === v.id ? (
                    <DotSpinner size="sm" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                </button>
              </button>
            ))}
          </div>
        </Card>
        )}

        {/* Horários do Dia */}
        {show("dia") && (
        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            {t("day.title")}
          </h3>
          <div className="space-y-4">
            <Input
              label={t("day.checkInLabel")}
              type="time"
              value={settings?.checkInTime ?? "06:00"}
              onChange={(e) =>
                setSettings((prev) => prev && { ...prev, checkInTime: e.target.value })
              }
            />
            <Input
              label={t("day.checkOutLabel")}
              type="time"
              value={settings?.checkOutTime ?? "22:00"}
              onChange={(e) =>
                setSettings((prev) => prev && { ...prev, checkOutTime: e.target.value })
              }
            />
            {/* Night Routine Toggle */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
              <div className="flex-1 min-w-0 mr-3">
                <p className="text-sm font-medium text-zinc-100">{t("day.nightRoutine")}</p>
                <p className="text-xs text-zinc-400 mt-0.5">{t("day.nightRoutineDescription")}</p>
              </div>
              <button
                type="button"
                onClick={() => setSettings((prev) => prev && { ...prev, nightRoutine: !prev.nightRoutine })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0 ${
                  settings?.nightRoutine ? "bg-primary-500" : "bg-zinc-600"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    settings?.nightRoutine ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <Button onClick={handleSave} disabled={saving} className="w-full gap-2">
              <Save className="w-4 h-4" />
              {saving ? t("day.saving") : t("day.saveSchedule")}
            </Button>
          </div>
        </Card>
        )}

        {/* Sugestão de Padrão */}
        {show("dia") && patternSuggestion?.hasSuggestion && (
          <Card className="p-4 border-primary-500/30 bg-primary-900/10">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-5 h-5 text-primary-400" />
              <h3 className="font-semibold text-zinc-800 dark:text-zinc-100 text-sm">
                {t("day.patternDetected")}
              </h3>
            </div>
            <p className="text-xs text-zinc-400 mb-3">
              {t("day.patternText", {
                days: patternSuggestion.daysAnalyzed ?? 0,
                actualCheckIn: patternSuggestion.actual?.checkIn ?? "",
                actualCheckOut: patternSuggestion.actual?.checkOut ?? "",
                configuredCheckIn: patternSuggestion.configured?.checkIn ?? "",
                configuredCheckOut: patternSuggestion.configured?.checkOut ?? "",
              })}
            </p>
            <Button
              size="sm"
              className="w-full gap-2"
              onClick={async () => {
                const newCheckIn = patternSuggestion.suggestedCheckIn!;
                const newCheckOut = patternSuggestion.suggestedCheckOut!;
                setSettings((prev) => prev && { ...prev, checkInTime: newCheckIn, checkOutTime: newCheckOut });
                await fetch("/api/settings", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ checkInTime: newCheckIn, checkOutTime: newCheckOut }),
                });
                setPatternSuggestion(null);
              }}
            >
              <TrendingUp className="w-4 h-4" />
              {t("day.patternUpdate", {
                checkIn: patternSuggestion.suggestedCheckIn ?? "",
                checkOut: patternSuggestion.suggestedCheckOut ?? "",
              })}
            </Button>
          </Card>
        )}

        {/* Meta de Água */}
        {show("refeicoes") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Droplet className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("water.title")}
            </h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2 block">
                {t("water.dailyGoalLabel")}
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="0.5"
                  max="10"
                  step="0.5"
                  value={(settings?.waterGoalMl ?? 2500) / 1000}
                  onChange={(e) => {
                    const liters = parseFloat(e.target.value) || 2.5;
                    const ml = Math.round(liters * 1000);
                    setSettings((prev) => prev && { ...prev, waterGoalMl: ml });
                  }}
                  className="flex-1 px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <span className="text-sm text-zinc-500 font-medium">{t("water.unit")}</span>
              </div>
              <p className="text-xs text-zinc-500 mt-2">
                {t("water.recommended")}
              </p>
            </div>
            <Button onClick={handleSave} disabled={saving} className="w-full gap-2">
              <Save className="w-4 h-4" />
              {saving ? t("water.saving") : t("water.saveGoal")}
            </Button>
          </div>
        </Card>
        )}

        {/* Planejamento Alimentar */}
        {show("refeicoes") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("mealPlan.title")}
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-3">
            {mealPlanDismissed ? (
              <EyeOff className="w-4 h-4 text-zinc-500" />
            ) : (
              <Eye className="w-4 h-4 text-green-500" />
            )}
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {t("mealPlan.status")} <span className={mealPlanDismissed ? "text-zinc-500" : "text-green-500 font-medium"}>{mealPlanDismissed ? t("mealPlan.hidden") : t("mealPlan.active")}</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mb-4">
            {mealPlanDismissed
              ? t("mealPlan.hiddenDescription")
              : t("mealPlan.activeDescription")}
          </p>
          {mealPlanDismissed && (
            <Button
              onClick={() => {
                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mealPlanDismissed: false }) });
                setMealPlanDismissed(false);
                router.push("/meals");
              }}
              className="w-full gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {t("mealPlan.enable")}
            </Button>
          )}
        </Card>
        )}

        {/* Macros & Calorias */}
        {show("refeicoes") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Flame className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("macros.title")}
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-3">
            {macrosDismissed ? (
              <EyeOff className="w-4 h-4 text-zinc-500" />
            ) : (
              <Eye className="w-4 h-4 text-green-500" />
            )}
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {t("macros.status")} <span className={macrosDismissed ? "text-zinc-500" : "text-green-500 font-medium"}>{macrosDismissed ? t("macros.hidden") : t("macros.active")}</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mb-4">
            {macrosDismissed
              ? t("macros.hiddenDescription")
              : t("macros.activeDescription")}
          </p>
          {macrosDismissed && (
            <Button
              onClick={() => {
                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ macrosDismissed: false }) });
                setMacrosDismissed(false);
                router.push("/meals");
              }}
              className="w-full gap-2"
            >
              <Flame className="w-4 h-4" />
              {t("macros.enable")}
            </Button>
          )}

          {/* Manual macro goals */}
          <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <h4 className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">
              {t("macros.manualTitle")}
            </h4>
            <p className="text-xs text-zinc-500 mb-3">
              {t("macros.manualDescription")}
            </p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs text-zinc-500 mb-1 block">{t("macros.calories")}</label>
                <Input
                  type="number"
                  placeholder="2000"
                  value={macroCalories}
                  onChange={(e) => setMacroCalories(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500 mb-1 block">{t("macros.protein")}</label>
                <Input
                  type="number"
                  placeholder="150"
                  value={macroProtein}
                  onChange={(e) => setMacroProtein(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500 mb-1 block">{t("macros.carbs")}</label>
                <Input
                  type="number"
                  placeholder="250"
                  value={macroCarbs}
                  onChange={(e) => setMacroCarbs(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500 mb-1 block">{t("macros.fat")}</label>
                <Input
                  type="number"
                  placeholder="70"
                  value={macroFat}
                  onChange={(e) => setMacroFat(e.target.value)}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                disabled={macroSaving}
                onClick={async () => {
                  setMacroSaving(true);
                  const goals = {
                    calories: parseInt(macroCalories) || null,
                    protein: parseInt(macroProtein) || null,
                    carbs: parseInt(macroCarbs) || null,
                    fat: parseInt(macroFat) || null,
                  };
                  await fetch("/api/settings", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ macroGoals: goals }),
                  });
                  setMacroSaving(false);
                }}
                className="flex-1 gap-2"
                size="sm"
              >
                <Save className="w-3.5 h-3.5" />
                {macroSaving ? t("macros.saving") : t("macros.saveGoals")}
              </Button>
              {(macroCalories || macroProtein || macroCarbs || macroFat) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    setMacroCalories("");
                    setMacroProtein("");
                    setMacroCarbs("");
                    setMacroFat("");
                    await fetch("/api/settings", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ macroGoals: null }),
                    });
                  }}
                  className="gap-2"
                >
                  <X className="w-3.5 h-3.5" />
                  {t("macros.clear")}
                </Button>
              )}
            </div>
          </div>
        </Card>
        )}

        {/* Separar finanças PF / PJ */}
        {show("financas") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Landmark className="w-5 h-5 text-cyan-400" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("businessFinances.title")}
            </h3>
          </div>
          <p className="text-xs text-zinc-500 mb-3">
            {t("businessFinances.description")}
          </p>
          <div className="mb-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/40">
            <p className="mb-1.5 font-medium text-zinc-700 dark:text-zinc-300">
              {t("businessFinances.whenTitle")}
            </p>
            <ul className="space-y-1 text-zinc-500 dark:text-zinc-400">
              <li>{t("businessFinances.when1")}</li>
              <li>{t("businessFinances.when2")}</li>
              <li>{t("businessFinances.when3")}</li>
              <li className="pt-1">{t("businessFinances.when4")}</li>
            </ul>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-zinc-700 dark:text-zinc-300">
              {showBusinessFinances ? t("businessFinances.enabled") : t("businessFinances.disabled")}
            </span>
            <button
              onClick={async () => {
                const newVal = !showBusinessFinances;
                setShowBusinessFinances(newVal);
                await fetch("/api/settings", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ showBusinessFinances: newVal }),
                });
              }}
              className={cn(
                "relative w-12 h-7 rounded-full transition-colors",
                showBusinessFinances ? "bg-cyan-500" : "bg-zinc-300 dark:bg-zinc-700",
              )}
              aria-pressed={showBusinessFinances}
            >
              <span
                className={cn(
                  "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-md transition-all",
                  showBusinessFinances ? "left-[1.375rem]" : "left-0.5",
                )}
              />
            </button>
          </div>
        </Card>
        )}

        {/* Open Finance */}
        {show("financas") && (OPEN_FINANCE_ENABLED ? (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Landmark className="w-5 h-5 text-primary-500" />
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                {t("openFinance.title")}
              </h3>
            </div>
            <div className="flex items-center gap-2 mb-3">
              {openFinanceEnabled ? (
                <Eye className="w-4 h-4 text-green-500" />
              ) : (
                <EyeOff className="w-4 h-4 text-zinc-500" />
              )}
              <span className="text-sm text-zinc-600 dark:text-zinc-400">
                {t("openFinance.status")} <span className={openFinanceEnabled ? "text-green-500 font-medium" : "text-zinc-500"}>{openFinanceEnabled ? t("openFinance.active") : t("openFinance.disabled")}</span>
              </span>
            </div>
            <p className="text-xs text-zinc-500 mb-4">
              {openFinanceEnabled
                ? t("openFinance.activeDescription")
                : t("openFinance.disabledDescription")}
            </p>
            <Button
              onClick={() => {
                const newValue = !openFinanceEnabled;
                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ openFinanceEnabled: newValue }) });
                setOpenFinanceEnabled(newValue);
                if (newValue) router.push("/finance");
              }}
              variant={openFinanceEnabled ? "secondary" : "primary"}
              className="w-full gap-2"
            >
              <Landmark className="w-4 h-4" />
              {openFinanceEnabled ? t("openFinance.disable") : t("openFinance.enable")}
            </Button>
          </Card>
        ) : (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Landmark className="w-5 h-5 text-primary-500" />
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                {t("openFinance.title")}
              </h3>
              <span className="ml-auto text-[11px] uppercase tracking-wide text-violet-300/80 px-2 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/30">
                {t("openFinance.paused")}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              {t("openFinance.pausedDescription")}
            </p>
          </Card>
        ))}

        {/* Notificações WhatsApp */}
        {show("notificacoes") && (
        <>
        {/* Aviso de notificações pausadas — com botão para reativar */}
        {notifPausedReason && (
          <Card className="p-4 border-amber-500/40 bg-amber-500/5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <BellOff className="w-5 h-5 text-amber-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {t("notifications.pausedTitle")}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-3">
                  {notifPausedReason === "inactivity"
                    ? t("notifications.pausedInactivity")
                    : t("notifications.pausedUser")}
                </p>
                <Button
                  size="sm"
                  disabled={reactivating}
                  onClick={async () => {
                    setReactivating(true);
                    try {
                      await fetch("/api/notifications/reactivate", { method: "POST" });
                      setNotifPausedReason(null);
                    } finally {
                      setReactivating(false);
                    }
                  }}
                >
                  <Bell className="w-4 h-4 mr-1.5" />
                  {reactivating ? t("notifications.reactivating") : t("notifications.reactivate")}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Push do app — canal preferido (apps mobile registram device token) */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Bell className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("notifications.appTitle")}
            </h3>
          </div>
          <div className="flex items-center justify-between">
            <div className="pr-4">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("notifications.pushMobile")}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t("notifications.pushDescription")}
              </p>
            </div>
            <button
              onClick={() => {
                const newVal = !pushEnabled;
                setPushEnabled(newVal);
                fetch("/api/settings", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ pushEnabled: newVal }),
                });
              }}
              className={cn(
                "relative w-12 h-7 rounded-full transition-colors shrink-0",
                pushEnabled ? "bg-primary-500" : "bg-zinc-300 dark:bg-zinc-700"
              )}
            >
              <div className={cn(
                "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all",
                pushEnabled ? "left-5.5" : "left-0.5"
              )} />
            </button>
          </div>
        </Card>

        {/* WhatsApp — canal de fallback (web / sem app) */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <MessageSquare className="w-5 h-5 text-green-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              {t("notifications.whatsappTitle")}
            </h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
            {t("notifications.whatsappDescription")}
          </p>

          {/* Toggle master */}
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("notifications.receiveOnWhatsapp")}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t("notifications.receiveOnWhatsappDescription")}
              </p>
            </div>
            <button
              onClick={() => {
                const newVal = !wppOptIn;
                setWppOptIn(newVal);
                fetch("/api/settings", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ whatsappOptIn: newVal }),
                });
              }}
              disabled={!wppVerified}
              className={cn(
                "relative w-12 h-7 rounded-full transition-colors",
                wppOptIn && wppVerified ? "bg-green-500" : "bg-zinc-300 dark:bg-zinc-700",
                !wppVerified && "opacity-50 cursor-not-allowed"
              )}
            >
              <div className={cn(
                "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all",
                wppOptIn && wppVerified ? "left-5.5" : "left-0.5"
              )} />
            </button>
          </div>

          {/* Verificação de número */}
          {!wppVerified ? (
            <div className="space-y-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t("notifications.enterPhone")}
              </p>
              {wppVerifyStep === "idle" && (
                <>
                  <div className="relative flex gap-2">
                    {/* Country code selector */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setWppShowCountries(v => !v)}
                        className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-surface-elevated transition-colors whitespace-nowrap"
                      >
                        <span className="text-base leading-none">{COUNTRY_CODES.find(c => c.code === wppCountryCode)?.flag ?? "🌐"}</span>
                        <span className="text-zinc-500 dark:text-zinc-400">{wppCountryCode}</span>
                      </button>
                      {wppShowCountries && (
                        <div className="absolute top-full left-0 mt-1 z-50 bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-lg overflow-hidden min-w-[180px]">
                          {COUNTRY_CODES.map(c => (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => { setWppCountryCode(c.code); setWppShowCountries(false); }}
                              className={cn(
                                "w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-zinc-100 dark:hover:bg-surface-elevated transition-colors",
                                wppCountryCode === c.code && "bg-green-500/10 text-green-400"
                              )}
                            >
                              <span className="text-base">{c.flag}</span>
                              <span className="font-medium">{c.code}</span>
                              <span className="text-zinc-400 text-xs">{c.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {/* Local phone number */}
                    <input
                      type="tel"
                      inputMode="numeric"
                      placeholder={t("notifications.phonePlaceholder")}
                      value={wppLocalPhone}
                      onChange={(e) => setWppLocalPhone(e.target.value.replace(/\D/g, ""))}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
                    />
                  </div>
                  {wppError && <p className="text-xs text-red-400">{wppError}</p>}
                  <Button
                    onClick={async () => {
                      setWppError("");
                      setWppSending(true);
                      const fullPhone = wppCountryCode + wppLocalPhone.replace(/^0+/, "");
                      try {
                        const res = await fetch("/api/notifications/verify-phone", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ phone: fullPhone }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error);
                        setWppVerifyStep("sent");
                      } catch (err: unknown) {
                        setWppError(err instanceof Error ? err.message : t("notifications.sendCodeError"));
                      } finally {
                        setWppSending(false);
                      }
                    }}
                    disabled={wppSending || !wppLocalPhone}
                    className="w-full gap-2"
                  >
                    {wppSending ? <DotSpinner size="sm" /> : <Send className="w-4 h-4" />}
                    {wppSending ? t("notifications.sending") : t("notifications.sendCode")}
                  </Button>
                </>
              )}
              {wppVerifyStep === "sent" && (
                <>
                  <p className="text-xs text-green-400">{t("notifications.codeSent", { phone: `${wppCountryCode}${wppLocalPhone}` })}</p>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder={t("notifications.codePlaceholder")}
                    maxLength={6}
                    value={wppCode}
                    onChange={(e) => setWppCode(e.target.value.replace(/\D/g, ""))}
                    className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm text-center tracking-[0.5em] font-mono text-lg"
                  />
                  {wppError && <p className="text-xs text-red-400">{wppError}</p>}
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => { setWppVerifyStep("idle"); setWppCode(""); setWppError(""); }}
                      className="flex-1"
                    >
                      {t("notifications.back")}
                    </Button>
                    <Button
                      onClick={async () => {
                        setWppError("");
                        setWppSending(true);
                        try {
                          const res = await fetch("/api/notifications/confirm-phone", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ code: wppCode }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.error);
                          setWppVerified(true);
                          setWppOptIn(true);
                          setWppVerifyStep("idle");
                          setWppCode("");
                        } catch (err: unknown) {
                          setWppError(err instanceof Error ? err.message : t("notifications.confirmError"));
                        } finally {
                          setWppSending(false);
                        }
                      }}
                      disabled={wppSending || wppCode.length !== 6}
                      className="flex-1 gap-2"
                    >
                      {wppSending ? <DotSpinner size="sm" /> : <CheckCircle2 className="w-4 h-4" />}
                      {t("notifications.confirm")}
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {/* Número verificado */}
              <div className="flex items-center gap-2 mb-4 p-3 rounded-xl bg-green-500/10 border border-green-500/20">
                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                <span className="text-sm text-green-400 font-medium">{wppPhone}</span>
                <button
                  onClick={() => {
                    setWppVerified(false);
                    setWppOptIn(false);
                    setWppPhone("");
                    fetch("/api/settings", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ whatsappVerified: false, whatsappOptIn: false, whatsappPhone: null }),
                    });
                  }}
                  className="ml-auto flex items-center gap-1 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2 py-1 rounded-lg transition-colors border border-red-500/20 hover:border-red-500/40"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                  {t("notifications.disconnect")}
                </button>
              </div>
            </>
          )}
        </Card>

        {/* O que notificar — controla QUAIS notificações disparam, em qualquer canal (push ou WhatsApp) */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <ListChecks className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("notifications.whatToNotify")}</h3>
          </div>
          <div className="space-y-2">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2">{t("notifications.whatToNotifyDescription")}</p>
                  {([
                    { key: "notifAgendaMorning" as const, icon: Sunrise, label: t("notifications.agendaMorning"), desc: t("notifications.agendaMorningDesc") },
                    { key: "notifCheckIn" as const, icon: Clock, label: t("notifications.checkIn"), desc: t("notifications.checkInDesc") },
                    { key: "notifCheckOut" as const, icon: MoonStar, label: t("notifications.checkOut"), desc: t("notifications.checkOutDesc") },
                    { key: "notifHabitReminder" as const, icon: Bell, label: t("notifications.habitReminder"), desc: t("notifications.habitReminderDesc") },
                    { key: "notifMedicineReminder" as const, icon: Pill, label: t("notifications.medicineReminder"), desc: t("notifications.medicineReminderDesc") },
                    { key: "notifHabitIncomplete" as const, icon: CircleAlert, label: t("notifications.habitIncomplete"), desc: t("notifications.habitIncompleteDesc") },
                    { key: "notifReminderDue" as const, icon: AlertTriangle, label: t("notifications.reminderDue"), desc: t("notifications.reminderDueDesc") },
                    { key: "notifDailySummary" as const, icon: ListChecks, label: t("notifications.dailySummary"), desc: t("notifications.dailySummaryDesc") },
                  ] as const).map(({ key, icon: Icon, label, desc }) => (
                    <button
                      key={key}
                      onClick={() => {
                        const newToggles = { ...notifToggles, [key]: !notifToggles[key] };
                        setNotifToggles(newToggles);
                        fetch("/api/settings", {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ [key]: newToggles[key] }),
                        });
                      }}
                      className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Icon className={cn("w-4 h-4 shrink-0", notifToggles[key] ? "text-green-500" : "text-zinc-500")} />
                      <div className="text-left flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{label}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{desc}</p>
                      </div>
                      <div className={cn(
                        "w-10 h-6 rounded-full transition-colors shrink-0",
                        notifToggles[key] ? "bg-green-500" : "bg-zinc-300 dark:bg-zinc-700"
                      )}>
                        <div className={cn(
                          "w-5 h-5 rounded-full bg-white shadow mt-0.5 transition-all",
                          notifToggles[key] ? "ml-4.5" : "ml-0.5"
                        )} />
                      </div>
                    </button>
                  ))}

                  {/* Follow-up de Remédio com sub-opções */}
                  <div className="rounded-xl bg-zinc-100 dark:bg-surface-elevated overflow-hidden">
                    <button
                      onClick={() => {
                        const newVal = !notifToggles.notifMedicineFollowup;
                        const newToggles = { ...notifToggles, notifMedicineFollowup: newVal };
                        setNotifToggles(newToggles);
                        fetch("/api/settings", {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ notifMedicineFollowup: newVal }),
                        });
                      }}
                      className="w-full flex items-center gap-3 p-3 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <BellRing className={cn("w-4 h-4 shrink-0", notifToggles.notifMedicineFollowup ? "text-green-500" : "text-zinc-500")} />
                      <div className="text-left flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("notifications.medicineFollowup")}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("notifications.medicineFollowupDesc")}</p>
                      </div>
                      <div className={cn(
                        "w-10 h-6 rounded-full transition-colors shrink-0",
                        notifToggles.notifMedicineFollowup ? "bg-green-500" : "bg-zinc-300 dark:bg-zinc-700"
                      )}>
                        <div className={cn(
                          "w-5 h-5 rounded-full bg-white shadow mt-0.5 transition-all",
                          notifToggles.notifMedicineFollowup ? "ml-4.5" : "ml-0.5"
                        )} />
                      </div>
                    </button>
                    {notifToggles.notifMedicineFollowup && (
                      <div className="px-3 pb-3 pt-1 border-t border-zinc-200 dark:border-zinc-700 space-y-1">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2">{t("notifications.afterScheduleLabel")}</p>
                        {([
                          { key: "notifMedicineFollowup30" as const, label: t("notifications.followup30") },
                          { key: "notifMedicineFollowup60" as const, label: t("notifications.followup60") },
                          { key: "notifMedicineFollowup90" as const, label: t("notifications.followup90") },
                        ]).map(({ key, label }) => (
                          <button
                            key={key}
                            onClick={() => {
                              const newVal = !notifToggles[key];
                              const updated = { ...notifToggles, [key]: newVal };
                              if (!updated.notifMedicineFollowup30 && !updated.notifMedicineFollowup60 && !updated.notifMedicineFollowup90) {
                                updated.notifMedicineFollowup = false;
                                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notifMedicineFollowup: false }) });
                              }
                              setNotifToggles(updated);
                              fetch("/api/settings", {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ [key]: newVal }),
                              });
                            }}
                            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                          >
                            <div className={cn(
                              "w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors",
                              notifToggles[key] ? "bg-green-500 border-green-500" : "border-zinc-400 dark:border-zinc-600"
                            )}>
                              {notifToggles[key] && <div className="w-2 h-2 bg-white rounded-sm" />}
                            </div>
                            <span className="text-sm text-zinc-600 dark:text-zinc-400">{label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lembrete de Eventos com sub-opções */}
                  <div className="rounded-xl bg-zinc-100 dark:bg-surface-elevated overflow-hidden">
                    <button
                      onClick={() => {
                        const newVal = !notifToggles.notifEventReminder;
                        const newToggles = { ...notifToggles, notifEventReminder: newVal };
                        setNotifToggles(newToggles);
                        fetch("/api/settings", {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ notifEventReminder: newVal }),
                        });
                      }}
                      className="w-full flex items-center gap-3 p-3 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <CalendarDays className={cn("w-4 h-4 shrink-0", notifToggles.notifEventReminder ? "text-green-500" : "text-zinc-500")} />
                      <div className="text-left flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("notifications.eventReminder")}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("notifications.eventReminderDesc")}</p>
                      </div>
                      <div className={cn(
                        "w-10 h-6 rounded-full transition-colors shrink-0",
                        notifToggles.notifEventReminder ? "bg-green-500" : "bg-zinc-300 dark:bg-zinc-700"
                      )}>
                        <div className={cn(
                          "w-5 h-5 rounded-full bg-white shadow mt-0.5 transition-all",
                          notifToggles.notifEventReminder ? "ml-4.5" : "ml-0.5"
                        )} />
                      </div>
                    </button>
                    {notifToggles.notifEventReminder && (
                      <div className="px-3 pb-3 pt-1 border-t border-zinc-200 dark:border-zinc-700 space-y-1">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2">{t("notifications.beforeEventLabel")}</p>
                        {([
                          { key: "notifEventReminder30" as const, label: t("notifications.event30") },
                          { key: "notifEventReminder60" as const, label: t("notifications.event60") },
                          { key: "notifEventReminder120" as const, label: t("notifications.event120") },
                        ]).map(({ key, label }) => (
                          <button
                            key={key}
                            onClick={() => {
                              const newVal = !notifToggles[key];
                              const updated = { ...notifToggles, [key]: newVal };
                              // Se todos os 3 desligados, desliga a categoria também
                              if (!updated.notifEventReminder30 && !updated.notifEventReminder60 && !updated.notifEventReminder120) {
                                updated.notifEventReminder = false;
                                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notifEventReminder: false }) });
                              }
                              setNotifToggles(updated);
                              fetch("/api/settings", {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ [key]: newVal }),
                              });
                            }}
                            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                          >
                            <div className={cn(
                              "w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors",
                              notifToggles[key] ? "bg-green-500 border-green-500" : "border-zinc-400 dark:border-zinc-600"
                            )}>
                              {notifToggles[key] && <div className="w-2 h-2 bg-white rounded-sm" />}
                            </div>
                            <span className="text-sm text-zinc-600 dark:text-zinc-400">{label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Horário de silêncio */}
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 mt-3">
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t("notifications.quietHours")}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">{t("notifications.quietHoursDescription")}</p>
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="text-xs text-zinc-500 mb-1 block">{t("notifications.from")}</label>
                        <input
                          type="time"
                          value={quietStart}
                          onChange={(e) => {
                            setQuietStart(e.target.value);
                            fetch("/api/settings", {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ notifQuietStart: e.target.value }),
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-xs text-zinc-500 mb-1 block">{t("notifications.to")}</label>
                        <input
                          type="time"
                          value={quietEnd}
                          onChange={(e) => {
                            setQuietEnd(e.target.value);
                            fetch("/api/settings", {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ notifQuietEnd: e.target.value }),
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Botão de teste — dispara nos dois canais (mode 'both' no backend) */}
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      setWppSending(true);
                      setTestResult(null);
                      setTestError("");
                      try {
                        const res = await fetch("/api/notifications/test", { method: "POST" });
                        const data = await res.json();
                        if (!res.ok) {
                          setTestError(data.error || t("notifications.testError"));
                        } else {
                          setTestResult({ push: !!data.pushSent, whatsapp: !!data.whatsappSent });
                        }
                      } catch {
                        setTestError(t("notifications.testError"));
                      }
                      setWppSending(false);
                    }}
                    disabled={wppSending}
                    className="w-full gap-2 mt-3"
                  >
                    {wppSending ? <DotSpinner size="sm" /> : <Send className="w-4 h-4" />}
                    {t("notifications.sendTest")}
                  </Button>
                  {testResult && (
                    <p className="text-xs text-center mt-2 text-green-400">
                      {testResult.push && testResult.whatsapp
                        ? t("notifications.testSentPushAndWhatsapp")
                        : testResult.push
                        ? t("notifications.testSentPush")
                        : testResult.whatsapp
                        ? t("notifications.testSentWhatsapp")
                        : ""}
                    </p>
                  )}
                  {testError && (
                    <p className="text-xs text-center mt-2 text-red-400">{testError}</p>
                  )}
                </div>
        </Card>
        </>
        )}

        {/* Stats */}
        {show("sobre") && (
        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            {t("stats.title")}
          </h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-purple-600">{stats?.totalXp ?? 0}</p>
              <p className="text-xs text-zinc-500">{t("stats.totalXp")}</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-yellow-600">{stats?.totalCoins ?? 0}</p>
              <p className="text-xs text-zinc-500">{t("stats.coins")}</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-orange-600">{stats?.globalStreak ?? 0}</p>
              <p className="text-xs text-zinc-500">{t("stats.bestStreak")}</p>
            </div>
          </div>
        </Card>
        )}

        {/* Plano / Assinatura */}
        {show("conta") && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("plan.title")}</h3>
          </div>

          {planData?.planStatus === "trialing" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                <div>
                  <p className="text-sm font-medium text-primary-400">
                    {t("plan.trialTitle")}
                  </p>
                  {planData.planExpiresAt && (
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {t("plan.expiresOn", { date: new Date(planData.planExpiresAt).toLocaleDateString(locale) })}
                    </p>
                  )}
                </div>
                <span className="text-xs px-2 py-1 rounded-full bg-primary-500/20 text-primary-400 font-medium">{t("plan.trialBadge")}</span>
              </div>
              <Button
                size="sm"
                className="w-full"
                onClick={() => router.push("/assinatura")}
              >
                {t("plan.upgrade")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="w-full gap-2"
                disabled={portalLoading}
                onClick={async () => {
                  setPortalLoading(true);
                  try {
                    const res = await fetch("/api/stripe/portal", { method: "POST" });
                    const data = await res.json();
                    if (data.url) window.location.href = data.url;
                  } catch {} finally { setPortalLoading(false); }
                }}
              >
                {portalLoading ? <DotSpinner size="xs" /> : <ExternalLink className="w-4 h-4" />}
                {t("plan.cancelSubscription")}
              </Button>
            </div>
          ) : planData?.planStatus === "active" && planData.plan ? (
            <div className="space-y-3">
              <div className={`flex items-center justify-between p-3 rounded-xl border ${planData.canceledRenewal ? "bg-amber-500/10 border-amber-500/20" : "bg-green-500/10 border-green-500/20"}`}>
                <div>
                  <p className={`text-sm font-medium ${planData.canceledRenewal ? "text-amber-400" : "text-green-400"}`}>
                    {planData.plan === "monthly" ? t("plan.proMonthly") : planData.plan === "quarterly" ? t("plan.proQuarterly") : t("plan.proAnnual")}
                  </p>
                  {planData.planExpiresAt && (
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {planData.canceledRenewal
                        ? t("plan.renewalCanceled", { date: new Date(planData.planExpiresAt).toLocaleDateString(locale) })
                        : t("plan.renewsOn", { date: new Date(planData.planExpiresAt).toLocaleDateString(locale) })}
                    </p>
                  )}
                </div>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${planData.canceledRenewal ? "bg-amber-500/20 text-amber-400" : "bg-green-500/20 text-green-400"}`}>
                  {planData.canceledRenewal ? t("plan.canceledBadge") : t("plan.activeBadge")}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="w-full gap-2"
                disabled={portalLoading}
                onClick={async () => {
                  setPortalLoading(true);
                  try {
                    const res = await fetch("/api/stripe/portal", { method: "POST" });
                    const data = await res.json();
                    if (data.url) window.location.href = data.url;
                  } catch {} finally { setPortalLoading(false); }
                }}
              >
                {portalLoading ? <DotSpinner size="xs" /> : <ExternalLink className="w-4 h-4" />}
                {t("plan.manageSubscription")}
              </Button>
            </div>
          ) : planData?.planStatus === "past_due" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
                <div>
                  <p className="text-sm font-medium text-yellow-400">{t("plan.paymentPending")}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">{t("plan.paymentPendingDescription")}</p>
                </div>
                <span className="text-xs px-2 py-1 rounded-full bg-yellow-500/20 text-yellow-400 font-medium">{t("plan.pendingBadge")}</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="w-full gap-2"
                disabled={portalLoading}
                onClick={async () => {
                  setPortalLoading(true);
                  try {
                    const res = await fetch("/api/stripe/portal", { method: "POST" });
                    const data = await res.json();
                    if (data.url) window.location.href = data.url;
                  } catch {} finally { setPortalLoading(false); }
                }}
              >
                {portalLoading ? <DotSpinner size="xs" /> : <ExternalLink className="w-4 h-4" />}
                {t("plan.updatePayment")}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {planData?.planStatus === "canceled" ? t("plan.subscriptionCanceled") : t("plan.noActivePlan")}
                </p>
              </div>
              <Button
                size="sm"
                className="w-full"
                onClick={() => router.push("/lp12#pricing")}
              >
                {t("plan.subscribePro")}
              </Button>
            </div>
          )}
        </Card>
        )}

        {/* About */}
        {show("sobre") && (
        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
            {t("about.title")}
          </h3>
          <p className="text-sm text-zinc-500">
            {t("about.description")}
          </p>
          <p className="text-xs text-zinc-400 mt-2">{t("about.version", { version: "1.0.0" })}</p>
        </Card>
        )}

        {/* Bug Report */}
        {show("sobre") && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center flex-shrink-0">
                <Bug className="w-4 h-4 text-orange-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-zinc-100">{t("bugReport.title")}</p>
                <p className="text-xs text-zinc-400">{t("bugReport.description")}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => setBugReportOpen(true)} className="gap-1.5 text-orange-400 border-orange-500/30 hover:bg-orange-500/10">
              <Bug className="w-3.5 h-3.5" />
              {t("bugReport.button")}
            </Button>
          </div>
        </Card>
        )}
        {show("sobre") && (
          <BugReportModal isOpen={bugReportOpen} onClose={() => setBugReportOpen(false)} />
        )}

        {/* Importar dados */}
        {show("sobre") && (
        <Card className="p-6 mt-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">{t("import.title")}</h3>
              <p className="text-xs text-zinc-500 mt-1">{t("import.description")}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)} className="gap-1.5 text-primary-400 border-primary-500/30 hover:bg-primary-500/10">
              <Upload className="w-3.5 h-3.5" />
              {t("import.button")}
            </Button>
          </div>
        </Card>
        )}
        {show("sobre") && (
          <ImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />
        )}
      </div>
    </div>
  );
}

