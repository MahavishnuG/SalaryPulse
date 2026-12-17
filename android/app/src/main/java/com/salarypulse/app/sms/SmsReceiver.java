package com.salarypulse.app.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Receives incoming SMS (works even when the app is closed, unless the user force-stopped it).
 * Bank alerts are forwarded to the web app if it is running, and a notification is shown
 * when the app is not on screen. Nothing is stored here: the app reads the SMS inbox on its
 * next open, so a message is never lost if the app was not running.
 */
public class SmsReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;

        SharedPreferences prefs = context.getSharedPreferences(SmsTrackerPlugin.PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(SmsTrackerPlugin.KEY_ENABLED, false)) return;
        boolean notify = prefs.getBoolean(SmsTrackerPlugin.KEY_NOTIFY, true);

        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0) return;

        // Long SMS arrive in several parts: join them per sender.
        Map<String, StringBuilder> bodies = new LinkedHashMap<>();
        Map<String, Long> times = new LinkedHashMap<>();
        for (SmsMessage part : parts) {
            if (part == null) continue;
            String addr = part.getDisplayOriginatingAddress();
            if (addr == null) continue;
            StringBuilder sb = bodies.get(addr);
            if (sb == null) {
                sb = new StringBuilder();
                bodies.put(addr, sb);
                times.put(addr, part.getTimestampMillis());
            }
            String chunk = part.getDisplayMessageBody();
            if (chunk != null) sb.append(chunk);
        }

        for (Map.Entry<String, StringBuilder> e : bodies.entrySet()) {
            String address = e.getKey();
            String body = e.getValue().toString();
            if (!BankSmsFilter.isLikelyBankSms(address, body)) continue;

            Long ts = times.get(address);
            long when = ts != null && ts > 0 ? ts : System.currentTimeMillis();

            SmsTrackerPlugin.dispatchLive(address, body, when);
            if (notify && !SmsTrackerPlugin.isAppInForeground()) {
                SmsNotifier.show(context, address, body);
            }
        }
    }
}
