package ng.projectsignal.app;

import android.app.Activity;
import android.content.Context;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    public static final String SCREENSHOT_PREFERENCES = "project_signal_privacy";
    public static final String SCREENSHOTS_ALLOWED_KEY = "signal:screenshots_allowed";
    // Screenshots are allowed everywhere by default. Only the routes below hold
    // secrets a capture would leak, so they force FLAG_SECURE regardless of the
    // user preference. "seed-phrase" is reserved for a future recovery-phrase
    // backup screen and is protected the moment that screen starts reporting it.
    public static final List<String> ALWAYS_PROTECTED_ROUTES = Collections.unmodifiableList(
        Arrays.asList("kyc", "kyc-correction", "otp", "password", "payment", "seed-phrase", "lock")
    );

    private static volatile String activeRouteName;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SignalFeedbackPlugin.class);
        registerPlugin(SignalUnlockPlugin.class);
        registerPlugin(ScreenshotPlugin.class);
        registerPlugin(NotificationSettingsPlugin.class);
        super.onCreate(savedInstanceState);
        // The product UI is a light surface, so the system bars match it and draw
        // dark clock/battery icons. The window draws edge-to-edge on every
        // supported API level; the Capacitor SystemBars plugin (insetsHandling:
        // 'css') publishes the live status/gesture/cutout insets as CSS safe-area
        // variables, so the web UI pads its header and bottom navigation once
        // without any native content padding that would double-count them.
        int surface = getColor(R.color.signal_surface);
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(surface);
        window.setNavigationBarColor(surface);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }
        WindowCompat.getInsetsController(window, window.getDecorView()).setAppearanceLightStatusBars(true);
        WindowCompat.getInsetsController(window, window.getDecorView()).setAppearanceLightNavigationBars(true);
        window.getDecorView().setBackgroundColor(surface);
        if (getBridge() != null) getBridge().getWebView().setBackgroundColor(surface);
        createNotificationChannels();

        // React establishes the current route after the WebView starts.
        activeRouteName = null;
        applyCurrentScreenshotProtection(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        applyCurrentScreenshotProtection(this);
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        manager.createNotificationChannel(new NotificationChannel(
            "signal_account", "Account", NotificationManager.IMPORTANCE_HIGH
        ));
        manager.createNotificationChannel(new NotificationChannel(
            "signal_activity", "Activity", NotificationManager.IMPORTANCE_DEFAULT
        ));
        manager.createNotificationChannel(new NotificationChannel(
            "signal_messages", "Messages", NotificationManager.IMPORTANCE_HIGH
        ));
        manager.createNotificationChannel(new NotificationChannel(
            "signal_reminders", "Reminders", NotificationManager.IMPORTANCE_DEFAULT
        ));
        // Retain the prior default channel for older notification senders.
        manager.createNotificationChannel(new NotificationChannel(
            "signal_updates", "Account updates", NotificationManager.IMPORTANCE_DEFAULT
        ));
    }

    public static void applyScreenshotProtection(Activity activity, boolean screenshotsAllowed) {
        if (activity == null) return;
        if (screenshotsAllowed) {
            activity.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            activity.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    public static boolean isAlwaysProtectedRoute(String routeName) {
        if (routeName == null) return false;
        return ALWAYS_PROTECTED_ROUTES.contains(routeName.trim().toLowerCase(Locale.ROOT));
    }

    // Screenshots start allowed. The preference only ever narrows that default,
    // and ALWAYS_PROTECTED_ROUTES keeps secret-entry screens protected either way.
    public static boolean areScreenshotsAllowed(Context context) {
        return context.getSharedPreferences(SCREENSHOT_PREFERENCES, Context.MODE_PRIVATE)
            .getBoolean(SCREENSHOTS_ALLOWED_KEY, true);
    }

    public static void applyCurrentScreenshotProtection(Activity activity) {
        if (activity == null) return;
        boolean allowedByUser = areScreenshotsAllowed(activity);
        applyScreenshotProtection(activity, allowedByUser && !isAlwaysProtectedRoute(activeRouteName));
    }

    public static void setProtectedRoute(Activity activity, String routeName) {
        activeRouteName = routeName == null ? null : routeName.trim().toLowerCase(Locale.ROOT);
        applyCurrentScreenshotProtection(activity);
    }
}
