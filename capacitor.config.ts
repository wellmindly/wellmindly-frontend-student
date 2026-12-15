import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.wellmindly.app',
  appName: 'WellMindly',
  webDir: 'dist',
  // Brand paper behind the webview, so nothing flashes white between the
  // splash and the first paint, or behind the keyboard while it animates.
  backgroundColor: '#F7F9F7',
  ios: {
    // The page handles the notch and home indicator itself with
    // env(safe-area-inset-*); the scroll view must not add its own inset.
    contentInset: 'never',
  },
  // Production talks only to https://api.wellmindly.com, so plain-HTTP and
  // mixed content stay off in the store build.
  server: {
    androidScheme: 'https',
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    // Native Google Sign-In via Android Credential Manager. Google and Apple are
    // bundled; Apple is used on iOS only (its button and initialize call are gated
    // on the iOS platform). The web client ID is passed at runtime
    // (SocialLogin.initialize); Android OAuth clients (package + SHA-1) live only
    // in Google Cloud Console.
    SocialLogin: {
      providers: {
        google: true,
        facebook: false,
        apple: true,
        twitter: false,
      },
      logLevel: 1,
    },
    // Held up until React paints its first frame (hidden from JS in App.tsx),
    // so the cold start never flashes a blank white webview. Calm brand paper,
    // no spinner - the same tone as the in-app AppSplash that follows it.
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#F7F9F7',
      showSpinner: false,
      androidSpinnerStyle: 'small',
      splashFullScreen: true,
      splashImmersive: false,
    },
    // Capacitor core's SystemBars (there is no @capacitor/status-bar here):
    // dark icons for the light app surface from the first frame, before
    // initNativeShell() runs, and real inset values in --safe-area-inset-* on
    // Android WebViews that misreport env(safe-area-inset-*).
    SystemBars: {
      insetsHandling: 'css',
      style: 'LIGHT',
    },
    // Resize the whole webview when the keyboard opens so inputs and the fixed
    // bottom nav stay above it. iOS reads `resize`; on Android the activity's
    // adjustResize plus SystemBars (which pads the window by the keyboard's
    // inset) do it. `resizeOnFullScreen` is left out: with SystemBars present
    // it does nothing, and Capacitor warns against setting it.
    Keyboard: {
      resize: 'native',
      style: 'LIGHT',
    },
  },
};

export default config;
