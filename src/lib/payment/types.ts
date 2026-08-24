import type { PaymentStatus } from "@/types/database";

export interface CreatePaymentInput {
  orderId: string;
  amount: number;
  customerName?: string;
}

export interface CreatePaymentResult {
  providerOrderId: string;
  qrisPayload: string;
  qrisUrl?: string | null;
  expiresAt: number;
  raw: Record<string, unknown>;
}

export interface ProviderWebhookInput {
  body: Record<string, unknown>;
}

export interface VerifiedPaymentEvent {
  orderId: string;
  providerOrderId: string;
  status: PaymentStatus;
  grossAmount: number;
  raw: Record<string, unknown>;
}

export interface ProviderPaymentStatus {
  orderId: string;
  status: PaymentStatus;
  grossAmount: number;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  createQrisPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyWebhook(input: ProviderWebhookInput): Promise<VerifiedPaymentEvent>;
  getPaymentStatus(providerOrderId: string): Promise<ProviderPaymentStatus>;
  expirePayment?(providerOrderId: string): Promise<void>;
}
