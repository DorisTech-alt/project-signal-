package ng.projectsignal.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "Screenshot")
public class ScreenshotPlugin extends Plugin {
    @PluginMethod
    public void isAllowed(PluginCall call) {
        boolean allowed = MainActivity.areScreenshotsAllowed(getContext());
        JSObject response = new JSObject();
        response.put("allowed", allowed);
        call.resolve(response);
    }

    @PluginMethod
    public void setAllowed(PluginCall call) {
        Boolean allowed = call.getBoolean("allowed");
        if (allowed == null) {
            call.reject("A screenshot preference is required.");
            return;
        }

        SharedPreferences preferences = getContext().getSharedPreferences(
            MainActivity.SCREENSHOT_PREFERENCES, Context.MODE_PRIVATE
        );
        preferences.edit()
            .putBoolean(MainActivity.SCREENSHOTS_ALLOWED_KEY, allowed)
            .apply();

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Screenshot settings are unavailable.");
            return;
        }
        activity.runOnUiThread(() -> {
            MainActivity.applyCurrentScreenshotProtection(activity);
            JSObject response = new JSObject();
            response.put("allowed", allowed);
            call.resolve(response);
        });
    }

    @PluginMethod
    public void setProtectedForRoute(PluginCall call) {
        String routeName = call.getString("routeName");
        final String route = routeName == null ? null : routeName.trim().toLowerCase(Locale.ROOT);
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Screenshot settings are unavailable.");
            return;
        }
        activity.runOnUiThread(() -> {
            MainActivity.setProtectedRoute(activity, route);
            JSObject response = new JSObject();
            response.put("protected", !MainActivity.areScreenshotsAllowed(activity)
                || MainActivity.isAlwaysProtectedRoute(route));
            call.resolve(response);
        });
    }
}
