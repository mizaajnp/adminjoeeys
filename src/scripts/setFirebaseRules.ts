import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getAdminApp } from "../lib/firebase/admin";

async function setFirebaseRules() {
  const required = ["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "FIREBASE_DATABASE_URL"];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Konfigurasi Firebase belum lengkap: ${missing.join(", ")}`);

  const source = JSON.parse(readFileSync(resolve(process.cwd(), "database.rules.json"), "utf8"));
  if (source.rules?.[".read"] !== false || source.rules?.[".write"] !== false ||
      !source.rules?.qrisgateInbox?.[".indexOn"]?.includes("processedAt")) {
    throw new Error("Rules harus membatasi akses klien dan menyertakan indeks qrisgateInbox.processedAt");
  }

  const app = getAdminApp();
  try {
    const db = app.database();
    await db.setRules(source);
    await db.ref("qrisgateInbox").orderByChild("processedAt").equalTo(null).limitToFirst(100).get();
    console.log("Rules Firebase diterapkan. Query inbox dengan indeks processedAt berhasil.");
  } finally {
    await app.delete();
  }
}

setFirebaseRules().catch((error: unknown) => {
  console.error("[FIREBASE_RULES_ERROR]", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});
