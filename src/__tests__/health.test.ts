import { describe, it, expect } from "vitest";
import { GET } from "@/app/api/health/route";

describe("Health Check API", () => {
  it("returns status ok and timestamp", async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("telegram-autostore");
    expect(typeof body.timestamp).toBe("number");
  });
});
