package ng.projectsignal.app;

import android.app.Activity;
import android.content.Context;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    public static final String SCREENSHOT_PREFERENCES = "project_signal_privacy";
    public static final String SCREENSHOTS_ALLOWED_KEY = "signal:screenshots_allowed";
    public static final List<String> ALWAYS_PROTECTED_ROUTES = Collections.unmodifiableList(
        Arrays.asList("kyc", "kyc-correction", "otp", "password", "payment", "lock")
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
        // supported API level and the content view is padded by the live system
        // bar insets, which keeps the WebView header, sticky sub-page headers and
        // bottom navigation clear of the status bar, cutouts and gesture bar.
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
        applySystemBarInsets(window);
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

    /**
     * Pads the activity content by the current system bar and display cutout
     * insets. Returning the insets unchanged keeps keyboard/IME handling with
     * the platform. On devices where the window does not extend under the bars
     * the insets are zero, so the padding is a no-op.
     */
    private void applySystemBarInsets(Window window) {
        View decorView = window.getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decorView, (view, windowInsets) -> {
            int top;
            int bottom;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                top = bars.top;
                bottom = bars.bottom;
            } else {
                top = windowInsets.getSystemWindowInsetTop();
                bottom = windowInsets.getSystemWindowInsetBottom();
            }
            View content = view.findViewById(android.R.id.content);
            if (content != null) {
                content.setPadding(content.getPaddingLeft(), top, content.getPaddingRight(), bottom);
            }
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(decorView);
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

    public static boolean areScreenshotsAllowed(Context context) {
        return context.getSharedPreferences(SCREENSHOT_PREFERENCES, Context.MODE_PRIVATE)
            .getBoolean(SCREENSHOTS_ALLOWED_KEY, false);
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
