# R8/ProGuard rules for the release build (minifyEnabled + shrinkResources are on).
# Capacitor and the social-login plugin also ship consumer rules; the rules below
# are the ones this app depends on, kept explicit so an upgrade cannot silently drop
# them. Verify every release build on a device (docs/ANDROID_RELEASE.md).

# Annotations and generics are read at runtime: Capacitor finds plugin methods by
# @PluginMethod / @CapacitorPlugin, and JSON handling relies on Signature.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# WebView JavaScript interfaces. Capacitor registers CapacitorHttp and CapacitorCookies
# with addJavascriptInterface (CapacitorHttp is enabled in capacitor.config.ts). Only
# @JavascriptInterface methods are reachable from JS, and R8 would otherwise rename or
# strip them, which breaks every native HTTP call.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Capacitor plugin discovery. The bridge loads plugin classes by name from
# capacitor.plugins.json and calls @PluginMethod methods by reflection.
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.PluginMethod public <methods>;
}
-keep @interface com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.PluginMethod { *; }

# Official Capacitor plugins in use: app, filesystem, haptics, keyboard, share,
# splash-screen. Kept as a package so a renamed plugin class cannot break the bridge.
-keep class com.capacitorjs.plugins.** { *; }

# The app's own entry point (named in AndroidManifest.xml).
-keep class com.wellmindly.app.MainActivity { *; }

# @capgo/capacitor-social-login (native Google Sign-In). Its Credential Manager,
# Google ID and play-services-auth dependencies are loaded reflectively; the plugin's
# consumer rules cover its own package, these cover the libraries it calls into.
-keep class ee.forgr.capacitor.social.login.** { *; }
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class com.google.android.gms.auth.** { *; }

# Readable crash stack traces in Play Console (upload mapping.txt with the bundle):
# keep line numbers, hide the original source file names.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
