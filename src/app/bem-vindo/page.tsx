"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { fbq, PLAN_PRICES } from "@/components/analytics/facebook-pixel";
import { getUtmCookie } from "@/lib/utm";
import {
  Eye, EyeOff, ArrowRight, Check, Target, Utensils, Dumbbell,
  DollarSign, Calendar, Timer, Pill, MessageCircle, Sparkles,
  ChevronDown, Pencil, Phone, Send, PartyPopper, User, Castle,
} from "lucide-react";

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
type Step = "account" | "features" | "whatsapp" | "character" | "room" | "done";

type UserInfo = {
  userId: string;
  email: string;
  name: string;
  onboardingCompleted: boolean;
};

type StarterCharacter = {
  id: string;
  name: string;
  previewUrl: string;
};

type CommonRoom = {
  id: string;
  name: string;
  previewUrl: string;
};

const FEATURES = [
  { id: "habitos", label: "Hábitos & Rotina", icon: Target, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", desc: "Rastreie hábitos diários com streaks e gamificação" },
  { id: "nutricao", label: "Nutrição", icon: Utensils, color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30", desc: "Registre refeições com IA e acompanhe macros" },
  { id: "treino", label: "Treino", icon: Dumbbell, color: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/30", desc: "Fichas de treino personalizadas com IA" },
  { id: "financas", label: "Finanças", icon: DollarSign, color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", desc: "Controle gastos e conecte contas bancárias" },
  { id: "agenda", label: "Agenda", icon: Calendar, color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30", desc: "Eventos, Google Calendar e lembretes" },
  { id: "produtividade", label: "Produtividade", icon: Timer, color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", desc: "Pomodoro, cronômetro e foco" },
  { id: "remedios", label: "Remédios", icon: Pill, color: "text-rose-400", bg: "bg-rose-500/10", border: "border-rose-500/30", desc: "Controle de medicamentos e lembretes" },
] as const;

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
export default function BemVindoPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionId = searchParams.get("session_id");

  // Global state
  const [step, setStep] = useState<Step>("account");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Step 1: Account
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accountSaving, setAccountSaving] = useState(false);

  // Step 2: Features
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);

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

  // Step 4: Character
  const [starterCharacters, setStarterCharacters] = useState<StarterCharacter[]>([]);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [selectedCharacterName, setSelectedCharacterName] = useState<string | null>(null);
  const [characterLoading, setCharacterLoading] = useState(false);
  const [characterClaiming, setCharacterClaiming] = useState(false);
  const [characterError, setCharacterError] = useState("");

  // Step 5: Room
  const [commonRooms, setCommonRooms] = useState<CommonRoom[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedRoomName, setSelectedRoomName] = useState<string | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomClaiming, setRoomClaiming] = useState(false);
  const [roomError, setRoomError] = useState("");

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
              setStep("features");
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
            if (isTrial) {
              // Trial gratuito → StartTrial (value=0, predicted_ltv=preço do plano)
              fbq("track", "StartTrial", {
                value: 0,
                currency: "BRL",
                predicted_ltv: PLAN_PRICES[plan] ?? 29.9,
                content_name: `Lumeon Pro - ${plan} (Trial)`,
                content_type: "product",
              }, { eventID: `trial_${sessionId}` });
            } else {
              // Pagamento direto → Purchase
              fbq("track", "Purchase", {
                value: PLAN_PRICES[plan] ?? 29.9,
                currency: "BRL",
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
      .catch(() => setError("Erro ao carregar dados"))
      .finally(() => setLoading(false));
  }, [sessionId, router]);

  // Fetch shop data when entering character step
  const fetchShopData = useCallback(async () => {
    setCharacterLoading(true);
    setRoomLoading(true);
    try {
      const res = await fetch("/api/onboarding/starters");
      if (!res.ok) throw new Error("Failed to fetch starters");
      const data = await res.json();

      const starters: StarterCharacter[] = (data.characters || []).map(
        (c: { id: string; name: string; previewUrl: string }) => ({
          id: c.id,
          name: c.name,
          previewUrl: c.previewUrl,
        })
      );
      setStarterCharacters(starters);

      const commons: CommonRoom[] = (data.rooms || []).map(
        (t: { id: string; name: string; previewUrl: string }) => ({
          id: t.id,
          name: t.name,
          previewUrl: t.previewUrl,
        })
      );
      setCommonRooms(commons);
    } catch {
      setCharacterError("Erro ao carregar personagens");
      setRoomError("Erro ao carregar quartos");
    } finally {
      setCharacterLoading(false);
      setRoomLoading(false);
    }
  }, []);

  // Step 1: Save account
  const handleAccountSave = useCallback(async () => {
    setError("");

    if (!name.trim()) {
      setError("Informe seu nome");
      return;
    }
    if (password.length < 8) {
      setError("Senha deve ter pelo menos 8 caracteres");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não conferem");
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
        setError(data.error || "Erro ao salvar conta");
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
        setError("Conta criada! Faça login manualmente.");
        router.replace("/login");
        return;
      }

      setIsLoggedIn(true);
      setEmail(finalEmail);
      setStep("features");
    } catch {
      setError("Erro ao salvar. Tente novamente.");
    } finally {
      setAccountSaving(false);
    }
  }, [sessionId, name, password, confirmPassword, editingEmail, newEmail, email, router]);

  // Step 2: Save features
  const handleFeaturesSave = useCallback(async () => {
    setStep("whatsapp");
  }, []);

  const handleFeaturesSkip = useCallback(() => {
    setSelectedFeatures(FEATURES.map((f) => f.id));
    setStep("whatsapp");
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
        setWppError(data.error || "Erro ao enviar código");
        return;
      }
      setWppStep("verify");
    } catch {
      setWppError("Erro ao enviar código");
    } finally {
      setWppSending(false);
    }
  }, [wppPhone, wppCountryCode]);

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
        setWppError(data.error || "Erro ao verificar");
        return;
      }
      setWppStep("done");
    } catch {
      setWppError("Erro ao verificar código");
    } finally {
      setWppSending(false);
    }
  }, [wppCode]);

  const handleWhatsAppNext = useCallback(() => {
    fetchShopData();
    setStep("character");
  }, [fetchShopData]);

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

  // Step 4: Character claim
  const handleClaimCharacter = useCallback(async () => {
    if (!selectedCharacterId) return;
    setCharacterClaiming(true);
    setCharacterError("");
    try {
      const res = await fetch("/api/shop/claim-free-character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId: selectedCharacterId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCharacterError(data.error || "Erro ao escolher personagem");
        return;
      }
      setSelectedCharacterName(data.character?.name || null);
      setStep("room");
    } catch {
      setCharacterError("Erro ao escolher personagem");
    } finally {
      setCharacterClaiming(false);
    }
  }, [selectedCharacterId]);

  const handleCharacterSkip = useCallback(() => {
    setSelectedCharacterId(null);
    setSelectedCharacterName(null);
    setStep("room");
  }, []);

  // Step 5: Room claim
  const handleClaimRoom = useCallback(async () => {
    if (!selectedRoomId) return;
    setRoomClaiming(true);
    setRoomError("");
    try {
      const res = await fetch("/api/shop/claim-free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: selectedRoomId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRoomError(data.error || "Erro ao escolher quarto");
        return;
      }
      setSelectedRoomName(data.template?.name || null);
      setStep("done");
    } catch {
      setRoomError("Erro ao escolher quarto");
    } finally {
      setRoomClaiming(false);
    }
  }, [selectedRoomId]);

  const handleRoomSkip = useCallback(() => {
    setSelectedRoomId(null);
    setSelectedRoomName(null);
    setStep("done");
  }, []);

  // Finish onboarding
  const [finishLoading, setFinishLoading] = useState(false);
  const handleFinish = useCallback(async () => {
    setFinishLoading(true);
    try {
      const res = await fetch("/api/onboarding/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedFeatures }),
      });
      if (!res.ok) throw new Error("Falha ao salvar preferências");
      // Força o JWT cookie a ser atualizado com onboardingCompleted=true
      // O JWT callback Node.js re-lê o DB e seta o novo cookie na resposta
      // Sem isso, o middleware (Edge) ainda vê o valor cacheado = false → loop
      await fetch("/api/auth/session");
    } catch {
      // Se falhar, tenta continuar mesmo assim
    }
    window.location.href = "/dash";
  }, [selectedFeatures]);

  // Step index for progress bar
  // With session_id (not logged in): account(0) → features(1) → whatsapp(2) → character(3) → room(4) → done(5) = 6 steps
  // Without session_id (logged in):  features(0) → whatsapp(1) → character(2) → room(3) → done(4) = 5 steps
  const hasAccountStep = !!(sessionId && !isLoggedIn);

  const stepIndex = (() => {
    if (hasAccountStep) {
      switch (step) {
        case "account": return 0;
        case "features": return 1;
        case "whatsapp": return 2;
        case "character": return 3;
        case "room": return 4;
        case "done": return 5;
      }
    } else {
      switch (step) {
        case "account": return 0;
        case "features": return 0;
        case "whatsapp": return 1;
        case "character": return 2;
        case "room": return 3;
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
              <h1 className="text-2xl font-bold mb-2">Bem-vindo ao Lumeon!</h1>
              <p className="text-sm text-[#8A8F98]">Configure sua conta para começar.</p>
            </div>

            <div className="space-y-4">
              {/* Email */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">Seu email</label>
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
                      placeholder="novo@email.com"
                      className="w-full px-4 py-3 rounded-xl bg-surface-card border border-primary-500/40 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => setEditingEmail(false)}
                        className="text-xs text-[#8A8F98] hover:text-white"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Name */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">Seu nome</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Como quer ser chamado?"
                  className="w-full px-4 py-3 rounded-xl bg-surface-card border border-slate-700/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {/* Password */}
              <div>
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">Crie sua senha</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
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
                <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">Confirme a senha</label>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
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
                  <>Continuar <ArrowRight size={16} /></>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 2: FEATURES                            */}
        {/* ============================================ */}
        {step === "features" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold mb-2">O que você quer organizar?</h1>
              <p className="text-sm text-[#8A8F98]">Selecione tudo que te interessa. Isso personaliza seu tutorial.</p>
            </div>

            <div className="space-y-2.5 mb-8">
              {FEATURES.map((feature) => {
                const selected = selectedFeatures.includes(feature.id);
                const Icon = feature.icon;
                return (
                  <button
                    key={feature.id}
                    onClick={() =>
                      setSelectedFeatures((prev) =>
                        selected ? prev.filter((f) => f !== feature.id) : [...prev, feature.id],
                      )
                    }
                    className={cn(
                      "w-full flex items-center gap-3 p-3.5 rounded-xl border transition-all duration-200 text-left",
                      selected
                        ? `${feature.bg} ${feature.border} ring-1 ring-inset`
                        : "bg-surface-card border-slate-700/60 hover:border-slate-600",
                    )}
                    style={selected ? { ringColor: feature.border.replace("border-", "").replace("/30", "/50") } : undefined}
                  >
                    <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", feature.bg)}>
                      <Icon size={20} className={feature.color} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{feature.label}</p>
                      <p className="text-xs text-[#8A8F98] truncate">{feature.desc}</p>
                    </div>
                    <div
                      className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                        selected ? "bg-primary-500 border-primary-500" : "border-slate-600",
                      )}
                    >
                      {selected && <Check size={12} className="text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleFeaturesSkip}
                className="flex-1 py-3 rounded-xl text-sm font-medium text-[#8A8F98] hover:text-white border border-slate-700/60 hover:border-slate-600 transition-colors"
              >
                Pular
              </button>
              <button
                onClick={handleFeaturesSave}
                disabled={selectedFeatures.length === 0}
                className={cn(
                  "flex-1 py-3 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                  "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                  "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
                )}
              >
                Continuar <ArrowRight size={16} />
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
              <h1 className="text-2xl font-bold mb-2">Lembretes no WhatsApp</h1>
              <p className="text-sm text-[#8A8F98]">
                Receba check-in diário, resumo do dia, lembretes de hábitos e eventos direto no WhatsApp.
              </p>
            </div>

            {wppStep === "input" && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">Seu número de WhatsApp</label>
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
                      placeholder="11999999999"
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
                      Enviar código de verificação
                    </>
                  )}
                </button>

                <button
                  onClick={handleWhatsAppNext}
                  className="w-full py-3 rounded-xl text-sm text-[#8A8F98] hover:text-white transition-colors"
                >
                  Configurar depois
                </button>
              </div>
            )}

            {wppStep === "verify" && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-green-500/5 border border-green-500/20 text-center">
                  <p className="text-sm text-green-400">
                    Código enviado para {wppCountryCode}{wppPhone}
                  </p>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#8A8F98] mb-1.5 block">Digite o código de 6 dígitos</label>
                  <input
                    type="text"
                    value={wppCode}
                    onChange={(e) => setWppCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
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
                    <>Verificar</>
                  )}
                </button>

                <button
                  onClick={() => { setWppStep("input"); setWppCode(""); setWppError(""); }}
                  className="w-full text-center text-xs text-[#8A8F98] hover:text-white transition-colors"
                >
                  Reenviar código / Trocar número
                </button>
              </div>
            )}

            {wppStep === "done" && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/30 text-center">
                  <Check size={24} className="text-green-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-green-400">WhatsApp verificado!</p>
                  <p className="text-xs text-[#8A8F98] mt-1">Agora escolha quais lembretes quer receber.</p>
                </div>

                <button
                  onClick={() => setWppStep("notifications")}
                  className={cn(
                    "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                    "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                    "active:scale-[0.98]",
                  )}
                >
                  Configurar notificações <ArrowRight size={16} />
                </button>
              </div>
            )}

            {wppStep === "notifications" && (
              <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                <p className="text-sm text-[#8A8F98] text-center">Ative ou desative cada tipo de lembrete. Você pode mudar isso depois nas configurações.</p>

                <div className="space-y-2">
                  {[
                    { label: "Check-in diário", desc: "Lembrete para iniciar seu dia no app", value: notifCheckIn, set: setNotifCheckIn },
                    { label: "Check-out diário", desc: "Lembrete para encerrar o dia", value: notifCheckOut, set: setNotifCheckOut },
                    { label: "Lembretes de hábitos", desc: "Notificações para completar seus hábitos", value: notifHabitReminder, set: setNotifHabitReminder },
                    { label: "Risco de streak", desc: "Aviso quando seu streak está em perigo", value: notifStreakRisk, set: setNotifStreakRisk },
                    { label: "Resumo diário", desc: "Resumo das suas conquistas do dia", value: notifDailySummary, set: setNotifDailySummary },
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
                    <>Salvar e continuar <ArrowRight size={16} /></>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 4: CHARACTER                           */}
        {/* ============================================ */}
        {step === "character" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <div className="w-14 h-14 rounded-full bg-primary-500/10 border border-primary-500/30 flex items-center justify-center mx-auto mb-4">
                <User size={24} className="text-primary-400" />
              </div>
              <h1 className="text-2xl font-bold mb-2">Escolha seu personagem</h1>
              <p className="text-sm text-[#8A8F98]">
                Seu primeiro personagem é grátis! Ele aparecerá no seu quarto.
              </p>
            </div>

            {characterLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : starterCharacters.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-sm text-[#8A8F98]">Nenhum personagem disponível no momento.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 mb-6">
                {starterCharacters.map((character) => {
                  const isSelected = selectedCharacterId === character.id;
                  return (
                    <button
                      key={character.id}
                      onClick={() => setSelectedCharacterId(character.id)}
                      className={cn(
                        "relative rounded-xl border overflow-hidden transition-all duration-200 text-left",
                        isSelected
                          ? "border-primary-500 ring-2 ring-primary-500/40 bg-surface-card"
                          : "border-slate-700/60 bg-surface-card hover:border-slate-600",
                      )}
                    >
                      {/* Video preview */}
                      <div className="aspect-square bg-surface-base relative overflow-hidden">
                        <video
                          autoPlay
                          muted
                          loop
                          playsInline
                          className="w-full h-full object-cover"
                          src={character.previewUrl}
                        />
                        {/* Selected checkmark */}
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary-500 flex items-center justify-center">
                            <Check size={14} className="text-white" />
                          </div>
                        )}
                        {/* Grátis badge */}
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-green-500/90 text-[10px] font-bold text-white">
                          Grátis
                        </div>
                      </div>
                      {/* Name */}
                      <div className="p-3">
                        <p className="text-sm font-medium truncate">{character.name}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {characterError && <p className="text-sm text-red-400 text-center mb-4">{characterError}</p>}

            <div className="flex gap-3">
              <button
                onClick={handleCharacterSkip}
                className="flex-1 py-3 rounded-xl text-sm font-medium text-[#8A8F98] hover:text-white border border-slate-700/60 hover:border-slate-600 transition-colors"
              >
                Pular
              </button>
              <button
                onClick={handleClaimCharacter}
                disabled={!selectedCharacterId || characterClaiming}
                className={cn(
                  "flex-1 py-3 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                  "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                  "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
                )}
              >
                {characterClaiming ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>Escolher <ArrowRight size={16} /></>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 5: ROOM                                */}
        {/* ============================================ */}
        {step === "room" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <div className="w-14 h-14 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto mb-4">
                <Castle size={24} className="text-cyan-400" />
              </div>
              <h1 className="text-2xl font-bold mb-2">Escolha seu quarto</h1>
              <p className="text-sm text-[#8A8F98]">
                Seu primeiro quarto é grátis! Você pode trocar depois na loja.
              </p>
            </div>

            {roomLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : commonRooms.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-sm text-[#8A8F98]">Nenhum quarto disponível no momento.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 mb-6">
                {commonRooms.map((room) => {
                  const isSelected = selectedRoomId === room.id;
                  return (
                    <button
                      key={room.id}
                      onClick={() => setSelectedRoomId(room.id)}
                      className={cn(
                        "relative rounded-xl border overflow-hidden transition-all duration-200 text-left",
                        isSelected
                          ? "border-primary-500 ring-2 ring-primary-500/40 bg-surface-card"
                          : "border-slate-700/60 bg-surface-card hover:border-slate-600",
                      )}
                    >
                      {/* Image preview */}
                      <div className="aspect-video bg-surface-base relative overflow-hidden">
                        <img
                          src={room.previewUrl}
                          alt={room.name}
                          className="w-full h-full object-cover"
                        />
                        {/* Selected checkmark */}
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary-500 flex items-center justify-center">
                            <Check size={14} className="text-white" />
                          </div>
                        )}
                        {/* Grátis badge */}
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-green-500/90 text-[10px] font-bold text-white">
                          Grátis
                        </div>
                      </div>
                      {/* Name */}
                      <div className="p-3">
                        <p className="text-sm font-medium truncate">{room.name}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {roomError && <p className="text-sm text-red-400 text-center mb-4">{roomError}</p>}

            <div className="flex gap-3">
              <button
                onClick={handleRoomSkip}
                className="flex-1 py-3 rounded-xl text-sm font-medium text-[#8A8F98] hover:text-white border border-slate-700/60 hover:border-slate-600 transition-colors"
              >
                Pular
              </button>
              <button
                onClick={handleClaimRoom}
                disabled={!selectedRoomId || roomClaiming}
                className={cn(
                  "flex-1 py-3 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
                  "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                  "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
                )}
              >
                {roomClaiming ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>Escolher <ArrowRight size={16} /></>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/*  STEP 6: DONE                                */}
        {/* ============================================ */}
        {step === "done" && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center mb-8">
              <div className="w-20 h-20 rounded-full bg-primary-500/10 border-2 border-primary-500/30 flex items-center justify-center mx-auto mb-6">
                <Sparkles size={32} className="text-primary-400" />
              </div>
              <h1 className="text-2xl font-bold mb-2">Tudo pronto!</h1>
              <p className="text-sm text-[#8A8F98]">Seu Lumeon está configurado e pronto para uso.</p>
            </div>

            {/* Summary */}
            <div className="space-y-2 mb-8">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                <Check size={16} className="text-green-400 shrink-0" />
                <span className="text-sm">Conta criada</span>
              </div>

              {selectedFeatures.length > 0 && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                  <Check size={16} className="text-green-400 shrink-0" />
                  <span className="text-sm">
                    {selectedFeatures.length} {selectedFeatures.length === 1 ? "módulo selecionado" : "módulos selecionados"}
                  </span>
                </div>
              )}

              {wppStep === "done" && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                  <Check size={16} className="text-green-400 shrink-0" />
                  <span className="text-sm">WhatsApp configurado</span>
                </div>
              )}

              {selectedCharacterName && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                  <Check size={16} className="text-green-400 shrink-0" />
                  <span className="text-sm">Personagem: {selectedCharacterName}</span>
                </div>
              )}

              {selectedRoomName && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-card border border-slate-700/40">
                  <Check size={16} className="text-green-400 shrink-0" />
                  <span className="text-sm">Quarto: {selectedRoomName}</span>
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
                <>Começar a usar o Lumeon <ArrowRight size={18} /></>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
