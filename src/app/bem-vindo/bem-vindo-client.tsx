"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { signIn } from "next-auth/react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { fbq, PLAN_PRICES } from "@/components/analytics/facebook-pixel";
import { getUtmCookie } from "@/lib/utm";
import {
  Eye, EyeOff, ArrowRight, ArrowLeft, Check, MessageCircle, Sparkles,
  Pencil, Send, Lock, Palette, Smartphone, Plus,
} from "lucide-react";
import {
  ALL_MODULE_IDS,
  MODULES,
  PROFILES,
  PROFILE_ORDER,
  getModulesForProfile,
  type ModuleId,
  type ProfileId,
} from "@/lib/modules";
import { useTheme, type Palette as PaletteId } from "@/contexts/theme-context";

/* ------------------------------------------------------------------ */
/*  APP STORE                                                          */
/* ------------------------------------------------------------------ */
const APP_STORE_URL = "https://apps.apple.com/app/id6764142153";

/* ------------------------------------------------------------------ */
/*  COUNTRY CODES                                                      */
/* ------------------------------------------------------------------ */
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

/* ------------------------------------------------------------------ */
/*  TYPES                                                              */
/* ------------------------------------------------------------------ */
type Step = "account" | "profile" | "modules" | "whatsapp" | "tema" | "done";

type UserInfo = {
  userId: string;
  email: string;
  name: string;
  onboardingCompleted: boolean;
};

type PaletteOption = {
  id: PaletteId;
  labelKey: "violet" | "blue" | "green" | "rose" | "amber";
  swatchClass: string;
  swatchHex: string;
};

const PALETTE_OPTIONS: PaletteOption[] = [
  { id: "violet", labelKey: "violet", swatchClass: "bg-violet-500",  swatchHex: "#8B5CF6" },
  { id: "blue",   labelKey: "blue",   swatchClass: "bg-blue-500",    swatchHex: "#3B82F6" },
  { id: "green",  labelKey: "green",  swatchClass: "bg-emerald-500", swatchHex: "#10B981" },
  { id: "rose",   labelKey: "rose",   swatchClass: "bg-rose-500",    swatchHex: "#F43F5E" },
  { id: "amber",  labelKey: "amber",  swatchClass: "bg-amber-500",   swatchHex: "#F59E0B" },
];

/* FEATURES legado removido — agora usamos PROFILES + MODULES de @/lib/modules */

/* ------------------------------------------------------------------ */
/*  PROGRESS BAR                                                       */
/* ------------------------------------------------------------------ */
function ProgressBar({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex gap-1.5 w-full max-w-xs mx-auto">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "h-1 flex-1 rounded-full transition-all duration-500",
            i < current ? "bg-primary-500" : i === current ? "bg-primary-500/50" : "bg-slate-700/50",
          )}
        />
      ))}
    </div>
  );
}

/* ================================================================== */
/*  MAIN PAGE                                                          */
/* ================================================================== */
export default function BemVindoClient({ initialLocale }: { initialLocale?: string }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useTranslations("onboarding");
  const tCommon = useTranslations("common");
  const tMod = useTranslations("modules");
  const sessionId = searchParams.get("session_id");

  // Persiste o idioma resolvido no servidor (via metadata da sessão Stripe)
  // como cookie, para que o restante da jornada — e devices/abas futuras —
  // continuem no idioma certo mesmo sem o cookie original da LP. Só grava se
  // ainda não houver cookie de locale (não sobrescreve escolha existente).
  useEffect(() => {
    if (!initialLocale || typeof document === "undefined") return;
    try {
      const hasCookie = document.cookie
        .split("; ")
        .some((c) => c.startsWith("lumeon-locale="));
      if (!hasCookie) {
        document.cookie = `lumeon-locale=${initialLocale}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {
      /* cookie indisponível — provedor aninhado já garante o render correto */
    }
  }, [initialLocale]);

  // Global state
  const [step, setStep] = useState<Step>("account");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  // Plataforma do dispositivo (detectada no client) p/ adaptar a dica de app na
  // tela final: iOS → App Store; Android → "em breve na Play Store" + como
  // adicionar à tela inicial; desktop → mostra as duas opções.
  const [platform, setPlatform] = useState<"ios" | "android" | "other">("other");
  useEffect(() => {
    const ua = (navigator.userAgent || "").toLowerCase();
    if (/iphone|ipad|ipod/.test(ua) || (/(macintosh)/.test(ua) && "ontouchend" in document)) {
      setPlatform("ios");
    } else if (/android/.test(ua)) {
      setPlatform("android");
    } else {
      setPlatform("other");
    }
  }, []);

  // Step 1: Account
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accountSaving, setAccountSaving] = useState(false);

  // Step 2: Profile + Modules
  const [selectedProfile, setSelectedProfile] = useState<ProfileId | null>(null);
  const [selectedFeatures, setSelectedFeatures] = useState<ModuleId[]>([]);

  // Step 3: WhatsApp
  const [wppPhone, setWppPhone] = useState("");
  const [wppCountryCode, setWppCountryCode] = useState("+55");
  const [wppShowCountries, setWppShowCountries] = useState(false);
  const [wppStep, setWppStep] = useState<"input" | "verify" | "done" | "notifications">("input");
  const [wppCode, setWppCode] = useState("");
  const [wppSending, setWppSending] = useState(false);
  const [wppError, setWppError] = useState("");

  // Step 3b: Notification preferences (shown after WhatsApp verified)
  const [notifCheckIn, setNotifCheckIn] = useState(true);
  const [notifCheckOut, setNotifCheckOut] = useState(true);
  const [notifHabitReminder, setNotifHabitReminder] = useState(true);
  const [notifStreakRisk, setNotifStreakRisk] = useState(true);
  const [notifDailySummary, setNotifDailySummary] = useState(true);
  const [notifSaving, setNotifSaving] = useState(false);

  // Step 4: Tema (paleta + modo)
  const { palette, setPalette } = useTheme();
  const handleSelectPalette = useCallback(
    (p: PaletteId) => setPalette(p),
    [setPalette],
  );

  // Initialize
  useEffect(() => {
    if (!sessionId) {
      // Check if already logged in
      fetch("/api/stripe/status")
        .then((r) => {
          if (r.status === 401) {
            router.replace("/login");
            return null;
          }
          return r.json();
        })
        .then((data) => {
          if (data) {
            setIsLoggedIn(true);
            // Already logged in — skip account step
            fetch("/api/profile").then(r => r.json()).then(profile => {
              setUserInfo({ userId: "", email: profile.email, name: profile.name || "", onboardingCompleted: false });
              setName(profile.name || "");
              setEmail(profile.email);
              setStep("profile");
              setLoading(false);
            });
          }
        })
        .catch(() => router.replace("/login"));
      return;
    }

    // Has session_id — init from Stripe
    const utm = getUtmCookie();
    fetch("/api/onboarding/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, utm }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else if (data.onboardingCompleted) {
          router.replace("/login?checkout=success");
          return;
        } else {
          setUserInfo(data);
          setName(data.name || "");
          setEmail(data.email);
          // FB Pixel: dispara StartTrial para trial gratuito, Purchase para pagamento direto
          if (!sessionStorage.getItem("fb_purchase_fired")) {
            sessionStorage.setItem("fb_purchase_fired", "1");
            const plan = sessionStorage.getItem("fb_plan") ?? "monthly";
            const isTrial = sessionStorage.getItem("fb_is_trial") === "1";
            // Moeda/valor reais vindos da sessão Stripe (BRL, USD ou Adaptive Pricing);
            // fallback p/ o preço de tabela em BRL caso a API não os retorne.
            const fbCurrency = data.currency ?? "BRL";
            if (isTrial) {
              // Trial gratuito → StartTrial (value=0, predicted_ltv=valor recorrente real)
              fbq("track", "StartTrial", {
                value: 0,
                currency: fbCurrency,
                predicted_ltv: data.recurringAmount ?? PLAN_PRICES[plan] ?? 29.9,
                content_name: `Lumeon Pro - ${plan} (Trial)`,
                content_type: "product",
              }, { eventID: `trial_${sessionId}` });
            } else {
              // Pagamento direto → Purchase (valor efetivamente cobrado)
              fbq("track", "Purchase", {
                value: data.amountTotal ?? PLAN_PRICES[plan] ?? 29.9,
                currency: fbCurrency,
                content_name: `Lumeon Pro - ${plan}`,
                content_type: "product",
              }, { eventID: `purchase_${sessionId}` });
            }
            // LP Analytics: checkout_complete
            const lpSessionId = localStorage.getItem("lp_session_id");
            if (lpSessionId) {
              fetch("/api/analytics/lp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  sessionId: lpSessionId,
                  events: [{ event: "checkout_complete", page: "lp12", value: { plan, price: PLAN_PRICES[plan] ?? 49.9 } }],
                }),
                keepalive: true,
              }).catch(() => {});
            }
          }
        }
      })
      .catch(() => setError(t("account.errorLoadData")))
      .finally(() => setLoading(false));
  }, [sessionId, router, t]);

  // Step 1: Save account
  const handleAccountSave = useCallback(async () => {
    setError("");

    if (!name.trim()) {
      setError(t("account.errorName"));
      return;
    }
    if (password.length < 8) {
      setError(t("account.errorPasswordLength"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("account.errorPasswordMatch"));
      return;
    }

    setAccountSaving(true);
    try {
      const res = await fetch("/api/onboarding/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          password,
          name: name.trim(),
          email: editingEmail ? newEmail.trim() : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t("account.errorSaveAccount"));
        return;
      }

      // Auto-login
      const finalEmail = data.email || email;
      const signInResult = await signIn("credentials", {
        email: finalEmail,
        password,
        redirect: false,
      });

      if (signInResult?.error) {
        setError(t("account.errorAccountCreated"));
        router.replace("/login");
        return;
      }

      setIsLoggedIn(true);
      setEmail(finalEmail);
      setStep("profile");
    } catch {
      setError(t("account.errorSaveRetry"));
    } finally {
      setAccountSaving(false);
    }
  }, [sessionId, name, password, confirmPassword, editingEmail, newEmail, email, router, t]);

  // Step 2a: Profile selection
  const handleProfileSelect = useCallback((profileId: ProfileId) => {
    setSelectedProfile(profileId);
    setSelectedFeatures(getModulesForProfile(profileId));
    setStep("modules");
  }, []);

  // Step 2b: Modules confirmation/customization
  const handleModulesBack = useCallback(() => {
    setStep("profile");
  }, []);

  const handleModulesContinue = useCallback(() => {
    setStep("whatsapp");
  }, []);

  const toggleModule = useCallback((moduleId: ModuleId) => {
    if (MODULES[moduleId].alwaysOn) return; // habitos e quarto não podem ser desativados
    setSelectedFeatures((prev) =>
      prev.includes(moduleId)
        ? prev.filter((id) => id !== moduleId)
        : [...prev, moduleId],
    );
  }, []);

  // Step 3: WhatsApp
  const handleSendCode = useCallback(async () => {
    if (!wppPhone.trim()) return;
    setWppSending(true);
    setWppError("");
    const fullPhone = wppCountryCode + wppPhone.replace(/^0+/, "");
    try {
      const res = await fetch("/api/notifications/verify-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: fullPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWppError(data.error || t("whatsapp.errorSendCode"));
        return;
      }
      setWppStep("verify");
    } catch {
      setWppError(t("whatsapp.errorSendCode"));
    } finally {
      setWppSending(false);
    }
  }, [wppPhone, wppCountryCode, t]);

  const handleVerifyCode = useCallback(async () => {
    setWppSending(true);
    setWppError("");
    try {
      const res = await fetch("/api/notifications/confirm-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: wppCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWppError(data.error || t("whatsapp.errorVerify"));
        return;
      }
      setWppStep("done");
    } catch {
      setWppError(t("whatsapp.errorVerifyCode"));
    } finally {
      setWppSending(false);
    }
  }, [wppCode, t]);

  const handleWhatsAppNext = useCallback(() => {
    setStep("tema");
  }, []);

  const handleTemaNext = useCallback(() => {
    setStep("done");
  }, []);

  const handleSaveNotifications = useCallback(async () => {
    setNotifSaving(true);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notifCheckIn,
          notifCheckOut,
          notifHabitReminder,
          notifStreakRisk,
          notifDailySummary,
        }),
      });
    } catch {
      // não bloqueia o fluxo
    } finally {
      setNotifSaving(false);
      handleWhatsAppNext();
    }
  }, [notifCheckIn, notifCheckOut, notifHabitReminder, notifStreakRisk, notifDailySummary, handleWhatsAppNext]);

  // Finish onboarding
  const [finishLoading, setFinishLoading] = useState(false);
  const handleFinish = useCallback(async () => {
    setFinishLoading(true);
    try {
      const prefsRes = await fetch("/api/onboarding/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: selectedProfile,
          modules: selectedFeatures,
        }),
      });
      if (!prefsRes.ok) {
        // 401 = sessão perdida. Manda pro login pra recuperar (NÃO pra LP).
        if (prefsRes.status === 401) {
          window.location.href = "/login?reason=session_lost&next=/dash";
          return;
        }
        throw new Error(t("errors.savePreferences"));
      }

      // Força o JWT cookie a ser atualizado com onboardingCompleted=true.
      // O JWT callback Node.js re-lê o DB e seta o novo cookie na resposta.
      // Sem isso, o middleware (Edge) ainda vê o valor cacheado = false → loop.
      const sessionRes = await fetch("/api/auth/session");
      if (sessionRes.ok) {
        const sessionData = await sessionRes.json().catch(() => null);
        // Se não há user na sessão (cookie inválido / expirado), manda pro login.
        if (!sessionData?.user) {
          window.location.href = "/login?reason=session_lost&next=/dash";
          return;
        }
      }
    } catch (err) {
      // Falha não-401 (rede, server error) — log e tenta seguir mesmo assim.
      // Caso /dash detecte sessão inválida, o redirect lá vai pra /login (não LP).
      console.error("[onboarding/handleFinish] erro:", err);
    }
    window.location.href = "/dash";
  }, [selectedProfile, selectedFeatures, t]);

  // Step index for progress bar
  // With session_id (not logged in): account(0) → profile(1) → modules(2) → whatsapp(3) → tema(4) → done(5) = 6 steps
  // Without session_id (logged in):  profile(0) → modules(1) → whatsapp(2) → tema(3) → done(4) = 5 steps
  const hasAccountStep = !!(sessionId && !isLoggedIn);

  const stepIndex = (() => {
    if (hasAccountStep) {
      switch (step) {
        case "account": return 0;
        case "profile": return 1;
        case "modules": return 2;
        case "whatsapp": return 3;
        case "tema": return 4;
        case "done": return 5;
      }
    } else {
      switch (step) {
        case "account": return 0;
        case "profile": return 0;
        case "modules": return 1;
        case "whatsapp": return 2;
        case "tema": return 3;
        case "done": return 4;
      }
    }
  })();

  const totalSteps = hasAccountStep ? 6 : 5;

  // Loading
  if (loading) {
    return (
      <div className="min-h-screen bg-surface-base flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-base text-white">
      <div className="max-w-lg mx-auto px-4 py-8">
        {/* Logo */}
        <div className="text-center mb-6">
          <Image src="/logo-lumeon.png" alt="Lumeon" width={400} height={80} className="h-7 w-auto mx-auto mb-6 opacity-70" />
          <ProgressBar current={stepIndex} total={totalSteps} />
        </div>

        {/* ============================================ */}
        {/*  STEP 1: ACCOUNT                             */}
        {/* ============================================ */}
        {step === "account" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold mb-2">{t("account.title")}</h1>
              <p className="text-sm text-[#8A8F98]">{t("account.subtitle")}</p>
            </div>

            <div className="space-y-4">
              {/* Email */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">{t("account.emailLabel")}</label>
                {!editingEmail ? (
                  <div className="flex items-center gap-2">
                    <div className="flex-1 px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm text-[#8A8F98]">
                      {email}
                    </div>
                    <button
                      onClick={() => { setEditingEmail(true); setNewEmail(email); }}
                      className="px-3 py-3 rounded-xl border border-slate-700/60 hover:border-primary-500/40 transition-colors"
                    >
                      <Pencil size={14} className="text-[#8A8F98]" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder={t("account.emailPlaceholder")}
                      className="w-full px-4 py-3 rounded-xl bg-surface-card border border-primary-500/40 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => setEditingEmail(false)}
                        className="text-xs text-[#8A8F98] hover:text-white"
                      >
                        {tCommon("cancel")}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Name */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">{t("account.nameLabel")}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("account.namePlaceholder")}
                  className="w-full px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {/* Password */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">{t("account.passwordLabel")}</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("account.passwordPlaceholder")}
                    className="w-full px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8F98] hover:text-white"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">{t("account.confirmPasswordLabel")}</label>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t("account.confirmPasswordPlaceholder")}
                  className="w-full px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {error && (
                <p className="text-sm text-red-400 text-center">{error}</p>
              )}

              <button
                onClick={handleAccountSave}
                disabled={accountSaving || !name.trim() || password.length < 8}
                className={cn(
                  "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                  "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                  "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
                )}
              >
                {accountSaving ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>{tCommon("continue")} <ArrowRight size={16} /></>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 2a: PROFILE — pergunta de intenção     */}
        {/* ============================================ */}
        {step === "profile" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-7">
              <h1 className="text-2xl font-bold mb-2">
                {name ? t("profile.titleWithName", { name: name.split(" ")[0] }) : t("profile.title")}
              </h1>
              <p className="text-sm text-[#8A8F98] max-w-sm mx-auto">
                {t("profile.subtitle")}
              </p>
            </div>

            <div className="space-y-2.5 mb-6">
              {PROFILE_ORDER.map((profileId) => {
                const profile = PROFILES[profileId];
                const isSelected = selectedProfile === profileId;
                const moduleCount = profile.modules.length;
                return (
                  <button
                    key={profile.id}
                    onClick={() => handleProfileSelect(profile.id)}
                    className={cn(
                      "group w-full flex items-center gap-4 p-4 rounded-xl border text-left",
                      "transition-all duration-200 active:scale-[0.99]",
                      isSelected
                        ? "bg-primary-500/10 border-primary-500/50 ring-1 ring-primary-500/30 shadow-lg shadow-primary-500/10"
                        : "bg-surface-card border-slate-700/60 hover:border-primary-500/30 hover:bg-surface-elevated",
                    )}
                  >
                    <div
                      className={cn(
                        "w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-2xl transition-transform",
                        "bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/60",
                        "group-hover:scale-105",
                      )}
                    >
                      {profile.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold mb-0.5">{tMod(`profiles.${profile.id}.label`)}</p>
                      <p className="text-xs text-[#8A8F98] mb-1.5 truncate">
                        {tMod(`profiles.${profile.id}.tagline`)}
                      </p>
                      {profile.id !== "personalizado" && (
                        <p className="text-[10px] text-[#5C636E] uppercase tracking-wider">
                          {t("profile.modulesActive", { count: moduleCount })}
                        </p>
                      )}
                      {profile.id === "personalizado" && (
                        <p className="text-[10px] text-[#5C636E] uppercase tracking-wider">
                          {t("profile.youChoose")}
                        </p>
                      )}
                    </div>
                    <ArrowRight
                      size={16}
                      className="text-[#5C636E] group-hover:text-primary-400 group-hover:translate-x-0.5 transition-all shrink-0"
                    />
                  </button>
                );
              })}
            </div>

            <p className="text-center text-[11px] text-[#5C636E]">
              <Sparkles size={11} className="inline mr-1" />
              {t("profile.coreNote")}
            </p>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 2b: MODULES — confirmação/customização */}
        {/* ============================================ */}
        {step === "modules" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-6">
              {selectedProfile && selectedProfile !== "personalizado" && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-500/10 border border-primary-500/30 mb-3">
                  <span className="text-sm">{PROFILES[selectedProfile].emoji}</span>
                  <span className="text-xs font-medium text-primary-300">
                    {tMod(`profiles.${selectedProfile}.label`)}
                  </span>
                </div>
              )}
              <h1 className="text-2xl font-bold mb-2">{t("modules.title")}</h1>
              <p className="text-sm text-[#8A8F98] max-w-sm mx-auto">
                {t("modules.subtitle")}
              </p>
            </div>

            <div className="space-y-2 mb-5">
              {ALL_MODULE_IDS.map((moduleId) => {
                const mod = MODULES[moduleId];
                const isEnabled = selectedFeatures.includes(moduleId);
                const Icon = mod.icon;
                const locked = mod.alwaysOn;
                return (
                  <button
                    key={mod.id}
                    onClick={() => toggleModule(mod.id)}
                    disabled={locked}
                    className={cn(
                      "w-full flex items-center gap-3 p-3.5 rounded-xl border transition-all duration-200 text-left",
                      isEnabled
                        ? `${mod.accent.bg} ${mod.accent.border} ring-1 ring-inset`
                        : "bg-surface-card border-slate-700/60 hover:border-slate-600",
                      locked && "cursor-default",
                    )}
                  >
                    <div
                      className={cn(
                        "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                        mod.accent.bg,
                      )}
                    >
                      <Icon size={20} className={mod.accent.text} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-medium">{tMod(`list.${mod.id}.label`)}</p>
                        {locked && (
                          <Lock size={11} className="text-[#5C636E] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#8A8F98] truncate">
                        {locked ? t("modules.alwaysOn") : tMod(`list.${mod.id}.description`)}
                      </p>
                    </div>
                    <div
                      className={cn(
                        "relative w-10 h-6 rounded-full transition-colors shrink-0",
                        isEnabled ? "bg-primary-500" : "bg-slate-700",
                        locked && "opacity-60",
                      )}
                    >
                      <div
                        className={cn(
                          "absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all duration-200",
                          isEnabled ? "left-[18px]" : "left-0.5",
                        )}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mb-5 p-3 rounded-xl bg-primary-500/5 border border-primary-500/20">
              <p className="text-xs text-primary-200/90 leading-relaxed">
                <Sparkles size={12} className="inline mr-1.5 -mt-0.5" />
                <strong className="font-semibold">{t("modules.changedMind")}</strong> {t("modules.changedMindHint")} <span className="text-primary-300 font-medium">{t("modules.settingsPath")}</span>.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleModulesBack}
                className="px-4 py-3 rounded-xl text-sm font-medium text-[#8A8F98] hover:text-white border border-slate-700/60 hover:border-slate-600 transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft size={14} /> {tCommon("back")}
              </button>
              <button
                onClick={handleModulesContinue}
                className={cn(
                  "flex-1 py-3 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                  "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                  "active:scale-[0.98]",
                )}
              >
                {tCommon("continue")} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 3: WHATSAPP                            */}
        {/* ============================================ */}
        {step === "whatsapp" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <div className="w-14 h-14 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-4">
                <MessageCircle size={24} className="text-green-400" />
              </div>
              <h1 className="text-2xl font-bold mb-2">{t("whatsapp.title")}</h1>
              <p className="text-sm text-[#8A8F98]">
                {t("whatsapp.subtitle")}
              </p>
            </div>

            {wppStep === "input" && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">{t("whatsapp.phoneLabel")}</label>
                  <div className="relative flex gap-2">
                    {/* Country code selector */}
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setWppShowCountries(v => !v)}
                        className="flex items-center gap-1.5 px-3 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm text-[#8A8F98] hover:bg-surface-elevated transition-colors whitespace-nowrap"
                      >
                        <span className="text-base leading-none">{COUNTRY_CODES.find(c => c.code === wppCountryCode)?.flag ?? "🌐"}</span>
                        <span>{wppCountryCode}</span>
                      </button>
                      {wppShowCountries && (
                        <div className="absolute top-full left-0 mt-1 z-50 bg-surface-card border border-slate-700/60 rounded-xl shadow-xl overflow-hidden min-w-[180px]">
                          {COUNTRY_CODES.map(c => (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => { setWppCountryCode(c.code); setWppShowCountries(false); }}
                              className={cn(
                                "w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-surface-elevated transition-colors",
                                wppCountryCode === c.code && "text-green-400 bg-green-500/10"
                              )}
                            >
                              <span className="text-base">{c.flag}</span>
                              <span className="font-medium">{c.code}</span>
                              <span className="text-[#8A8F98] text-xs">{c.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={wppPhone}
                      onChange={(e) => setWppPhone(e.target.value.replace(/\D/g, ""))}
                      placeholder={t("whatsapp.phonePlaceholder")}
                      className="flex-1 px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                      maxLength={11}
                    />
                  </div>
                </div>

                {wppError && <p className="text-sm text-red-400 text-center">{wppError}</p>}

                <button
                  onClick={handleSendCode}
                  disabled={wppSending || wppPhone.length < 10}
                  className={cn(
                    "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                    "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25",
                    "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
                  )}
                >
                  {wppSending ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Send size={16} />
                      {t("whatsapp.sendCode")}
                    </>
                  )}
                </button>

                <button
                  onClick={handleWhatsAppNext}
                  className="w-full py-3 rounded-xl text-sm text-[#8A8F98] hover:text-white transition-colors"
                >
                  {t("whatsapp.configureLater")}
                </button>
              </div>
            )}

            {wppStep === "verify" && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-green-500/5 border border-green-500/20 text-center">
                  <p className="text-sm text-green-400">
                    {t("whatsapp.codeSent", { phone: `${wppCountryCode}${wppPhone}` })}
                  </p>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">{t("whatsapp.codeLabel")}</label>
                  <input
                    type="text"
                    value={wppCode}
                    onChange={(e) => setWppCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder={t("whatsapp.codePlaceholder")}
                    className="w-full px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm text-center text-lg tracking-[0.5em] focus:outline-none focus:ring-2 focus:ring-primary-500"
                    maxLength={6}
                    autoFocus
                  />
                </div>

                {wppError && <p className="text-sm text-red-400 text-center">{wppError}</p>}

                <button
                  onClick={handleVerifyCode}
                  disabled={wppSending || wppCode.length !== 6}
                  className={cn(
                    "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                    "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25",
                    "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
                  )}
                >
                  {wppSending ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>{t("whatsapp.verify")}</>
                  )}
                </button>

                <button
                  onClick={() => { setWppStep("input"); setWppCode(""); setWppError(""); }}
                  className="w-full text-center text-xs text-[#8A8F98] hover:text-white transition-colors"
                >
                  {t("whatsapp.resendOrChange")}
                </button>
              </div>
            )}

            {wppStep === "done" && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/30 text-center">
                  <Check size={24} className="text-green-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-green-400">{t("whatsapp.verified")}</p>
                  <p className="text-xs text-[#8A8F98] mt-1">{t("whatsapp.chooseReminders")}</p>
                </div>

                <button
                  onClick={() => setWppStep("notifications")}
                  className={cn(
                    "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                    "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                    "active:scale-[0.98]",
                  )}
                >
                  {t("whatsapp.configureNotifications")} <ArrowRight size={16} />
                </button>
              </div>
            )}

            {wppStep === "notifications" && (
              <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                <p className="text-sm text-[#8A8F98] text-center">{t("whatsapp.notificationsIntro")}</p>

                <div className="space-y-2">
                  {[
                    { label: t("whatsapp.notif.checkInLabel"), desc: t("whatsapp.notif.checkInDesc"), value: notifCheckIn, set: setNotifCheckIn },
                    { label: t("whatsapp.notif.checkOutLabel"), desc: t("whatsapp.notif.checkOutDesc"), value: notifCheckOut, set: setNotifCheckOut },
                    { label: t("whatsapp.notif.habitReminderLabel"), desc: t("whatsapp.notif.habitReminderDesc"), value: notifHabitReminder, set: setNotifHabitReminder },
                    { label: t("whatsapp.notif.streakRiskLabel"), desc: t("whatsapp.notif.streakRiskDesc"), value: notifStreakRisk, set: setNotifStreakRisk },
                    { label: t("whatsapp.notif.dailySummaryLabel"), desc: t("whatsapp.notif.dailySummaryDesc"), value: notifDailySummary, set: setNotifDailySummary },
                  ].map(({ label, desc, value, set }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => set(!value)}
                      className={cn(
                        "w-full flex items-center gap-3 p-3.5 rounded-xl border transition-all text-left",
                        value ? "border-primary-500/40 bg-primary-500/8" : "border-slate-700/60 bg-surface-card"
                      )}
                    >
                      <div className={cn(
                        "w-10 h-6 rounded-full relative transition-colors shrink-0",
                        value ? "bg-primary-500" : "bg-slate-700"
                      )}>
                        <div className={cn(
                          "absolute top-1 w-4 h-4 rounded-full bg-white transition-all",
                          value ? "left-5" : "left-1"
                        )} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-sm font-medium", value ? "text-[#EDEDED]" : "text-slate-400")}>{label}</p>
                        <p className="text-xs text-[#8A8F98]">{desc}</p>
                      </div>
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleSaveNotifications}
                  disabled={notifSaving}
                  className={cn(
                    "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                    "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                    "active:scale-[0.98] disabled:opacity-60",
                  )}
                >
                  {notifSaving ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>{t("whatsapp.saveAndContinue")} <ArrowRight size={16} /></>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 4: TEMA — paleta + modo claro/escuro   */}
        {/* ============================================ */}
        {step === "tema" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-7">
              <div className="w-14 h-14 rounded-full bg-primary-500/10 border border-primary-500/30 flex items-center justify-center mx-auto mb-4">
                <Palette size={24} className="text-primary-400" />
              </div>
              <h1 className="text-2xl font-bold mb-2">{t("theme.title")}</h1>
              <p className="text-sm text-[#8A8F98] max-w-sm mx-auto">
                {t("theme.subtitle")}
              </p>
            </div>

            {/* Paleta */}
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8A8F98] mb-2.5">
                {t("theme.paletteLabel")}
              </p>
              <div className="grid grid-cols-5 gap-2">
                {PALETTE_OPTIONS.map((opt) => {
                  const selected = palette === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => handleSelectPalette(opt.id)}
                      aria-label={t(`theme.palette.${opt.labelKey}`)}
                      className={cn(
                        "group flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-all duration-200 active:scale-[0.95]",
                        selected
                          ? "border-white/40 ring-2 ring-white/30 bg-surface-card"
                          : "border-slate-700/60 bg-surface-card hover:border-slate-500",
                      )}
                    >
                      <div
                        className={cn(
                          "w-9 h-9 rounded-full relative transition-transform",
                          opt.swatchClass,
                          "group-hover:scale-110",
                        )}
                        style={{ boxShadow: `0 0 18px ${opt.swatchHex}55` }}
                      >
                        {selected && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <Check size={16} className="text-white drop-shadow" />
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] font-medium text-zinc-300">
                        {t(`theme.palette.${opt.labelKey}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-5 p-3 rounded-xl bg-primary-500/5 border border-primary-500/20">
              <p className="text-xs text-primary-200/90 leading-relaxed">
                <Sparkles size={12} className="inline mr-1.5 -mt-0.5" />
                {t("theme.liveNote")}
              </p>
            </div>

            <button
              onClick={handleTemaNext}
              className={cn(
                "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                "active:scale-[0.98]",
              )}
            >
              {tCommon("continue")} <ArrowRight size={16} />
            </button>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 6: DONE                                */}
        {/* ============================================ */}
        {step === "done" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <div className="w-20 h-20 rounded-full bg-primary-500/10 border-2 border-primary-500/30 flex items-center justify-center mx-auto mb-6 shadow-lg shadow-primary-500/20">
                <Sparkles size={32} className="text-primary-400" />
              </div>
              <h1 className="text-2xl font-bold mb-2">
                {name ? t("done.titleWithName", { name: name.split(" ")[0] }) : t("done.title")}
              </h1>
              <p className="text-sm text-[#8A8F98] max-w-sm mx-auto">
                {selectedProfile && selectedProfile !== "personalizado"
                  ? t("done.subtitleProfile", { profile: tMod(`profiles.${selectedProfile}.label`) })
                  : t("done.subtitle")}
              </p>
            </div>

            {/* Summary */}
            <div className="space-y-2 mb-8">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                <Check size={16} className="text-green-400 shrink-0" />
                <span className="text-sm">{t("done.accountCreated")}</span>
              </div>

              {selectedFeatures.length > 0 && (
                <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                  <Check size={16} className="text-green-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">
                      {t("done.modulesActive", { count: selectedFeatures.length })}
                    </p>
                    <p className="text-[11px] text-[#8A8F98] mt-1 truncate">
                      {selectedFeatures
                        .map((id) => `${MODULES[id].emoji} ${tMod(`list.${id}.label`)}`)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              )}

              {wppStep === "done" && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                  <Check size={16} className="text-green-400 shrink-0" />
                  <span className="text-sm">{t("done.whatsappConfigured")}</span>
                </div>
              )}

              <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                <Check size={16} className="text-green-400 shrink-0" />
                <span className="text-sm">
                  {t("done.paletteSummary", {
                    palette: (() => {
                      const opt = PALETTE_OPTIONS.find((p) => p.id === palette);
                      return opt ? t(`theme.palette.${opt.labelKey}`).toLowerCase() : palette;
                    })(),
                  })}
                </span>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                <Check size={16} className="text-green-400 shrink-0" />
                <span className="text-sm">{t("done.charactersDelivered")}</span>
              </div>
            </div>

            {/* Dica de app — adaptada por plataforma (iOS=App Store, Android=tela inicial) */}
            <div className="mb-8 -mt-4 space-y-3">
              {(platform === "ios" || platform === "other") && (
                <a
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-4 rounded-xl bg-primary-500/10 border border-primary-500/30 hover:bg-primary-500/15 transition-colors group"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary-500/20 flex items-center justify-center shrink-0">
                    <Smartphone size={20} className="text-primary-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{t("done.appStoreTitle")}</p>
                    <p className="text-[11px] text-[#8A8F98] mt-0.5">{t("done.appStoreSubtitle")}</p>
                  </div>
                  <ArrowRight size={16} className="text-primary-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </a>
              )}

              {(platform === "android" || platform === "other") && (
                <div className="p-4 rounded-xl bg-surface-card border border-slate-700/40">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary-500/20 flex items-center justify-center shrink-0">
                      <Plus size={20} className="text-primary-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{t("done.playStoreTitle")}</p>
                      <p className="text-[11px] text-[#8A8F98] mt-0.5">{t("done.playStoreSubtitle")}</p>
                    </div>
                  </div>
                  <ol className="mt-3 space-y-2">
                    {[t("done.androidStep1"), t("done.androidStep2"), t("done.androidStep3")].map((stepText, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-primary-500/15 flex items-center justify-center text-[11px] font-semibold text-primary-300 shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <span className="text-[12px] text-[#C4C9D4] leading-relaxed">{stepText}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            <button
              onClick={handleFinish}
              disabled={finishLoading}
              className={cn(
                "w-full py-4 rounded-xl font-semibold text-base transition-all duration-200 flex items-center justify-center gap-2",
                "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                "active:scale-[0.98] disabled:opacity-60",
              )}
            >
              {finishLoading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>{t("done.startUsing")} <ArrowRight size={18} /></>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
