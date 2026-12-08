import admin from "firebase-admin";

export function getAdminApp(): admin.app.App {
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  const databaseURL = process.env.FIREBASE_DATABASE_URL?.trim();

  if (projectId && clientEmail && privateKey) {
    return admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      databaseURL,
    });
  }

  if (process.env.NODE_ENV === "production" &&
      !process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() &&
      !process.env.FIREBASE_DATABASE_EMULATOR_HOST) {
    const missing = [
      !projectId && "FIREBASE_PROJECT_ID",
      !clientEmail && "FIREBASE_CLIENT_EMAIL",
      !privateKey && "FIREBASE_PRIVATE_KEY",
    ].filter(Boolean);
    throw new Error(`Firebase Admin credentials are missing: ${missing.join(", ")}`);
  }

  // Preserve the emulator and explicitly configured Application Default Credentials.
  return admin.initializeApp({
    projectId: projectId || "telestore-dev",
    databaseURL,
  });
}

export function getAdminAuth(): admin.auth.Auth {
  return getAdminApp().auth();
}

export function getAdminDatabase(): admin.database.Database {
  const app = getAdminApp();
  const databaseURL = app.options.databaseURL;
  if (!databaseURL || !/^https?:\/\//i.test(databaseURL) || !URL.canParse(databaseURL)) {
    throw new Error("FIREBASE_DATABASE_URL must be a valid HTTP(S) URL for Firebase Realtime Database");
  }
  return app.database();
}
