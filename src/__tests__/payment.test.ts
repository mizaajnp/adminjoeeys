import { describe, it, expect } from "vitest";
import { MidtransPaymentProvider } from "@/lib/payment/midtrans";

describe("Midtrans Payment Provider Adapter", () => {
  const provider = new MidtransPaymentProvider("test_server_key_123", false);

  it("normalizes Midtrans status strings accurately", () => {
    expect(provider.normalizeStatus("settlement")).toBe("SETTLEMENT");
    expect(provider.normalizeStatus("capture", "accept")).toBe("SETTLEMENT");
    expect(provider.normalizeStatus("capture", "challenge")).toBe("REVIEW");
    expect(provider.normalizeStatus("pending")).toBe("PENDING");
    expect(provider.normalizeStatus("expire")).toBe("EXPIRED");
    expect(provider.normalizeStatus("cancel")).toBe("CANCELLED");
    expect(provider.normalizeStatus("deny")).toBe("DENIED");
  });

  it("computes and verifies SHA-512 signature correctly", () => {
    const orderId = "TG-20260824-TEST01";
    const statusCode = "200";
    const grossAmount = "35000.00";
    const serverKey = "test_server_key_123";

    // Expected signature from crypto SHA-512 formula
    const crypto = require("crypto");
    const raw = `${orderId}${statusCode}${grossAmount}${serverKey}`;
    const expectedSig = crypto.createHash("sha512").update(raw).digest("hex");

    const isValid = provider.verifySignature(orderId, statusCode, grossAmount, expectedSig);
    expect(isValid).toBe(true);

    const isInvalid = provider.verifySignature(orderId, statusCode, grossAmount, "wrong_signature");
    expect(isInvalid).toBe(false);
  });
});
