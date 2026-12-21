package ng.projectsignal.app;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SignalUnlock")
public class SignalUnlockPlugin extends Plugin {
    private PluginCall pending;
    private BiometricPrompt prompt;
    @PluginMethod
    public void authenticate(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (pending != null) { call.reject("Unlock already in progress"); return; }
            int authenticators = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
            if (BiometricManager.from(getContext()).canAuthenticate(authenticators) != BiometricManager.BIOMETRIC_SUCCESS) {
                call.reject("Set up a device screen lock or sign in again"); return;
            }
            pending = call;
            prompt = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    if (pending != call) return;
                    PluginCall completed = pending; pending = null;
                    if (completed != null) { JSObject response = new JSObject(); response.put("verified", true); completed.resolve(response); }
                }
                @Override public void onAuthenticationError(int code, @NonNull CharSequence message) {
                    if (pending != call) return;
                    PluginCall completed = pending; pending = null;
                    if (completed != null) completed.reject("Device unlock cancelled or unavailable");
                }
                // A failed match keeps the system dialog open. It must never resolve successfully.
            });
            try {
                prompt.authenticate(new BiometricPrompt.PromptInfo.Builder()
                    .setTitle("Unlock Project Signal").setSubtitle("Verify with your device screen lock")
                    .setAllowedAuthenticators(authenticators).build());
            } catch (RuntimeException error) { pending = null; call.reject("Device unlock unavailable"); }
        });
    }
    @Override protected void handleOnDestroy() {
        if (prompt != null) prompt.cancelAuthentication();
        if (pending != null) { pending.reject("Unlock interrupted"); pending = null; }
        super.handleOnDestroy();
    }
}
