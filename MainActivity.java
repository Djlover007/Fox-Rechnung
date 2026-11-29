package de.foxrechnung.app;

import android.os.Bundle;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RechnungPlugin.class);
        registerPlugin(UpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // Zurueck-Taste: zuerst fragt die App-Oberflaeche (Blatt schliessen, Editor verlassen),
        // erst wenn dort nichts mehr offen ist, wird die App verlassen.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    finish();
                    return;
                }
                getBridge().getWebView().evaluateJavascript(
                        "(window.foxBack&&window.foxBack())?'1':'0'",
                        v -> {
                            if (!"\"1\"".equals(v)) {
                                moveTaskToBack(true);
                            }
                        });
            }
        });
    }

    // Fuer die App-Sperre: Oberflaeche erfaehrt, wann die App im Hintergrund war.
    @Override
    public void onPause() {
        super.onPause();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript("window.foxPause&&window.foxPause()", null);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript("window.foxResume&&window.foxResume()", null);
        }
    }
}
