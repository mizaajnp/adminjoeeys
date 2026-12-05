import { describe, it, expect } from "vitest";
import { GET } from "@/app/api/webhooks/qrisgate/route";

describe("Webhook & Fulfillment Layer", () => {
  it("responds to GET on QRISGate webhook route", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe("active");
    expect(data.service).toBe("qrisgate-payment-webhook");
  });
});
