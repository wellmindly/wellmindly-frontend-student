// The Google OAuth *web* client ID is public by design — it ships to the client
// in both the web bundle and the Android build either way, so it is not a secret.
// The bundled ID is WellMindly's production web client: its Google Cloud project
// also holds the Android OAuth clients registered for the Play signing SHA-1, so
// native Google sign-in in the store build needs exactly this ID.
// VITE_GOOGLE_CLIENT_ID overrides it per environment; both the
// web (@react-oauth/google) and native (@capgo/capacitor-social-login)
// sign-in paths read config.googleClientId so they can never drift apart.
const PRODUCTION_GOOGLE_WEB_CLIENT_ID =
  '942167444638-jcpvjkm9j14lqj29lvn3gbcnju4nf5pt.apps.googleusercontent.com';

const envGoogleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const envGaMeasurementId = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
const envClarityProjectId = import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined;

export const config = {
  enableWriteMindly: import.meta.env.VITE_ENABLE_WRITEMINDLY !== 'false',
  /** Resolved Google OAuth web client ID (env override, else the bundled production web client). */
  googleClientId: envGoogleClientId || PRODUCTION_GOOGLE_WEB_CLIENT_ID,
  /** Google OAuth iOS client ID (VITE_GOOGLE_IOS_CLIENT_ID); required for native Google sign-in on iOS. */
  googleIosClientId: ((import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined) || '').trim(),
  /** True when VITE_GOOGLE_CLIENT_ID was supplied for this build (vs. the bundled production client). */
  googleClientIdFromEnv: Boolean(envGoogleClientId),
  /** Google Analytics 4 Measurement ID (e.g. G-XXXXXXXXXX) */
  gaMeasurementId: (envGaMeasurementId || '').trim(),
  /** Microsoft Clarity Project ID (e.g. abcdef1234) */
  clarityProjectId: (envClarityProjectId || '').trim(),
};

