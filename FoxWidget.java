package de.foxrechnung.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

// Widget auf dem Startbildschirm: offene und ueberfaellige Rechnungen, Umsatz im Jahr.
public class FoxWidget extends AppWidgetProvider {
    static final String PREFS = "fox_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) {
            mgr.updateAppWidget(id, views(ctx));
        }
    }

    static RemoteViews views(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String pkg = ctx.getPackageName();
        RemoteViews v = new RemoteViews(pkg, ctx.getResources().getIdentifier("fox_widget", "layout", pkg));
        int n = p.getInt("offenN", 0);
        int no = p.getInt("ueberN", 0);
        v.setTextViewText(id(ctx, "fw_offen"), p.getString("offen", "0,00 €"));
        v.setTextViewText(id(ctx, "fw_offen_l"), n == 1 ? "1 Rechnung offen" : n + " Rechnungen offen");
        v.setTextViewText(id(ctx, "fw_ueber"), no > 0 ? "Überfällig: " + p.getString("ueber", "") + " (" + no + ")" : "Nichts überfällig");
        v.setTextViewText(id(ctx, "fw_ums"), "Umsatz " + p.getString("jahr", "") + ": " + p.getString("umsatz", "0,00 €"));
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(pkg);
        if (open != null) {
            PendingIntent pi = PendingIntent.getActivity(ctx, 4711, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(id(ctx, "fw_root"), pi);
        }
        return v;
    }

    static int id(Context ctx, String name) {
        return ctx.getResources().getIdentifier(name, "id", ctx.getPackageName());
    }

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, FoxWidget.class));
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                mgr.updateAppWidget(id, views(ctx));
            }
        }
    }
}
