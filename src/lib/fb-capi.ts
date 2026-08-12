import { createHash } from "crypto";

const FB_PIXEL_ID = "1898513530799746";
export const PLAN_PRICES: Record<string, number> = { monthly: 29.9, quarterly: 74.9, annual: 238.8 };

/**
 * Normaliza a moeda para o formato esperado pelo Meta (ISO upper, ex.: "USD").
 * A Stripe devolve em minúsculas ("usd"); o fallback é BRL (mercado nacional).
 */
function normCurrency(currency?: string | null): string {
  return (currency || "BRL").toUpperCase();
}

/**
 * Normaliza o país para o formato de advanced matching do Meta:
 * ISO 3166-1 alpha-2 em minúsculas (ex.: "br", "de", "uy").
 * Retorna null quando o valor não é um código de 2 letras válido.
 */
function normCountry(country?: string | null): string | null {
  if (!country) return null;
  const c = country.trim().toLowerCase();
  return /^[a-z]{2}$/.test(c) ? c : null;
}

export function hashUserData(value: string) {
  return createHash("sha256").update(value.toLowerCase().trim()).digest("hex");
}

export interface FbUserOpts {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  clientIp?: string | null;
  clientUa?: string | null;
  /** País do usuário (ISO 3166-1 alpha-2, ex.: "BR", "DE"). Usado no advanced matching. */
  country?: string | null;
}

export function buildUserData(opts: FbUserOpts) {
  const userData: Record<string, string> = {};
  if (opts.email) {
    const hashed = hashUserData(opts.email);
    userData.em = hashed;
    userData.external_id = hashed;
  }
  if (opts.name) {
    const parts = opts.name.trim().toLowerCase().split(/\s+/);
    userData.fn = createHash("sha256").update(parts[0]).digest("hex");
    if (parts.length > 1) userData.ln = createHash("sha256").update(parts[parts.length - 1]).digest("hex");
  }
  if (opts.phone) userData.ph = createHash("sha256").update(opts.phone.replace(/\D/g, "")).digest("hex");
  if (opts.fbp) userData.fbp = opts.fbp;
  if (opts.fbc) userData.fbc = opts.fbc;
  if (opts.clientIp) userData.client_ip_address = opts.clientIp;
  if (opts.clientUa) userData.client_user_agent = opts.clientUa;
  // external_id fallback: se não tem email, usa fbp como identificador
  if (!userData.external_id && opts.fbp) {
    userData.external_id = hashUserData(opts.fbp);
  }
  // País real do usuário quando conhecido; fallback "br" (mercado nacional, maioria da base).
  const cc = normCountry(opts.country) || "br";
  userData.country = createHash("sha256").update(cc).digest("hex");
  return userData;
}

export async function sendFbCapi(
  eventName: string,
  userData: Record<string, string>,
  customData: Record<string, unknown>,
  eventId: string,
  sourceUrl?: string,
) {
  const token = process.env.FB_CAPI_ACCESS_TOKEN;
  if (!token) return;

  const eventData = {
    event_name: eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: "website" as const,
    event_source_url: sourceUrl || "https://lumeonapp.com/",
    user_data: userData,
    custom_data: customData,
  };

  try {
    const res = await fetch(`https://graph.facebook.com/v22.0/${FB_PIXEL_ID}/events?access_token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [eventData] }),
    });
    const result = await res.json();
    console.log(`[fb-capi] ${eventName} sent: events_received=${result.events_received ?? 0}`, result.error || "");
  } catch (err) {
    console.error(`[fb-capi] ${eventName} error:`, err);
  }
}

// Purchase — pagamento real
// value/currency reais da transação Stripe (suporta BRL, USD e Adaptive Pricing);
// fallback para o preço de tabela em BRL quando não informados.
export async function sendFbCapiPurchase(opts: FbUserOpts & {
  plan: string; orderId: string; value?: number; currency?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("Purchase", userData, {
    value: opts.value ?? PLAN_PRICES[opts.plan] ?? 29.9,
    currency: normCurrency(opts.currency),
    content_name: `Lumeon Pro - ${opts.plan}`,
    content_type: "product",
    order_id: opts.orderId,
  }, `purchase_${opts.orderId}`);
}

// Renewal — renovação recorrente de assinatura (subscription_cycle).
// Evento CUSTOM (NÃO é Purchase) de propósito: renovação de base antiga não deve
// contaminar a atribuição/otimização das campanhas de aquisição. Registra o valor
// recorrente apenas como sinal de receita/LTV. event_id dedup = renewal_{invoiceId}.
export async function sendFbCapiRenewal(opts: FbUserOpts & {
  plan: string; invoiceId: string; value?: number; currency?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("Renewal", userData, {
    value: opts.value ?? PLAN_PRICES[opts.plan] ?? 29.9,
    currency: normCurrency(opts.currency),
    content_name: `Lumeon Pro - ${opts.plan}`,
    content_type: "product",
    order_id: opts.invoiceId,
  }, `renewal_${opts.invoiceId}`);
}

// StartTrial — inicio do trial gratuito
// predictedLtv/currency reais (valor recorrente da assinatura na moeda cobrada).
export async function sendFbCapiStartTrial(opts: FbUserOpts & {
  plan: string; sessionId: string; predictedLtv?: number; currency?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("StartTrial", userData, {
    value: 0,
    currency: normCurrency(opts.currency),
    predicted_ltv: opts.predictedLtv ?? PLAN_PRICES[opts.plan] ?? 29.9,
    content_name: `Lumeon Pro - ${opts.plan}`,
    content_type: "product",
    subscription_id: opts.sessionId,
  }, `trial_${opts.sessionId}`);
}

// InitiateCheckout — sessao de checkout criada
export async function sendFbCapiInitiateCheckout(opts: FbUserOpts & {
  plan: string; sessionId: string; sourceUrl?: string; value?: number; currency?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("InitiateCheckout", userData, {
    value: opts.value ?? PLAN_PRICES[opts.plan] ?? 29.9,
    currency: normCurrency(opts.currency),
    content_name: `Lumeon Pro - ${opts.plan}`,
    content_type: "product",
    num_items: 1,
  }, `initcheckout_${opts.sessionId}`, opts.sourceUrl);
}

// ViewContent — LP visualizada
export async function sendFbCapiViewContent(opts: FbUserOpts & {
  page: string; sourceUrl?: string; eventId?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("ViewContent", userData, {
    content_name: `Lumeon LP - ${opts.page}`,
    content_category: "landing_page",
    currency: "BRL",
  }, opts.eventId || `viewcontent_${opts.page}_${Date.now()}`, opts.sourceUrl);
}

// Lead — cadastro organico
export async function sendFbCapiLead(opts: FbUserOpts & {
  email: string;
  eventId?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("Lead", userData, {
    content_name: "Cadastro Organico",
    content_category: "registration",
  }, opts.eventId || `lead_${hashUserData(opts.email)}_${Date.now()}`);
}

// CompleteRegistration — cadastro finalizado
export async function sendFbCapiCompleteRegistration(opts: FbUserOpts & {
  eventId?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("CompleteRegistration", userData, {
    content_name: "Cadastro Organico",
    status: "organic",
  }, opts.eventId || `completereg_${Date.now()}`);
}

// TrialConvert — trial converteu em pagamento real
export async function sendFbCapiTrialConvert(opts: FbUserOpts & {
  plan: string; invoiceId: string; value?: number; currency?: string;
}) {
  const userData = buildUserData(opts);
  await sendFbCapi("TrialConvert", userData, {
    value: opts.value ?? PLAN_PRICES[opts.plan] ?? 29.9,
    currency: normCurrency(opts.currency),
    content_name: `Lumeon Pro - ${opts.plan}`,
    content_type: "product",
  }, `trialconvert_${opts.invoiceId}`);
}

// Purchase Mobile (iOS IAP) — dedup natural via event_id=purchase_{transactionId}
// (mesmo eventID que o app dispara no Pixel client-side, garante que o
// Facebook agrupe ambas as entregas como um único evento de conversão).
//
// action_source: "app" (paridade com SDK FacebookAppEvents que entrega
// compras no contexto mobile). custom_data.source = "ios_iap" distingue
// da Stripe Web no funnel.
export async function sendFbCapiPurchaseMobile(opts: FbUserOpts & {
  plan: string; transactionId: string; source?: string;
}) {
  const token = process.env.FB_CAPI_ACCESS_TOKEN;
  if (!token) return;
  const userData = buildUserData(opts);
  const eventData = {
    event_name: "Purchase",
    event_time: Math.floor(Date.now() / 1000),
    event_id: `purchase_${opts.transactionId}`,
    action_source: "app" as const,
    user_data: userData,
    custom_data: {
      value: PLAN_PRICES[opts.plan] ?? 29.9,
      currency: "BRL",
      content_name: `Lumeon Pro - ${opts.plan}`,
      content_type: "product",
      order_id: opts.transactionId,
      source: opts.source ?? "ios_iap",
    },
  };
  try {
    const res = await fetch(`https://graph.facebook.com/v22.0/${FB_PIXEL_ID}/events?access_token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [eventData] }),
    });
    const result = await res.json();
    console.log(`[fb-capi] Purchase (mobile) sent: events_received=${result.events_received ?? 0}`, result.error || "");
  } catch (err) {
    console.error(`[fb-capi] Purchase (mobile) error:`, err);
  }
}
