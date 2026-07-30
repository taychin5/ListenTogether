export interface VerifiedAuthToken {
  uid: string;
}

export type VerifyFirebaseIdToken = (idToken: string) => Promise<VerifiedAuthToken>;

export function getBearerToken(req: Request): string | null {
  const authorization = req.headers.get("authorization");
  if (!authorization) return null;

  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match?.[1] ?? null;
}

function hasFirebaseAdminConfig() {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.FIREBASE_CONFIG,
  );
}

export function createFirebaseAuthVerifier(): VerifyFirebaseIdToken {
  return async (idToken) => {
    if (!hasFirebaseAdminConfig()) {
      throw new Error(
        "Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON, GOOGLE_APPLICATION_CREDENTIALS, or FIREBASE_CONFIG.",
      );
    }

    const [{ cert, getApps, initializeApp }, { getAuth }] = await Promise.all([
      import("firebase-admin/app"),
      import("firebase-admin/auth"),
    ]);

    if (getApps().length === 0) {
      if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        initializeApp({
          credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)),
        });
      } else {
        initializeApp();
      }
    }

    const decodedToken = await getAuth().verifyIdToken(idToken);
    return { uid: decodedToken.uid };
  };
}
