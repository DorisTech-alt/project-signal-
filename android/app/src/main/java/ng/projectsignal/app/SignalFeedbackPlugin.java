package ng.projectsignal.app;

import android.os.Build;
import android.view.HapticFeedbackConstants;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SignalFeedback")
public class SignalFeedbackPlugin extends Plugin {
    @PluginMethod
    public void pulse(PluginCall call) {
        String kind = call.getString("kind", "selection");
        getActivity().runOnUiThread(() -> {
            int effect = HapticFeedbackConstants.KEYBOARD_TAP;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                if ("success".equals(kind)) effect = HapticFeedbackConstants.CONFIRM;
                else if ("error".equals(kind)) effect = HapticFeedbackConstants.REJECT;
                else effect = HapticFeedbackConstants.CLOCK_TICK;
            }
            // No override flags: preserve the user's system haptic preference.
            getBridge().getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }
}
