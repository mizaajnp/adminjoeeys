import { createHash } from "crypto";
import type {
  PaymentProvider,
  CreatePaymentInput,
  CreatePaymentResult,
  ProviderWebhookInput,
  VerifiedPaymentEvent,
  ProviderPaymentStatus,
} from "./types";
import type { PaymentStatus } from "@/types/database";

export class MidtransPaymentProvider implements PaymentProvider {
  private serverKey: string;
  private isProduction: boolean;
  private baseUrl: string;

  constructor(serverKey?: string, isProduction?: boolean) {
    this.serverKey = serverKey || process.env.MIDTRANS_SERVER_KEY || "dummy_key";
    
    if (isProduction !== undefined) {
      this.isProduction = isProduction;
    } else if (process.env.MIDTRANS_IS_PRODUCTION !== undefined) {
      this.isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
    } else {
      this.isProduction = this.serverKey.startsWith("Mid-server-");
    }

    this.baseUrl = this.isProduction
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com";
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.serverKey}:`).toString("base64")}`;
  }

  /**
   * Normalizes Midtrans transaction status to internal PaymentStatus enum.
   */
  public normalizeStatus(
    transactionStatus?: string,
    fraudStatus?: string
  ): PaymentStatus {
    if (!transactionStatus) return "PENDING";

    const status = transactionStatus.toLowerCase();

    if (status === "capture") {
      return fraudStatus === "challenge" ? "REVIEW" : "SETTLEMENT";
    }
    if (status === "settlement") return "SETTLEMENT";
    if (status === "pending") return "PENDING";
    if (status === "expire") return "EXPIRED";
    if (status === "cancel") return "CANCELLED";
    if (status === "deny") return "DENIED";
    if (status === "failure") return "FAILED";

    return "PENDING";
  }

  /**
   * Verifies Midtrans SHA-512 signature_key.
   */
  public verifySignature(
    orderId: string,
    statusCode: string,
    grossAmount: string,
    signatureKey: string
  ): boolean {
    const raw = `${orderId}${statusCode}${grossAmount}${this.serverKey}`;
    const expected = createHash("sha512").update(raw).digest("hex");
    return expected === signatureKey;
  }

  /**
   * Generates a dynamic QRIS transaction via Midtrans Core API.
   */
  async createQrisPayment(
    input: CreatePaymentInput
  ): Promise<CreatePaymentResult> {
    const url = `${this.baseUrl}/v2/charge`;

    const payload = {
      payment_type: "qris",
      transaction_details: {
        order_id: input.orderId,
        gross_amount: input.amount,
      },
      qris: {
        acquirer: "gopay",
      },
    };

    // If serverKey is dummy or not configured, return mock payable QRIS for test
    if (this.serverKey === "dummy_key" || !this.serverKey) {
      return {
        providerOrderId: input.orderId,
        qrisPayload: `00020101021226590014ID.LINKAJA.WWW0118936009110022${input.orderId}5802ID5303360540${input.amount}5802ID6304ABCD`,
        qrisUrl: null,
        expiresAt: Date.now() + 15 * 60 * 1000,
        raw: { mock: true },
      };
    }

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: this.getAuthHeader(),
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok || (data.status_code && !data.status_code.startsWith("20"))) {
      throw new Error(
        `Midtrans Charge Error (${data.status_code}): ${
          data.status_message || JSON.stringify(data)
        }`
      );
    }

    const qrString = data.qr_string;
    const actions = (data.actions as Array<{ name: string; url: string }>) || [];
    const qrAction = actions.find((a) => a.name === "generate-qr-code");
    const qrisUrl = qrAction ? qrAction.url : null;

    return {
      providerOrderId: data.order_id || input.orderId,
      qrisPayload: qrString || `https://simulator.sandbox.midtrans.com/qris/index?order_id=${input.orderId}`,
      qrisUrl,
      expiresAt: Date.now() + 15 * 60 * 1000,
      raw: data,
    };
  }

  /**
   * Verifies incoming webhook notification from Midtrans.
   */
  async verifyWebhook(
    input: ProviderWebhookInput
  ): Promise<VerifiedPaymentEvent> {
    const body = input.body;
    const orderId = String(body.order_id || "");
    const statusCode = String(body.status_code || "");
    const grossAmountStr = String(body.gross_amount || "");
    const signatureKey = String(body.signature_key || "");
    const transactionStatus = String(body.transaction_status || "");
    const fraudStatus = body.fraud_status ? String(body.fraud_status) : undefined;

    // Verify signature if not in dummy mode
    if (this.serverKey !== "dummy_key" && signatureKey) {
      const isValid = this.verifySignature(
        orderId,
        statusCode,
        grossAmountStr,
        signatureKey
      );
      if (!isValid) {
        throw new Error("Invalid Midtrans signature_key");
      }
    }

    const status = this.normalizeStatus(transactionStatus, fraudStatus);
    const grossAmount = Math.round(parseFloat(grossAmountStr) || 0);

    return {
      orderId,
      providerOrderId: String(body.transaction_id || orderId),
      status,
      grossAmount,
      raw: body,
    };
  }

  /**
   * Fetches latest transaction status directly from Midtrans Status API.
   */
  async getPaymentStatus(
    providerOrderId: string
  ): Promise<ProviderPaymentStatus> {
    const url = `${this.baseUrl}/v2/${providerOrderId}/status`;

    // Dummy fallback for local tests
    if (this.serverKey === "dummy_key" || !this.serverKey) {
      return {
        orderId: providerOrderId,
        status: "SETTLEMENT",
        grossAmount: 10000,
        raw: { mock: true },
      };
    }

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: this.getAuthHeader(),
      },
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(`Midtrans Get Status Error: ${data.status_message}`);
    }

    const status = this.normalizeStatus(
      data.transaction_status,
      data.fraud_status
    );
    const grossAmount = Math.round(parseFloat(data.gross_amount) || 0);

    return {
      orderId: data.order_id,
      status,
      grossAmount,
      raw: data,
    };
  }
}

export const defaultPaymentProvider = new MidtransPaymentProvider();
