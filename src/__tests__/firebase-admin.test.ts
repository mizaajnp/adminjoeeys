import { generateKeyPairSync } from "node:crypto";
import admin from "firebase-admin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAdminApp, getAdminDatabase } from "@/lib/firebase/admin";

describe("Firebase Admin configuration", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("GOOGLE_APPLICATION_CREDENTIALS", undefined);
    vi.stubEnv("FIREBASE_DATABASE_EMULATOR_HOST", undefined);
    vi.stubEnv("FIREBASE_PROJECT_ID", "test-project");
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "firebase@test-project.iam.gserviceaccount.com");
    vi.stubEnv("FIREBASE_PRIVATE_KEY", undefined);
    vi.stubEnv("FIREBASE_DATABASE_URL", "https://test-project-default-rtdb.firebaseio.com");
  });

  afterEach(async () => {
    await Promise.all(admin.apps.map((app) => app?.delete()));
    vi.unstubAllEnvs();
  });

  it("reports missing production credentials before initializing Firebase", () => {
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "");
    vi.stubEnv("FIREBASE_PRIVATE_KEY", " ");
    expect(() => getAdminDatabase()).toThrow(
      "Firebase Admin credentials are missing: FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY",
    );
    expect(admin.apps).toHaveLength(0);
  });

  it.each([undefined, "", "not-a-url"])("rejects an invalid database URL (%s)", (url) => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("FIREBASE_DATABASE_URL", url);
    expect(() => getAdminDatabase()).toThrow("FIREBASE_DATABASE_URL");
  });

  it("accepts an escaped service account key and a database URL with surrounding whitespace", () => {
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    vi.stubEnv("FIREBASE_PRIVATE_KEY", privateKey.replace(/\n/g, "\\n"));
    vi.stubEnv("FIREBASE_DATABASE_URL", " https://test-project-default-rtdb.firebaseio.com ");

    expect(getAdminApp().options.credential).toBeDefined();
    expect(getAdminDatabase().ref().toString()).toBe("https://test-project-default-rtdb.firebaseio.com/");
  });
});
