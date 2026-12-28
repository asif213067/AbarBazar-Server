import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 300;

export function getSslCommerzBaseUrl(): string {
  return env.SSLCOMMERZ_IS_LIVE
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

export function requireSslCommerzCredentials(): {
  storeId: string;
  storePassword: string;
} {
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
    throw new AppError(
      503,
      "SSLCommerz payment gateway is not configured on this server"
    );
  }

  return {
    storeId: env.SSLCOMMERZ_STORE_ID,
    storePassword: env.SSLCOMMERZ_STORE_PASSWORD,
  };
}

export function requireStripeSecretKey(): string {
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(
      503,
      "Stripe payment gateway is not configured on this server"
    );
  }

  return env.STRIPE_SECRET_KEY;
}

export interface SslCommerzInitResult {
  gatewayPageUrl: string;
  sessionKey: string | null;
  status: string;
}

/**
 * SSLCommerz Limitation:
 * SSLCommerz does not provide an API endpoint to invalidate or expire an
 * already-issued hosted payment session. Our application TTL only marks the
 * local payment attempt as stale/cancelled so the buyer can start a new
 * attempt; if the buyer still completes payment on the old hosted session,
 * our callback handler detects it via order/payment checks and flags it for
 * manual review rather than fulfilling the order twice.
 */
export async function initiateSslCommerzSession(params: {
  transactionId: string;
  amount: number;
  currency: string;
  productName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  customerCity: string;
}): Promise<SslCommerzInitResult> {
  const { storeId, storePassword } = requireSslCommerzCredentials();
  const baseUrl = getSslCommerzBaseUrl();
  const callbackBase = `${env.BETTER_AUTH_URL.replace(/\/$/, "")}/api/v1/payments/sslcommerz`;

  const body = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: params.amount.toFixed(2),
    currency: params.currency,
    tran_id: params.transactionId,
    success_url: `${callbackBase}/success`,
    fail_url: `${callbackBase}/fail`,
    cancel_url: `${callbackBase}/cancel`,
    ipn_url: `${callbackBase}/ipn`,
    shipping_method: "Courier",
    product_name: params.productName.slice(0, 100),
    product_category: "Marketplace",
    product_profile: "general",
    cus_name: params.customerName,
    cus_email: params.customerEmail,
    cus_add1: params.customerAddress,
    cus_city: params.customerCity,
    cus_country: "Bangladesh",
    cus_phone: params.customerPhone,
    ship_name: params.customerName,
    ship_add1: params.customerAddress,
    ship_city: params.customerCity,
    ship_country: "Bangladesh",
    ship_postcode: "1000",
  });

  const response = await fetch(`${baseUrl}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new AppError(502, "Failed to initiate SSLCommerz payment session");
  }

  const data = (await response.json()) as {
    status?: string;
    GatewayPageURL?: string;
    sessionkey?: string;
    failedreason?: string;
  };

  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new AppError(
      502,
      data.failedreason || "SSLCommerz failed to create a payment session"
    );
  }

  return {
    gatewayPageUrl: data.GatewayPageURL,
    sessionKey: data.sessionkey ?? null,
    status: data.status,
  };
}

export interface SslCommerzValidationResult {
  status: string;
  tranId: string;
  valId: string;
  amount: number;
  currency: string;
  bankTranId: string | null;
  cardType: string | null;
}

export async function verifySslCommerzTransaction(
  valId: string
): Promise<SslCommerzValidationResult> {
  const { storeId, storePassword } = requireSslCommerzCredentials();
  const baseUrl = getSslCommerzBaseUrl();

  const url = new URL(`${baseUrl}/validator/api/validationserverAPI.php`);
  url.searchParams.set("val_id", valId);
  url.searchParams.set("store_id", storeId);
  url.searchParams.set("store_passwd", storePassword);
  url.searchParams.set("v", "1");
  url.searchParams.set("format", "json");

  const response = await fetch(url);
  if (!response.ok) {
    throw new AppError(502, "Failed to verify payment with SSLCommerz");
  }

  const data = (await response.json()) as {
    status?: string;
    tran_id?: string;
    val_id?: string;
    amount?: string | number;
    currency?: string;
    bank_tran_id?: string;
    card_type?: string;
  };

  return {
    status: String(data.status ?? ""),
    tranId: String(data.tran_id ?? ""),
    valId: String(data.val_id ?? valId),
    amount: Number(data.amount ?? 0),
    currency: String(data.currency ?? "BDT").toUpperCase(),
    bankTranId: data.bank_tran_id ?? null,
    cardType: data.card_type ?? null,
  };
}

export interface StripeCheckoutSessionResult {
  sessionId: string;
  checkoutUrl: string;
  expiresAt: Date;
}

export async function createStripeCheckoutSession(params: {
  transactionId: string;
  orderId: string;
  productName: string;
  amount: number;
  currency: string;
  customerEmail: string;
  expiresAt: Date;
}): Promise<StripeCheckoutSessionResult> {
  const secretKey = requireStripeSecretKey();
  const clientBase = env.CLIENT_URL.replace(/\/$/, "");
  const unitAmount = Math.round(params.amount * 100);

  const body = new URLSearchParams({
    mode: "payment",
    "allowed_payment_method_types[0]": "card",
    customer_email: params.customerEmail,
    expires_at: String(Math.floor(params.expiresAt.getTime() / 1000)),
    success_url: `${clientBase}/payment/success?orderId=${encodeURIComponent(params.orderId)}&gateway=stripe`,
    cancel_url: `${clientBase}/payment/failed?orderId=${encodeURIComponent(params.orderId)}&gateway=stripe&reason=cancelled`,
    "line_items[0][price_data][currency]": params.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(unitAmount),
    "line_items[0][price_data][product_data][name]": params.productName.slice(
      0,
      100,
    ),
    "line_items[0][quantity]": "1",
    "metadata[transactionId]": params.transactionId,
    "metadata[orderId]": params.orderId,
    "payment_intent_data[metadata][transactionId]": params.transactionId,
    "payment_intent_data[metadata][orderId]": params.orderId,
  });

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new AppError(502, "Failed to create Stripe checkout session");
  }

  const data = (await response.json()) as {
    id?: string;
    url?: string;
    expires_at?: number;
  };
  if (!data.id || !data.url) {
    throw new AppError(502, "Stripe returned an incomplete checkout session");
  }

  return {
    sessionId: data.id,
    checkoutUrl: data.url,
    expiresAt:
      typeof data.expires_at === "number"
        ? new Date(data.expires_at * 1000)
        : params.expiresAt,
  };
}

export type ExpireStripeCheckoutSessionResult =
  | { status: "expired" }
  | { status: "completed" };

/**
 * Expires an open Stripe Checkout Session before a stale local attempt is
 * superseded. If Stripe reports the session is already complete, the caller
 * must not replace it; the normal webhook flow still needs to settle it.
 */
export async function expireStripeCheckoutSession(
  sessionId: string
): Promise<ExpireStripeCheckoutSessionResult> {
  const secretKey = requireStripeSecretKey();
  const encodedSessionId = encodeURIComponent(sessionId);
  const headers = { Authorization: `Bearer ${secretKey}` };

  const expireResponse = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodedSessionId}/expire`,
    {
      method: "POST",
      headers,
    }
  );

  if (expireResponse.ok) {
    return { status: "expired" };
  }

  const sessionResponse = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodedSessionId}`,
    { headers }
  );

  if (sessionResponse.status === 404) {
    return { status: "expired" };
  }

  if (!sessionResponse.ok) {
    throw new AppError(502, "Failed to check Stripe checkout session status");
  }

  const data = (await sessionResponse.json()) as { status?: string };
  if (data.status === "expired") {
    return { status: "expired" };
  }
  if (data.status === "complete") {
    return { status: "completed" };
  }

  throw new AppError(502, "Failed to expire Stripe checkout session");
}

export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string | undefined = env.STRIPE_WEBHOOK_SECRET
): boolean {
  if (!webhookSecret) {
    throw new AppError(
      503,
      "Stripe webhook secret is not configured on this server"
    );
  }

  if (!signatureHeader) {
    return false;
  }

  const parts = signatureHeader.split(",");
  let timestamp: string | null = null;
  const signatures: string[] = [];

  for (const part of parts) {
    const [key, value] = part.split("=", 2);
    if (key === "t" && value) {
      timestamp = value.trim();
    } else if (key === "v1" && value) {
      signatures.push(value.trim());
    }
  }

  if (!timestamp || signatures.length === 0) {
    return false;
  }

  const parsedTimestamp = Number(timestamp);
  if (!Number.isFinite(parsedTimestamp)) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - parsedTimestamp) > STRIPE_WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`;
  const expectedSignature = createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");

  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  return signatures.some((sig) => {
    const sigBuffer = Buffer.from(sig, "utf8");
    return (
      sigBuffer.length === expectedBuffer.length &&
      timingSafeEqual(sigBuffer, expectedBuffer)
    );
  });
}
