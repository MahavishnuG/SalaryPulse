package com.salarypulse.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.salarypulse.app.sms.SmsTrackerPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local (in-app) plugins must be registered before super.onCreate().
        registerPlugin(SmsTrackerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
