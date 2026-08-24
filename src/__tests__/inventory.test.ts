import { describe, it, expect } from "vitest";
import { maskPayload, parseBulkText } from "@/lib/services/inventoryService";

describe("Inventory Service Logic", () => {
  it("masks email/password payloads safely", () => {
    const masked = maskPayload("johndoe@example.com|secretpassword123");
    expect(masked).toContain("jo***@example.com");
    expect(masked).toContain("********");
    expect(masked).not.toContain("secretpassword123");
  });

  it("masks license key payloads safely", () => {
    const masked = maskPayload("ABCD-EFGH-IJKL-MNOP");
    expect(masked.startsWith("ABCD-")).toBe(true);
    expect(masked).toContain("****");
    expect(masked.endsWith("-OP")).toBe(true);
  });

  it("parses multiline bulk text correctly ignoring empty lines", () => {
    const raw = `
      user1@gmail.com|pass1
      
      user2@gmail.com|pass2\r\n
      user3@gmail.com|pass3
    `;

    const parsed = parseBulkText(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toBe("user1@gmail.com|pass1");
    expect(parsed[1]).toBe("user2@gmail.com|pass2");
    expect(parsed[2]).toBe("user3@gmail.com|pass3");
  });
});
