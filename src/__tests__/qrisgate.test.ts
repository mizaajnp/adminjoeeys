import { createHmac } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QrisgatePaymentProvider, verifyQrisgateSignature } from "@/lib/payment/qrisgate";
import { providerPngDataUrl } from "./fixtures/qrImage";

const secret = "test-webhook-secret";
const now = Date.parse("2026-11-23T10:00:00.000Z");
const timestamp = String(now / 1000);
const raw = Buffer.from('{ "external_order_id": "TG-20261123-ABC123", "nama": "Pembeli é" }\n');
const sign = (body: Buffer, ts = timestamp, mode = "timestamp") => createHmac("sha256", secret)
  .update(mode === "timestamp" ? Buffer.concat([Buffer.from(`${ts}.`), body]) : body).digest("hex");

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("QRISGate webhook HMAC", () => {
  it("accepts the documented timestamp-bound signature and optional sha256 prefix", () => {
    expect(verifyQrisgateSignature(raw, sign(raw), timestamp, secret, now)).toBe(true);
    expect(verifyQrisgateSignature(raw, `sha256=${sign(raw)}`, timestamp, secret, now)).toBe(true);
  });
  it("accepts the integration brief's raw-body HMAC", () => {
    expect(verifyQrisgateSignature(raw, sign(raw, timestamp, "raw"), timestamp, secret, now)).toBe(true);
  });
  it("rejects altered bytes, including JSON whitespace and UTF-8", () => {
    const changed = Buffer.from(JSON.stringify(JSON.parse(raw.toString())));
    expect(verifyQrisgateSignature(changed, sign(raw), timestamp, secret, now)).toBe(false);
    expect(verifyQrisgateSignature(Buffer.concat([raw, Buffer.from(" ")]), sign(raw), timestamp, secret, now)).toBe(false);
  });
  it.each([null, "", "nope", "0".repeat(63), "g".repeat(64), "aa".repeat(33)])("rejects malformed digest %s without throwing", (sig) => {
    expect(verifyQrisgateSignature(raw, sig, timestamp, secret, now)).toBe(false);
  });
  it.each([null, "", "NaN", "Infinity", "1e9", "-1", "123.5"])('rejects malformed timestamp "%s"', (ts) => {
    expect(verifyQrisgateSignature(raw, sign(raw), ts, secret, now)).toBe(false);
  });
  it.each([-301, 301])("rejects timestamps outside the window (%i seconds)", (offset) => {
    const ts = String(now / 1000 + offset);
    expect(verifyQrisgateSignature(raw, sign(raw, ts), ts, secret, now)).toBe(false);
  });
  it.each([-300, 300])("accepts the window boundary (%i seconds)", (offset) => {
    const ts = String(now / 1000 + offset);
    expect(verifyQrisgateSignature(raw, sign(raw, ts), ts, secret, now)).toBe(true);
  });
  it("rejects wrong/missing secret and a modified signed timestamp", () => {
    expect(verifyQrisgateSignature(raw, sign(raw), timestamp, "wrong", now)).toBe(false);
    expect(verifyQrisgateSignature(raw, sign(raw), timestamp, "", now)).toBe(false);
    expect(verifyQrisgateSignature(raw, sign(raw), String(now / 1000 + 1), secret, now)).toBe(false);
  });
});

describe("QRISGate server API adapter", () => {
  const provider = new QrisgatePaymentProvider();
  const input = { orderId: "TG-20261123-ABC123", amount: 1, customerName: "Pembeli", returnUrl: "https://t.me/store_bot" };
  beforeEach(() => {
    vi.stubEnv("QRISGATE_API_KEY", "test-api-key");
    vi.stubEnv("QRISGATE_BASE_URL", "https://qrisgate.web.id");
  });
  const checkout = () => ({ transaction_id: "trx_test", external_order_id: input.orderId,
    total_amount: 21, unique_code: 20, qr_string: null,
    checkout_url: "https://qrisgate.web.id/pay/trx_test", expires_at: new Date(Date.now() + 900_000).toISOString() });
  it("posts an integer amount of Rp1 with Bearer auth and preserves the provider's unique code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ success: true, data: checkout() }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await provider.createPayment({ ...input, paymentMethod: "BANK_TRANSFER", bankCode: "BCA" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://qrisgate.web.id/api/v1/transactions");
    expect(init.headers.Authorization).toBe("Bearer test-api-key");
    expect(JSON.parse(init.body)).toEqual({ external_order_id: input.orderId, amount: 1, customer_name: "Pembeli", return_url: input.returnUrl, payment_method: "BANK_TRANSFER", bank_code: "BCA" });
    expect(result.total_amount).toBe(21);
  });
  it("never simulates a paid transaction when credentials are missing", async () => {
    vi.stubEnv("QRISGATE_API_KEY", "");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(provider.createPayment(input)).rejects.toThrow("QRISGATE_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("omits the optional return URL when it is unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: checkout() }));
    vi.stubGlobal("fetch", fetchMock);
    await provider.createPayment({ ...input, returnUrl: undefined });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("return_url");
  });
  it("requests the provider PNG for a QRIS payment and returns it unchanged", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: {
      ...checkout(), payment_method: "QRIS", qr_image_base64: providerPngDataUrl,
    } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await provider.createPayment({ ...input, paymentMethod: "QRIS", includeQrImage: true });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      payment_method: "QRIS", include_qr_image: true, amount: 1,
    });
    expect(result.qr_image_base64).toBe(providerPngDataUrl);
  });
  it("rejects a webhook secret configured as the API key before making any request", async () => {
    vi.stubEnv("QRISGATE_API_KEY", "whsec_test_only");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(provider.createPayment(input)).rejects.toThrow("bukan webhook secret");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects identical API key and webhook secret before making any request", async () => {
    vi.stubEnv("QRISGATE_WEBHOOK_SECRET", "test-api-key");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(provider.createPayment(input)).rejects.toThrow("bukan webhook secret");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([0, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1])("rejects non-integer/unsafe IDR %s", async (amount) => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(provider.createPayment({ ...input, amount })).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([400, 402])("surfaces HTTP %i without retrying", async (status) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status })); vi.stubGlobal("fetch", fetchMock);
    await expect(provider.createPayment(input)).rejects.toMatchObject({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("retries 429 with backoff and preserves external_order_id", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ data: checkout() }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = provider.createPayment(input);
    await vi.advanceTimersByTimeAsync(500);
    expect((await pending).transaction_id).toBe("trx_test");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].body).toBe(fetchMock.mock.calls[1][1].body);
  });
  it("defers a long Retry-After to the caller", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 429, headers: { "retry-after": "60" } })));
    await expect(provider.createPayment(input)).rejects.toMatchObject({ status: 429, retryAfterMs: 60_000 });
  });
  it("fetches status by transaction ID with Authorization and no caching", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: { transaction_id: "trx_test", external_order_id: input.orderId, total_amount: 21, status: "PENDING" } }));
    vi.stubGlobal("fetch", fetchMock);
    await provider.getPaymentStatus("trx_test");
    expect(fetchMock).toHaveBeenCalledWith("https://qrisgate.web.id/api/v1/transactions/trx_test", expect.objectContaining({ method: "GET", cache: "no-store", headers: expect.objectContaining({ Authorization: "Bearer test-api-key" }) }));
  });
  it("rejects checkout responses with an inconsistent total or foreign checkout URL", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: { ...checkout(), total_amount: 999 } })));
    await expect(provider.createPayment(input)).rejects.toThrow();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: { ...checkout(), checkout_url: "https://attacker.example/pay" } })));
    await expect(provider.createPayment(input)).rejects.toThrow();
  });
});
