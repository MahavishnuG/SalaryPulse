package com.salarypulse.app.sms;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.salarypulse.app.R;

/** Posts the "bank transaction detected" notification while the app is in the background. */
public final class SmsNotifier {

    public static final String CHANNEL_ID = "bank_sms";

    private SmsNotifier() {}

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID, "Bank transactions", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Alerts when a bank SMS is detected and waiting for your review");
        nm.createNotificationChannel(ch);
    }

    public static void show(Context ctx, String address, String body) {
        NotificationManagerCompat nmc = NotificationManagerCompat.from(ctx);
        if (!nmc.areNotificationsEnabled()) return; // Android 13+: user has not allowed notifications
        ensureChannel(ctx);

        String amount = BankSmsFilter.extractAmount(body);
        boolean debit = BankSmsFilter.looksLikeDebit(body);
        String sender = BankSmsFilter.shortSender(address);

        String title;
        if (amount != null) {
            title = "₹" + amount + (debit ? " spent" : " received");
        } else {
            title = "Bank transaction detected";
        }
        String text = sender + " · Tap to review in SalaryPulse";

        Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (launch == null) return;
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                ctx, 7101, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_salarypulse)
                .setColor(0xFF10B981)
                .setContentTitle(title)
                .setContentText(text)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi);

        int id = (address + "|" + body).hashCode();
        try {
            nmc.notify(id, b.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS revoked between the check and the call.
        }
    }
}
