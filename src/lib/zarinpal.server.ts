/** ZarinPal v4 REST gateway. Amounts in Toman (IRT). */

export class GatewayError extends Error {}

function host(sandbox: boolean) {
  return sandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
}

export function getMerchantId(): string {
  const id = process.env["ZARINPAL_MERCHANT_ID"];
  if (!id || id.trim().length < 30)
    throw new GatewayError("درگاه پرداخت پیکربندی نشده است. شناسه پذیرنده زرین‌پال ثبت نشده.");
  return id.trim();
}

async function call(
  sandbox: boolean,
  path: "request" | "verify",
  payload: Record<string, unknown>,
) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${host(sandbox)}/pg/v4/payment/${path}.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: Record<string, unknown> | [];
      errors?: Record<string, unknown> | [];
    };
    return json;
  } catch (e) {
    console.error("[zarinpal] network error", e);
    throw new GatewayError("ارتباط با درگاه پرداخت برقرار نشد. لطفاً دوباره تلاش کنید.");
  } finally {
    clearTimeout(t);
  }
}

export async function zarinpalRequest(opts: {
  sandbox: boolean;
  amount: number;
  description: string;
  callbackUrl: string;
  mobile?: string | null;
  email?: string | null;
}) {
  const json = await call(opts.sandbox, "request", {
    merchant_id: getMerchantId(),
    amount: opts.amount,
    currency: "IRT",
    description: opts.description.slice(0, 250),
    callback_url: opts.callbackUrl,
    metadata: { mobile: opts.mobile ?? undefined, email: opts.email ?? undefined },
  });
  const data = (Array.isArray(json.data) ? {} : json.data) ?? {};
  const code = Number(data["code"]);
  const authority = String(data["authority"] ?? "");
  if (code !== 100 || !authority) {
    const errCode = Array.isArray(json.errors) ? undefined : json.errors?.["code"];
    console.error("[zarinpal] request failed", json);
    throw new GatewayError(`درگاه پرداخت درخواست را نپذیرفت (کد ${errCode ?? code ?? "?"})`);
  }
  return { authority, redirectUrl: `${host(opts.sandbox)}/pg/StartPay/${authority}`, raw: json };
}

export async function zarinpalVerify(opts: {
  sandbox: boolean;
  amount: number;
  authority: string;
}) {
  const json = await call(opts.sandbox, "verify", {
    merchant_id: getMerchantId(),
    amount: opts.amount,
    authority: opts.authority,
  });
  const data = (Array.isArray(json.data) ? {} : json.data) ?? {};
  const code = Number(data["code"]);
  const ok = code === 100 || code === 101;
  return {
    ok,
    code,
    refId: data["ref_id"] != null ? String(data["ref_id"]) : null,
    cardPan: data["card_pan"] != null ? String(data["card_pan"]) : null,
    raw: json,
  };
}
