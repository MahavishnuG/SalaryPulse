package com.salarypulse.app.sms;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.Settings;
import android.provider.Telephony;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Native bridge for the SalaryPulse bank SMS tracker.
 *
 * JS API (see src/native/smsTracker.ts):
 *   checkPermissions() / requestPermissions()   -> { sms: 'granted' | 'denied' | 'prompt' ... }
 *   setConfig({ enabled, notifyInBackground })
 *   readInbox({ since, limit })                 -> { messages: [{ id, address, body, date }] }
 *   openAppSettings()
 *   event "smsReceived"                         -> { address, body, date }
 */
@CapacitorPlugin(
        name = "SmsTracker",
        permissions = {
                @Permission(alias = "sms", strings = {Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS})
        }
)
public class SmsTrackerPlugin extends Plugin {

    static final String PREFS = "salarypulse_sms";
    static final String KEY_ENABLED = "enabled";
    static final String KEY_NOTIFY = "notifyInBackground";

    private static final int MAX_ROWS_SCANNED = 5000;

    private static volatile SmsTrackerPlugin active;
    private static volatile boolean inForeground = false;

    @Override
    public void load() {
        active = this;
        SmsNotifier.ensureChannel(getContext());
    }

    @Override
    protected void handleOnResume() {
        inForeground = true;
    }

    @Override
    protected void handleOnPause() {
        inForeground = false;
    }

    @Override
    protected void handleOnDestroy() {
        if (active == this) active = null;
        inForeground = false;
    }

    static boolean isAppInForeground() {
        return inForeground && active != null;
    }

    /** Called by SmsReceiver; delivers the SMS to the web app if it is running. */
    static void dispatchLive(String address, String body, long date) {
        SmsTrackerPlugin p = active;
        if (p == null) return;
        JSObject data = new JSObject();
        data.put("address", address);
        data.put("body", body);
        data.put("date", date);
        data.put("foreground", inForeground);
        p.notifyListeners("smsReceived", data, true);
    }

    @PluginMethod
    public void setConfig(PluginCall call) {
        SharedPreferences.Editor ed = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        if (call.hasOption("enabled")) ed.putBoolean(KEY_ENABLED, Boolean.TRUE.equals(call.getBoolean("enabled")));
        if (call.hasOption("notifyInBackground")) {
            ed.putBoolean(KEY_NOTIFY, Boolean.TRUE.equals(call.getBoolean("notifyInBackground")));
        }
        ed.apply();
        call.resolve();
    }

    @PluginMethod
    public void readInbox(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("SMS permission not granted", "PERMISSION_DENIED");
            return;
        }
        long since = call.getLong("since", 0L);
        int limit = call.getInt("limit", 300);

        JSArray out = new JSArray();
        String[] projection = {
                Telephony.Sms._ID, Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE
        };
        int scanned = 0;
        try (Cursor c = getContext().getContentResolver().query(
                Telephony.Sms.Inbox.CONTENT_URI,
                projection,
                Telephony.Sms.DATE + " > ?",
                new String[]{String.valueOf(since)},
                Telephony.Sms.DATE + " DESC")) {
            if (c != null) {
                int iId = c.getColumnIndexOrThrow(Telephony.Sms._ID);
                int iAddr = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS);
                int iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY);
                int iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE);
                while (c.moveToNext() && out.length() < limit && scanned < MAX_ROWS_SCANNED) {
                    scanned++;
                    String addr = c.getString(iAddr);
                    String body = c.getString(iBody);
                    if (!BankSmsFilter.isLikelyBankSms(addr, body)) continue;
                    JSObject m = new JSObject();
                    m.put("id", c.getLong(iId));
                    m.put("address", addr);
                    m.put("body", body);
                    m.put("date", c.getLong(iDate));
                    out.put(m);
                }
            }
        } catch (Exception e) {
            call.reject("Could not read SMS inbox: " + e.getMessage(), "READ_FAILED", e);
            return;
        }

        JSObject res = new JSObject();
        res.put("messages", out);
        res.put("scanned", scanned);
        call.resolve(res);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        i.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
}
