package de.foxrechnung.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

// Fox Rechnung: zeigt geplante Erinnerungen (ueberfaellige Rechnungen, Serienrechnungen).
// Die Liste liegt in den SharedPreferences, damit sie nach einem Neustart neu geplant werden kann.
public class ReminderReceiver extends BroadcastReceiver {
    static final String ACTION = "de.foxrechnung.app.ERINNERUNG";
    static final String PREFS = "fox_erinnerung";
    static final String CHANNEL = "erinnerung";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)) {
            scheduleAll(ctx);
            return;
        }
        if (!ACTION.equals(a)) {
            return;
        }
        int id = intent.getIntExtra("id", 0);
        try {
            JSONArray arr = new JSONArray(prefs(ctx).getString("items", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (o.optInt("id") == id) {
                    show(ctx, id, o.optString("title"), o.optString("text"));
                    return;
                }
            }
        } catch (Exception e) {
            // nichts
        }
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void show(Context ctx, int id, String title, String text) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
                nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Erinnerungen", NotificationManager.IMPORTANCE_DEFAULT));
            }
        }
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) {
            open = new Intent();
        }
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setContentIntent(pi)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        try {
            NotificationManagerCompat.from(ctx).notify(id, b.build());
        } catch (SecurityException e) {
            // Benachrichtigungen nicht erlaubt
        }
    }

    static PendingIntent pending(Context ctx, int id) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.setAction(ACTION);
        i.putExtra("id", id);
        return PendingIntent.getBroadcast(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // Alte Alarme loeschen, neue Liste speichern und planen.
    static void replace(Context ctx, JSONArray items) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        try {
            JSONArray old = new JSONArray(prefs(ctx).getString("items", "[]"));
            for (int i = 0; i < old.length(); i++) {
                if (am != null) {
                    am.cancel(pending(ctx, old.getJSONObject(i).optInt("id")));
                }
            }
        } catch (Exception e) {
            // nichts
        }
        prefs(ctx).edit().putString("items", items.toString()).apply();
        scheduleAll(ctx);
    }

    static void scheduleAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        long now = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(prefs(ctx).getString("items", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long at = o.optLong("at");
                if (at <= now) {
                    continue;
                }
                PendingIntent pi = pending(ctx, o.optInt("id"));
                if (Build.VERSION.SDK_INT >= 23) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, at, pi);
                }
            }
        } catch (Exception e) {
            // nichts
        }
    }
}
