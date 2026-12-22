package ng.projectsignal.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "NotificationSettings")
public class NotificationSettingsPlugin extends Plugin {
    private static final Set<String> CHANNEL_IDS = new HashSet<>(Arrays.asList(
        "signal_account", "signal_activity", "signal_messages", "signal_reminders"
    ));

    @PluginMethod
    public void getSettings(PluginCall call) {
        NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean appEnabled = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        JSObject result = new JSObject();
        result.put("appEnabled", appEnabled);
        result.put("account", channelEnabled(manager, "signal_account", appEnabled));
        result.put("activity", channelEnabled(manager, "signal_activity", appEnabled));
        result.put("messages", channelEnabled(manager, "signal_messages", appEnabled));
        result.put("reminders", channelEnabled(manager, "signal_reminders", appEnabled));
        call.resolve(result);
    }

    private boolean channelEnabled(NotificationManager manager, String channelId, boolean appEnabled) {
        if (!appEnabled) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return appEnabled;
        NotificationChannel channel = manager.getNotificationChannel(channelId);
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String channelId = call.getString("channelId");
        if (channelId != null && !channelId.isEmpty() && !CHANNEL_IDS.contains(channelId)) {
            call.reject("Choose a valid notification category.");
            return;
        }
        Intent intent;
        boolean appEnabled = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        if (channelId != null && !channelId.isEmpty()
            && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appEnabled) {
            intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            intent.putExtra(Settings.EXTRA_CHANNEL_ID, channelId);
        } else {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Android notification settings could not be opened.");
        }
    }
}
