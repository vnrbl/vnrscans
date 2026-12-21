export type PaymentGatewayId =
  | "stripe"
  | "paypal"
  | "lemonsqueezy"
  | "khalti"
  | "esewa"
  | "razorpay"
  | "nowpayments";

export type CountryPresetId =
  | "GLOBAL"
  | "NP"
  | "IN"
  | "US_EU_UK"
  | "SEA"
  | "LATAM_AFRICA"
  | "CRYPTO";

export interface PaymentGatewayMeta {
  id: PaymentGatewayId;
  name: string;
  shortLabel: string;
  regions: string;
  currencyHint: string;
  supportsRecurring: boolean;
  description: string;
  requiredSecrets: string[];
  optionalEnv?: string[];
  webhookPath?: string;
}

export interface PaymentConfig {
  country: CountryPresetId;
  defaultGateway: PaymentGatewayId;
  enabledGateways: PaymentGatewayId[];
  nprRate: number;
  inrRate: number;
  lemonVariantMonthly: Record<string, string>;
  lemonVariantYearly: Record<string, string>;
}

export interface GatewayRuntimeStatus {
  configured: boolean;
  webhookConfigured: boolean;
  mode: "live" | "test" | "unconfigured";
}

export const ALL_PAYMENT_GATEWAY_IDS: PaymentGatewayId[] = [
  "stripe",
  "paypal",
  "lemonsqueezy",
  "khalti",
  "esewa",
  "razorpay",
  "nowpayments",
];

export const PAYMENT_GATEWAY_CATALOG: Record<PaymentGatewayId, PaymentGatewayMeta> = {
  stripe: {
    id: "stripe",
    name: "Stripe",
    shortLabel: "Card / Apple Pay",
    regions: "US, UK, EU, CA, AU & 45+ countries",
    currencyHint: "USD",
    supportsRecurring: true,
    description: "Global cards, Apple Pay, Google Pay, promo codes & 1-click billing portal.",
    requiredSecrets: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
    webhookPath: "/api/vip/webhook",
  },
  paypal: {
    id: "paypal",
    name: "PayPal",
    shortLabel: "PayPal",
    regions: "200+ countries worldwide",
    currencyHint: "USD",
    supportsRecurring: false,
    description: "PayPal balance, debit & credit cards accepted across almost every region.",
    requiredSecrets: ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"],
    optionalEnv: ["PAYPAL_MODE=sandbox|live"],
  },
  lemonsqueezy: {
    id: "lemonsqueezy",
    name: "Lemon Squeezy",
    shortLabel: "Global Tax-Handled",
    regions: "Worldwide (Merchant of Record)",
    currencyHint: "USD",
    supportsRecurring: true,
    description: "Best when Stripe is unavailable in your country — handles global tax & payouts.",
    requiredSecrets: ["LEMONSQUEEZY_API_KEY", "LEMONSQUEEZY_STORE_ID", "LEMONSQUEEZY_WEBHOOK_SECRET"],
    webhookPath: "/api/vip/webhooks/lemonsqueezy",
  },
  khalti: {
    id: "khalti",
    name: "Khalti",
    shortLabel: "Khalti (NPR)",
    regions: "Nepal",
    currencyHint: "NPR",
    supportsRecurring: false,
    description: "Instant local wallet, eBanking & mobile banking payments across Nepal.",
    requiredSecrets: ["KHALTI_SECRET_KEY"],
    optionalEnv: ["KHALTI_MODE=sandbox|live"],
  },
  esewa: {
    id: "esewa",
    name: "eSewa",
    shortLabel: "eSewa (NPR)",
    regions: "Nepal",
    currencyHint: "NPR",
    supportsRecurring: false,
    description: "Nepal's most popular digital wallet via signed eSewa ePay v2 checkout.",
    requiredSecrets: ["ESEWA_PRODUCT_CODE", "ESEWA_SECRET_KEY"],
    optionalEnv: ["ESEWA_MODE=sandbox|live"],
  },
  razorpay: {
    id: "razorpay",
    name: "Razorpay",
    shortLabel: "UPI / Cards (INR)",
    regions: "India",
    currencyHint: "INR",
    supportsRecurring: false,
    description: "UPI, Google Pay, PhonePe, NetBanking & Indian cards via hosted Payment Links.",
    requiredSecrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
  },
  nowpayments: {
    id: "nowpayments",
    name: "NOWPayments Crypto",
    shortLabel: "Crypto (USDT/BTC)",
    regions: "Borderless Worldwide",
    currencyHint: "USD / Crypto",
    supportsRecurring: false,
    description: "Accept USDT, BTC, ETH, LTC & 200+ coins from anywhere with zero bank limits.",
    requiredSecrets: ["NOWPAYMENTS_API_KEY"],
  },
};

export interface CountryPreset {
  id: CountryPresetId;
  label: string;
  description: string;
  defaultGateway: PaymentGatewayId;
  enabledGateways: PaymentGatewayId[];
}

export const COUNTRY_PAYMENT_PRESETS: CountryPreset[] = [
  {
    id: "GLOBAL",
    label: "International (Global Mix)",
    description: "Stripe + PayPal + Lemon Squeezy + Crypto",
    defaultGateway: "stripe",
    enabledGateways: ["stripe", "paypal", "lemonsqueezy", "nowpayments"],
  },
  {
    id: "NP",
    label: "Nepal (NP)",
    description: "Khalti & eSewa (NPR) + Lemon Squeezy + Crypto for global readers",
    defaultGateway: "khalti",
    enabledGateways: ["khalti", "esewa", "lemonsqueezy", "nowpayments"],
  },
  {
    id: "IN",
    label: "India (IN)",
    description: "Razorpay (UPI/INR) + PayPal + Lemon Squeezy + Crypto",
    defaultGateway: "razorpay",
    enabledGateways: ["razorpay", "paypal", "lemonsqueezy", "nowpayments"],
  },
  {
    id: "US_EU_UK",
    label: "US / UK / EU / CA / AU",
    description: "Stripe (Cards, Apple Pay, Google Pay) + PayPal",
    defaultGateway: "stripe",
    enabledGateways: ["stripe", "paypal"],
  },
  {
    id: "SEA",
    label: "Southeast Asia (PH / ID / MY / VN / TH)",
    description: "Lemon Squeezy + PayPal + Crypto",
    defaultGateway: "lemonsqueezy",
    enabledGateways: ["lemonsqueezy", "paypal", "nowpayments"],
  },
  {
    id: "LATAM_AFRICA",
    label: "LATAM & Africa",
    description: "Lemon Squeezy + PayPal + Crypto",
    defaultGateway: "lemonsqueezy",
    enabledGateways: ["lemonsqueezy", "paypal", "nowpayments"],
  },
  {
    id: "CRYPTO",
    label: "Borderless (Crypto Only)",
    description: "NOWPayments (USDT, BTC, ETH, LTC)",
    defaultGateway: "nowpayments",
    enabledGateways: ["nowpayments"],
  },
];

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  country: "GLOBAL",
  defaultGateway: "stripe",
  enabledGateways: ["stripe", "paypal"],
  nprRate: 135,
  inrRate: 84,
  lemonVariantMonthly: {},
  lemonVariantYearly: {},
};

const VALID_GATEWAYS = new Set<PaymentGatewayId>(ALL_PAYMENT_GATEWAY_IDS);
const VALID_COUNTRIES = new Set<CountryPresetId>(COUNTRY_PAYMENT_PRESETS.map((c) => c.id));

function cleanStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" && v.trim()) {
      out[k] = v.trim();
    }
  }
  return out;
}

export function normalizePaymentConfig(raw: unknown): PaymentConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_PAYMENT_CONFIG;
  const obj = raw as Record<string, unknown>;

  const country = VALID_COUNTRIES.has(obj.country as CountryPresetId)
    ? (obj.country as CountryPresetId)
    : DEFAULT_PAYMENT_CONFIG.country;

  const rawEnabled = Array.isArray(obj.enabledGateways) ? obj.enabledGateways : [];
  const enabledGateways = Array.from(
    new Set(
      rawEnabled
        .map((g) => String(g).trim().toLowerCase() as PaymentGatewayId)
        .filter((g) => VALID_GATEWAYS.has(g))
    )
  );
  const safeEnabled =
    enabledGateways.length > 0 ? enabledGateways : DEFAULT_PAYMENT_CONFIG.enabledGateways;

  const rawDefault = String(obj.defaultGateway || "").trim().toLowerCase() as PaymentGatewayId;
  const defaultGateway =
    VALID_GATEWAYS.has(rawDefault) && safeEnabled.includes(rawDefault)
      ? rawDefault
      : safeEnabled[0];

  const nprRate = Number(obj.nprRate);
  const inrRate = Number(obj.inrRate);

  return {
    country,
    defaultGateway,
    enabledGateways: safeEnabled,
    nprRate: Number.isFinite(nprRate) && nprRate > 0 ? nprRate : 135,
    inrRate: Number.isFinite(inrRate) && inrRate > 0 ? inrRate : 84,
    lemonVariantMonthly: cleanStringRecord(obj.lemonVariantMonthly),
    lemonVariantYearly: cleanStringRecord(obj.lemonVariantYearly),
  };
}

export function formatLocalCurrencyEstimate(
  usdCents: number,
  gateway: PaymentGatewayId,
  config: PaymentConfig
): string | null {
  const usd = Number(usdCents || 0) / 100;
  if (usd <= 0) return null;
  if (gateway === "khalti" || gateway === "esewa") {
    return `≈ NPR ${Math.round(usd * config.nprRate).toLocaleString()}`;
  }
  if (gateway === "razorpay") {
    return `≈ ₹${Math.round(usd * config.inrRate).toLocaleString()}`;
  }
  return null;
}
