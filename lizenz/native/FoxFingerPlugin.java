package de.foxlizenz.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Merkt sich den Hauptschlüssel so, dass ihn nur der Fingerabdruck wieder öffnet: Er ist mit einem Schlüssel aus dem
 * Android-Tresor verschlüsselt, den Android erst nach dem Fingerabdruck benutzen lässt. Kommt am Handy ein neuer
 * Finger dazu, macht Android diesen Schlüssel ungültig, und es ist wieder das Passwort nötig.
 */
@CapacitorPlugin(name = "FoxFinger")
public class FoxFingerPlugin extends Plugin {
    private static final String KEY = "fox-finger";

    private interface Done {
        void run(Cipher c) throws Exception;
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("fox_finger", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void status(PluginCall call) {
        boolean can = Build.VERSION.SDK_INT >= 23
            && BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
        JSObject r = new JSObject();
        r.put("can", can);
        r.put("on", can && prefs().contains("data"));
        call.resolve(r);
    }

    @PluginMethod
    public void off(PluginCall call) {
        forget();
        call.resolve();
    }

    @PluginMethod
    public void save(PluginCall call) {
        String value = call.getString("value", "");
        if (value == null || value.isEmpty()) {
            call.reject("Nichts zu speichern");
            return;
        }
        try {
            forget();
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true);
            if (Build.VERSION.SDK_INT >= 24) b.setInvalidatedByBiometricEnrollment(true);
            g.init(b.build());
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, g.generateKey());
            ask(call, "Fingerabdruck einrichten", c, x -> {
                byte[] d = x.doFinal(value.getBytes(StandardCharsets.UTF_8));
                boolean ok = prefs().edit().putString("iv", Base64.encodeToString(x.getIV(), Base64.NO_WRAP))
                    .putString("data", Base64.encodeToString(d, Base64.NO_WRAP)).commit();
                if (ok) call.resolve();
                else call.reject("Speichern ging nicht");
            });
        } catch (Exception e) {
            call.reject("Der Fingerabdruck lässt sich hier nicht einrichten.");
        }
    }

    @PluginMethod
    public void load(PluginCall call) {
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            SecretKey k = (SecretKey) ks.getKey(KEY, null);
            String iv = prefs().getString("iv", null), data = prefs().getString("data", null);
            if (k == null || iv == null || data == null) {
                forget();
                call.reject("Bitte einmal mit dem Passwort öffnen.", "WEG");
                return;
            }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            ask(call, "Fox Lizenz öffnen", c, x -> {
                JSObject r = new JSObject();
                r.put("value", new String(x.doFinal(Base64.decode(data, Base64.NO_WRAP)), StandardCharsets.UTF_8));
                call.resolve(r);
            });
        } catch (KeyPermanentlyInvalidatedException e) {
            forget();
            call.reject("Am Handy wurden Fingerabdrücke geändert. Bitte einmal mit dem Passwort öffnen.", "WEG");
        } catch (Exception e) {
            call.reject("Der Fingerabdruck geht gerade nicht. Bitte nimm das Passwort.");
        }
    }

    private void forget() {
        prefs().edit().clear().commit();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            ks.deleteEntry(KEY);
        } catch (Exception e) {
            // war noch nichts da
        }
    }

    private void ask(PluginCall call, String title, Cipher c, Done done) {
        getActivity().runOnUiThread(() -> {
            try {
                BiometricPrompt p = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult r) {
                        try {
                            done.run(r.getCryptoObject().getCipher());
                        } catch (Exception e) {
                            call.reject("Der Fingerabdruck geht gerade nicht. Bitte nimm das Passwort.");
                        }
                    }

                    @Override
                    public void onAuthenticationError(int code, @NonNull CharSequence msg) {
                        boolean cancel = code == BiometricPrompt.ERROR_NEGATIVE_BUTTON || code == BiometricPrompt.ERROR_USER_CANCELED || code == BiometricPrompt.ERROR_CANCELED;
                        call.reject(msg.toString(), cancel ? "ABBRUCH" : "FEHLER");
                    }
                });
                p.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(title).setNegativeButtonText("Passwort nehmen")
                    .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).build(), new BiometricPrompt.CryptoObject(c));
            } catch (Exception e) {
                call.reject("Der Fingerabdruck geht gerade nicht. Bitte nimm das Passwort.");
            }
        });
    }
}
