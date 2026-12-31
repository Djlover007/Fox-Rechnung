package de.foxrechnung.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.speech.RecognizerIntent;
import android.provider.ContactsContract;
import android.provider.CalendarContract;
import android.content.IntentSender;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import com.getcapacitor.JSArray;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.io.File;
import java.util.Date;
import java.util.Properties;

import javax.activation.DataHandler;
import javax.mail.AuthenticationFailedException;
import javax.mail.Authenticator;
import javax.mail.Message;
import javax.mail.Multipart;
import javax.mail.PasswordAuthentication;
import javax.mail.Session;
import javax.mail.Transport;
import javax.mail.internet.InternetAddress;
import javax.mail.internet.MimeBodyPart;
import javax.mail.internet.MimeMessage;
import javax.mail.internet.MimeMultipart;
import javax.mail.internet.MimeUtility;
import javax.mail.util.ByteArrayDataSource;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import java.io.FileOutputStream;
import java.io.OutputStream;

// Fox Rechnung: PDFs und Exporte speichern, teilen (z. B. per E-Mail) und oeffnen.
@CapacitorPlugin(name = "Rechnung", requestCodes = {7712}, permissions = {
        @Permission(strings = {"android.permission.POST_NOTIFICATIONS"}, alias = "notifications"),
        @Permission(strings = {"android.permission.READ_CONTACTS"}, alias = "contacts")
})
public class RechnungPlugin extends Plugin {

    private static final String FOLDER = "Fox Rechnung";
    private JSArray pending = null;
    private String pendingDealz = null;

    /** Rechnungsdaten aus Fox Dealz (Text beginnt mit "FOXDEALZ:") */
    private static String dealzOf(Intent i) {
        try {
            if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return null;
            String t = i.getStringExtra(Intent.EXTRA_TEXT);
            if (t == null || !t.startsWith("FOXDEALZ:")) return null;
            i.setAction(Intent.ACTION_MAIN); // nur einmal verarbeiten
            return t.substring(9);
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- Teilen an Fox Rechnung (z. B. PDF-Anhang aus Gmail) ----------
    @Override
    public void load() {
        Activity a = getActivity();
        if (a != null) {
            String dz = dealzOf(a.getIntent());
            if (dz != null) pendingDealz = dz;
            JSArray f = filesOf(a.getIntent());
            if (f.length() > 0) {
                pending = f;
            }
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String dz = dealzOf(intent);
        if (dz != null) {
            pendingDealz = dz;
            JSObject o = new JSObject();
            o.put("n", 0);
            o.put("dealz", true);
            notifyListeners("shared", o, true);
            return;
        }
        JSArray f = filesOf(intent);
        if (f.length() > 0) {
            pending = f;
            JSObject o = new JSObject();
            o.put("n", f.length());
            notifyListeners("shared", o, true);
        }
    }

    @PluginMethod
    public void getShared(PluginCall call) {
        JSObject o = new JSObject();
        o.put("files", pending == null ? new JSArray() : pending);
        pending = null;
        if (pendingDealz != null) o.put("dealz", pendingDealz);
        pendingDealz = null;
        call.resolve(o);
    }

    private JSArray filesOf(Intent i) {
        JSArray out = new JSArray();
        if (i == null) {
            return out;
        }
        String act = i.getAction();
        ArrayList<Uri> uris = new ArrayList<>();
        try {
            if (Intent.ACTION_SEND.equals(act)) {
                Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) {
                    uris.add(u);
                }
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(act)) {
                ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (l != null) {
                    uris.addAll(l);
                }
            } else if (Intent.ACTION_VIEW.equals(act) && i.getData() != null) {
                uris.add(i.getData());
            }
        } catch (Exception e) {
            // ignorieren
        }
        if (uris.isEmpty()) {
            return out;
        }
        String ret = null;
        try {
            ret = i.getStringExtra("de.foxpdf.RETURN"); // Rechnung kommt bearbeitet aus Fox PDF zurueck
            i.removeExtra("de.foxpdf.RETURN");
        } catch (Exception e) {
            // egal
        }
        i.setAction(Intent.ACTION_MAIN); // nur einmal verarbeiten
        ContentResolver cr = getContext().getContentResolver();
        for (Uri u : uris) {
            if (out.length() >= 20) {
                break;
            }
            try (java.io.InputStream in = cr.openInputStream(u)) {
                if (in == null) {
                    continue;
                }
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    o.write(buf, 0, n);
                    if (o.size() > 25 * 1024 * 1024) {
                        throw new Exception("zu gross");
                    }
                }
                String name = "Rechnung.pdf";
                try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst() && !c.isNull(0)) {
                        name = c.getString(0);
                    }
                } catch (Exception e) {
                    // Name bleibt Standard
                }
                String mime = cr.getType(u);
                if (mime == null) {
                    mime = name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg";
                }
                JSObject f = new JSObject();
                f.put("name", name);
                f.put("type", mime);
                f.put("data", Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP));
                if (ret != null) {
                    f.put("ret", ret);
                }
                out.put(f);
            } catch (Exception e) {
                // Datei ueberspringen
            }
        }
        return out;
    }

    private static String clean(String name) {
        String n = name == null ? "datei" : name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return n.isEmpty() ? "datei" : n;
    }

    private byte[] bytes(PluginCall call) {
        String data = call.getString("data", "");
        return Base64.decode(data, Base64.DEFAULT);
    }

    private File cacheFile(String name, byte[] b) throws Exception {
        File dir = new File(getContext().getCacheDir(), "teilen");
        if (!dir.exists() && !dir.mkdirs()) {
            throw new Exception("Zwischenspeicher nicht beschreibbar");
        }
        File f = new File(dir, clean(name));
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(b);
        }
        return f;
    }

    private Uri shareUri(File f) {
        Context ctx = getContext();
        return FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".foxupdate", f);
    }

    // Speichert in "Download/Fox Rechnung" (Unterordner nach Wunsch, z. B. "2026").
    @PluginMethod
    public void saveFile(PluginCall call) {
        final String name = clean(call.getString("name", "datei.pdf"));
        final String mime = call.getString("mime", "application/pdf");
        final String sub = call.getString("folder", "");
        new Thread(() -> {
            try {
                byte[] b = bytes(call);
                String rel = FOLDER + (sub == null || sub.isEmpty() ? "" : "/" + clean(sub));
                JSObject r = new JSObject();
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContext().getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + rel);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri uri = cr.insert(MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                    if (uri == null) {
                        throw new Exception("Android hat das Speichern abgelehnt");
                    }
                    try (OutputStream o = cr.openOutputStream(uri)) {
                        if (o == null) {
                            throw new Exception("Datei nicht beschreibbar");
                        }
                        o.write(b);
                    }
                    v.clear();
                    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(uri, v, null, null);
                    r.put("uri", uri.toString());
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), rel);
                    if (!dir.exists() && !dir.mkdirs()) {
                        throw new Exception("Ordner nicht anlegbar (Speicher-Berechtigung?)");
                    }
                    File f = new File(dir, name);
                    try (FileOutputStream o = new FileOutputStream(f)) {
                        o.write(b);
                    }
                    r.put("uri", Uri.fromFile(f).toString());
                }
                r.put("path", Environment.DIRECTORY_DOWNLOADS + "/" + rel + "/" + name);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Speichern fehlgeschlagen" : e.getMessage());
            }
        }).start();
    }

    // Teilen-Menue (WhatsApp, Mail, Drive ...). Mit "email" wird die Empfaengeradresse vorausgefuellt.
    @PluginMethod
    public void share(PluginCall call) {
        try {
            String name = call.getString("name", "datei.pdf");
            String mime = call.getString("mime", "application/pdf");
            File f = cacheFile(name, bytes(call));
            Uri uri = shareUri(f);
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType(mime);
            i.putExtra(Intent.EXTRA_STREAM, uri);
            i.setClipData(android.content.ClipData.newRawUri(name, uri));
            String subject = call.getString("subject", "");
            String text = call.getString("text", "");
            String email = call.getString("email", "");
            if (subject != null && !subject.isEmpty()) {
                i.putExtra(Intent.EXTRA_SUBJECT, subject);
            }
            if (text != null && !text.isEmpty()) {
                i.putExtra(Intent.EXTRA_TEXT, text);
            }
            if (email != null && !email.isEmpty()) {
                i.putExtra(Intent.EXTRA_EMAIL, new String[]{email});
            }
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent ch = Intent.createChooser(i, call.getString("title", "Senden mit"));
            ch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(ch);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Teilen fehlgeschlagen" : e.getMessage());
        }
    }

    // Liest eine zuvor gespeicherte Datei (z. B. angehaengtes Original-PDF) wieder ein.
    @PluginMethod
    public void readUri(PluginCall call) {
        final String u = call.getString("uri", "");
        new Thread(() -> {
            try (java.io.InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(u))) {
                if (in == null) {
                    throw new Exception("Datei nicht gefunden");
                }
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    o.write(buf, 0, n);
                }
                JSObject r = new JSObject();
                r.put("data", Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Datei nicht gefunden");
            }
        }).start();
    }

    // Texterkennung (offline, ML Kit): PDF-Seiten oder Foto -> Textzeilen mit Position.
    @PluginMethod
    public void ocr(PluginCall call) {
        final String mime = call.getString("mime", "application/pdf");
        new Thread(() -> {
            TextRecognizer rec = null;
            try {
                byte[] b = bytes(call);
                List<Bitmap> bms = new ArrayList<>();
                if (mime != null && mime.contains("pdf")) {
                    File f = cacheFile("einlesen.pdf", b);
                    try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
                         PdfRenderer r = new PdfRenderer(fd)) {
                        int n = Math.min(r.getPageCount(), 4);
                        for (int i = 0; i < n; i++) {
                            try (PdfRenderer.Page pg = r.openPage(i)) {
                                int w = 2000;
                                int h = Math.round(w * (float) pg.getHeight() / pg.getWidth());
                                Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                                bm.eraseColor(Color.WHITE);
                                pg.render(bm, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT);
                                bms.add(bm);
                            }
                        }
                    }
                } else {
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(b, 0, b.length, o);
                    int s = 1;
                    while (Math.max(o.outWidth, o.outHeight) / s > 3000) {
                        s *= 2;
                    }
                    BitmapFactory.Options o2 = new BitmapFactory.Options();
                    o2.inSampleSize = s;
                    Bitmap bm = BitmapFactory.decodeByteArray(b, 0, b.length, o2);
                    if (bm == null) {
                        throw new Exception("Bild nicht lesbar");
                    }
                    bms.add(bm);
                }
                rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                JSArray pages = new JSArray();
                for (Bitmap bm : bms) {
                    Text t = Tasks.await(rec.process(InputImage.fromBitmap(bm, 0)));
                    JSObject pg = new JSObject();
                    pg.put("w", bm.getWidth());
                    pg.put("h", bm.getHeight());
                    JSArray lines = new JSArray();
                    for (Text.TextBlock bl : t.getTextBlocks()) {
                        for (Text.Line ln : bl.getLines()) {
                            Rect r = ln.getBoundingBox();
                            if (r == null) {
                                continue;
                            }
                            JSObject l = new JSObject();
                            l.put("t", ln.getText());
                            l.put("x", r.left);
                            l.put("y", r.top);
                            l.put("w", r.width());
                            l.put("h", r.height());
                            lines.put(l);
                        }
                    }
                    pg.put("lines", lines);
                    pages.put(pg);
                    bm.recycle();
                }
                JSObject res = new JSObject();
                res.put("pages", pages);
                call.resolve(res);
            } catch (SecurityException e) {
                call.reject("Das PDF ist mit Passwort geschützt");
            } catch (Exception e) {
                String m = e.getMessage();
                call.reject(m == null ? "Texterkennung fehlgeschlagen" : m);
            } finally {
                if (rec != null) {
                    rec.close();
                }
            }
        }).start();
    }

    // ---------- App-Sperre: Fingerabdruck / Gesicht / Displaysperre ----------
    @PluginMethod
    public void auth(PluginCall call) {
        final String title = call.getString("title", "Fox Rechnung entsperren");
        getActivity().runOnUiThread(() -> {
            try {
                int kinds = Build.VERSION.SDK_INT >= 30
                        ? (BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                        : BiometricManager.Authenticators.BIOMETRIC_WEAK;
                android.app.KeyguardManager km = (android.app.KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
                boolean secure = km != null && km.isDeviceSecure();
                int can = BiometricManager.from(getContext()).canAuthenticate(kinds);
                if (!secure && can != BiometricManager.BIOMETRIC_SUCCESS) {
                    JSObject r = new JSObject();
                    r.put("ok", false);
                    r.put("unavailable", true);
                    call.resolve(r);
                    return;
                }
                BiometricPrompt.PromptInfo.Builder b = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle(title)
                        .setSubtitle("Fingerabdruck, Gesicht oder Displaysperre");
                if (Build.VERSION.SDK_INT >= 30) {
                    b.setAllowedAuthenticators(kinds);
                } else {
                    b.setDeviceCredentialAllowed(true);
                }
                final boolean[] done = {false};
                BiometricPrompt p = new BiometricPrompt((FragmentActivity) getActivity(),
                        ContextCompat.getMainExecutor(getContext()),
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                if (done[0]) {
                                    return;
                                }
                                done[0] = true;
                                JSObject r = new JSObject();
                                r.put("ok", true);
                                call.resolve(r);
                            }

                            @Override
                            public void onAuthenticationError(int code, CharSequence msg) {
                                if (done[0]) {
                                    return;
                                }
                                done[0] = true;
                                JSObject r = new JSObject();
                                r.put("ok", false);
                                r.put("msg", msg == null ? "" : msg.toString());
                                if (code == BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL || code == BiometricPrompt.ERROR_NO_BIOMETRICS || code == BiometricPrompt.ERROR_HW_NOT_PRESENT) {
                                    r.put("unavailable", true);
                                }
                                call.resolve(r);
                            }
                        });
                p.authenticate(b.build());
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Entsperren fehlgeschlagen" : e.getMessage());
            }
        });
    }

    // ---------- Erinnerungen ----------
    @PluginMethod
    public void schedule(PluginCall call) {
        try {
            com.getcapacitor.JSArray items = call.getArray("items", new com.getcapacitor.JSArray());
            JSONArray clean = new JSONArray();
            for (int i = 0; i < items.length() && i < 60; i++) {
                JSONObject o = items.getJSONObject(i);
                JSONObject c = new JSONObject();
                c.put("id", o.optInt("id"));
                c.put("at", o.optLong("at"));
                c.put("title", o.optString("title"));
                c.put("text", o.optString("text"));
                clean.put(c);
            }
            ReminderReceiver.replace(getContext(), clean);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Planen fehlgeschlagen" : e.getMessage());
        }
    }

    @PluginMethod
    public void notifPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject r = new JSObject();
            r.put("granted", true);
            call.resolve(r);
            return;
        }
        requestPermissionForAlias("notifications", call, "notifCallback");
    }

    @PermissionCallback
    private void notifCallback(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(r);
    }

    // ---------- Spracheingabe (Google-Spracherkennung des Handys) ----------
    @PluginMethod
    public void listen(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE");
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "de-DE");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("prompt", "Was soll auf die Rechnung?"));
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        try {
            startActivityForResult(call, i, "listenResult");
        } catch (ActivityNotFoundException e) {
            call.reject("Auf dem Handy ist keine Spracherkennung installiert (Google-App nötig).");
        }
    }

    @ActivityCallback
    private void listenResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        JSObject o = new JSObject();
        String text = "";
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> m = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (m != null && !m.isEmpty()) {
                text = m.get(0);
            }
        }
        o.put("text", text);
        call.resolve(o);
    }

    // ---------- Widget-Daten ----------
    @PluginMethod
    public void widget(PluginCall call) {
        try {
            getContext().getSharedPreferences(FoxWidget.PREFS, Context.MODE_PRIVATE).edit()
                    .putString("offen", call.getString("offen", ""))
                    .putInt("offenN", call.getInt("offenN", 0))
                    .putString("ueber", call.getString("ueber", ""))
                    .putInt("ueberN", call.getInt("ueberN", 0))
                    .putString("umsatz", call.getString("umsatz", ""))
                    .putString("jahr", call.getString("jahr", ""))
                    .apply();
            FoxWidget.refresh(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Widget fehlgeschlagen" : e.getMessage());
        }
    }

    // ---------- Google Drive: Anmeldung (nur versteckter App-Ordner, Scope drive.appdata) ----------
    private static final int REQ_GAUTH = 7712;
    private PluginCall gCall;

    @PluginMethod
    public void gauth(PluginCall call) {
        final boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        try {
            AuthorizationRequest req = AuthorizationRequest.builder()
                    .setRequestedScopes(java.util.Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.appdata")))
                    .build();
            Identity.getAuthorizationClient(getActivity()).authorize(req)
                    .addOnSuccessListener(res -> {
                        if (res.hasResolution()) {
                            if (!interactive) {
                                JSObject o = new JSObject();
                                o.put("needLogin", true);
                                call.resolve(o);
                                return;
                            }
                            try {
                                gCall = call;
                                getActivity().startIntentSenderForResult(res.getPendingIntent().getIntentSender(), REQ_GAUTH, null, 0, 0, 0);
                            } catch (IntentSender.SendIntentException e) {
                                gCall = null;
                                call.reject("Google-Anmeldung konnte nicht starten");
                            }
                        } else {
                            JSObject o = new JSObject();
                            o.put("token", res.getAccessToken());
                            call.resolve(o);
                        }
                    })
                    .addOnFailureListener(e -> call.reject("Google: " + (e.getMessage() == null ? "Anmeldung fehlgeschlagen" : e.getMessage())));
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Google-Anmeldung nicht möglich" : e.getMessage());
        }
    }

    @Override
    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        super.handleOnActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_GAUTH || gCall == null) {
            return;
        }
        PluginCall c = gCall;
        gCall = null;
        try {
            AuthorizationResult r = Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(data);
            JSObject o = new JSObject();
            o.put("token", r.getAccessToken());
            c.resolve(o);
        } catch (Exception e) {
            c.reject("Google-Anmeldung abgebrochen");
        }
    }

    // ---------- Kontakt aus dem Telefonbuch ----------
    @PluginMethod
    public void pickContact(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "contactsPerm");
            return;
        }
        doPick(call);
    }

    @PermissionCallback
    private void contactsPerm(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) {
            doPick(call);
        } else {
            call.reject("Zugriff auf Kontakte wurde nicht erlaubt.");
        }
    }

    private void doPick(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_PICK, ContactsContract.Contacts.CONTENT_URI);
        try {
            startActivityForResult(call, i, "contactResult");
        } catch (ActivityNotFoundException e) {
            call.reject("Keine Kontakte-App gefunden.");
        }
    }

    @ActivityCallback
    private void contactResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        JSObject o = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.resolve(o);
            return;
        }
        ContentResolver cr = getContext().getContentResolver();
        String id = null;
        try (Cursor c = cr.query(result.getData().getData(), new String[]{ContactsContract.Contacts._ID, ContactsContract.Contacts.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                id = c.getString(0);
                o.put("name", c.getString(1));
            }
        } catch (Exception e) {
            call.reject("Kontakt konnte nicht gelesen werden.");
            return;
        }
        if (id != null) {
            try (Cursor d = cr.query(ContactsContract.Data.CONTENT_URI, null, ContactsContract.Data.CONTACT_ID + "=?", new String[]{id}, null)) {
                while (d != null && d.moveToNext()) {
                    String mt = d.getString(d.getColumnIndexOrThrow(ContactsContract.Data.MIMETYPE));
                    if (ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE.equals(mt) && !o.has("email")) {
                        o.put("email", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Email.ADDRESS)));
                    } else if (ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE.equals(mt) && !o.has("tel")) {
                        o.put("tel", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER)));
                    } else if (ContactsContract.CommonDataKinds.Organization.CONTENT_ITEM_TYPE.equals(mt) && !o.has("firma")) {
                        o.put("firma", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Organization.COMPANY)));
                    } else if (ContactsContract.CommonDataKinds.StructuredPostal.CONTENT_ITEM_TYPE.equals(mt) && !o.has("str")) {
                        o.put("str", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.StructuredPostal.STREET)));
                        o.put("plz", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.StructuredPostal.POSTCODE)));
                        o.put("ort", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.StructuredPostal.CITY)));
                        o.put("land", d.getString(d.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.StructuredPostal.COUNTRY)));
                    }
                }
            } catch (Exception e) {
                // Name reicht notfalls
            }
        }
        call.resolve(o);
    }

    // ---------- Termin in den Handy-Kalender ----------
    @PluginMethod
    public void addEvent(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI);
        i.putExtra(CalendarContract.Events.TITLE, call.getString("title", "Termin"));
        i.putExtra(CalendarContract.Events.EVENT_LOCATION, call.getString("location", ""));
        i.putExtra(CalendarContract.Events.DESCRIPTION, call.getString("description", ""));
        Double b = call.getDouble("begin");
        Double e = call.getDouble("end");
        if (b != null) {
            i.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, b.longValue());
        }
        if (e != null) {
            i.putExtra(CalendarContract.EXTRA_EVENT_END_TIME, e.longValue());
        }
        try {
            getActivity().startActivity(i);
            call.resolve();
        } catch (ActivityNotFoundException ex) {
            call.reject("Keine Kalender-App gefunden.");
        }
    }

    // ---------- E-Mails lesen (IMAP), z. B. viagogo-Bestellungen und -Verkäufe; gleiches App-Passwort wie beim Senden ----------
    private static void mailPart(javax.mail.Part p, StringBuilder text, StringBuilder html, com.getcapacitor.JSArray atts) throws Exception {
        String disp = p.getDisposition(), fn = p.getFileName();
        if (fn != null) { try { fn = MimeUtility.decodeText(fn); } catch (Exception ignore) { } }
        if (p.isMimeType("multipart/*")) {
            Multipart mp = (Multipart) p.getContent();
            for (int i = 0; i < mp.getCount(); i++) mailPart(mp.getBodyPart(i), text, html, atts);
        } else if (fn != null && (fn.toLowerCase().endsWith(".pdf") || p.isMimeType("application/pdf"))) {
            if (p.getSize() < 4_000_000) {
                java.io.InputStream in = p.getInputStream();
                ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
                while ((n = in.read(b)) > 0) bo.write(b, 0, n);
                JSObject a = new JSObject(); a.put("name", fn); a.put("mime", "application/pdf");
                a.put("data", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP)); atts.put(a);
            }
        } else if (javax.mail.Part.ATTACHMENT.equalsIgnoreCase(disp)) {
            // andere Anhänge überspringen
        } else if (p.isMimeType("text/plain")) {
            if (text.length() < 60000) text.append(String.valueOf(p.getContent())).append("\n");
        } else if (p.isMimeType("text/html")) {
            if (html.length() < 200000) html.append(String.valueOf(p.getContent())).append("\n");
        }
    }

    @PluginMethod
    public void mailFetch(PluginCall call) {
        new Thread(() -> {
            javax.mail.Store st = null;
            try {
                final String host = call.getString("host", "");
                final String user = call.getString("user", "");
                final String pass = mailPrefs().getString("pass", "");
                if (pass == null || pass.isEmpty()) throw new Exception("Das App-Passwort fehlt (Einstellungen › E-Mail-Versand).");
                String from = call.getString("from", "viagogo");
                String since = call.getString("since", "2000-01-01");
                int max = call.getInt("max", 400);
                java.util.Set<String> skip = new java.util.HashSet<>();
                com.getcapacitor.JSArray sk = call.getArray("skip", new com.getcapacitor.JSArray());
                for (int i = 0; i < sk.length(); i++) skip.add(sk.getString(i));
                Properties p = new Properties();
                p.put("mail.store.protocol", "imaps");
                p.put("mail.imaps.host", host); p.put("mail.imaps.port", "993");
                p.put("mail.imaps.ssl.checkserveridentity", "true");
                p.put("mail.imaps.connectiontimeout", "20000"); p.put("mail.imaps.timeout", "60000");
                Session s = Session.getInstance(p);
                st = s.getStore("imaps");
                st.connect(host, 993, user, pass);
                // Gmail: „Alle Nachrichten“ (auch archivierte Mails), sonst Posteingang
                javax.mail.Folder f = null;
                try {
                    for (javax.mail.Folder x : st.getDefaultFolder().list("*")) {
                        if (x instanceof com.sun.mail.imap.IMAPFolder) {
                            for (String a : ((com.sun.mail.imap.IMAPFolder) x).getAttributes()) if ("\\All".equalsIgnoreCase(a)) f = x;
                        }
                    }
                } catch (Exception ignore) { }
                if (f == null) f = st.getFolder("INBOX");
                f.open(javax.mail.Folder.READ_ONLY);
                java.text.SimpleDateFormat df = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.GERMANY);
                Date d0 = df.parse(since);
                javax.mail.search.SearchTerm term = new javax.mail.search.AndTerm(new javax.mail.search.FromStringTerm(from),
                        new javax.mail.search.ReceivedDateTerm(javax.mail.search.ComparisonTerm.GE, d0));
                Message[] ms = f.search(term);
                com.getcapacitor.JSArray out = new com.getcapacitor.JSArray();
                int cnt = 0;
                for (int i = ms.length - 1; i >= 0 && cnt < max; i--) {
                    MimeMessage m = (MimeMessage) ms[i];
                    String id = m.getMessageID();
                    if (id == null) id = (m.getSentDate() == null ? "" : String.valueOf(m.getSentDate().getTime())) + "|" + m.getSubject();
                    if (skip.contains(id)) continue;
                    StringBuilder text = new StringBuilder(), html = new StringBuilder();
                    com.getcapacitor.JSArray atts = new com.getcapacitor.JSArray();
                    try { mailPart(m, text, html, atts); } catch (Exception ignore) { }
                    JSObject o = new JSObject();
                    Date dt = m.getReceivedDate() != null ? m.getReceivedDate() : m.getSentDate();
                    o.put("id", id); o.put("date", dt == null ? 0 : dt.getTime());
                    javax.mail.Address[] fa = m.getFrom();
                    o.put("from", fa != null && fa.length > 0 ? MimeUtility.decodeText(fa[0].toString()) : "");
                    o.put("subject", m.getSubject() == null ? "" : m.getSubject());
                    o.put("text", text.toString()); o.put("html", html.toString()); o.put("atts", atts);
                    out.put(o); cnt++;
                }
                JSObject r = new JSObject(); r.put("mails", out); r.put("total", ms.length); r.put("folder", f.getFullName());
                f.close(false);
                call.resolve(r);
            } catch (AuthenticationFailedException e) {
                call.reject("Anmeldung am Postfach abgelehnt – bitte E-Mail-Adresse und App-Passwort prüfen (Einstellungen › E-Mail-Versand).");
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                try { if (st != null) st.close(); } catch (Exception ignore) { }
            }
        }).start();
    }

    // ---------- PayPal (REST-API): Secret verschlüsselt auf dem Gerät, Abfragen nur an api-m.paypal.com ----------
    private String ppToken = null; private long ppExp = 0; private String ppKey = "";

    @PluginMethod
    public void ppSetSecret(PluginCall call) {
        String p = call.getString("secret", "");
        if (!putSecret(call, "pp_secret", p == null ? "" : p.trim())) return;
        ppToken = null;
        call.resolve();
    }

    @PluginMethod
    public void ppHas(PluginCall call) {
        JSObject o = new JSObject();
        String p = mailPrefs().getString("pp_secret", "");
        o.put("has", p != null && !p.isEmpty());
        call.resolve(o);
    }

    private static String ppRead(java.net.HttpURLConnection c) throws Exception {
        int code = c.getResponseCode();
        java.io.InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        if (in == null) return "";
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384]; int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        in.close();
        return bo.toString("UTF-8");
    }

    @PluginMethod
    public void ppApi(PluginCall call) {
        new Thread(() -> {
            try {
                String clientId = call.getString("clientId", "").trim();
                boolean sandbox = Boolean.TRUE.equals(call.getBoolean("sandbox", false));
                String base = sandbox ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
                String path = call.getString("path", "/");
                if (!path.startsWith("/v")) throw new Exception("nicht erlaubt");
                String secret = mailPrefs().getString("pp_secret", "");
                if (clientId.isEmpty() || secret == null || secret.isEmpty()) throw new Exception("PayPal ist nicht verbunden (Client-ID oder Secret fehlt).");
                String key = clientId + (sandbox ? "|s" : "|l");
                if (ppToken == null || System.currentTimeMillis() > ppExp || !key.equals(ppKey)) {
                    java.net.HttpURLConnection t = (java.net.HttpURLConnection) new java.net.URL(base + "/v1/oauth2/token").openConnection();
                    t.setRequestMethod("POST"); t.setDoOutput(true); t.setConnectTimeout(20000); t.setReadTimeout(40000);
                    t.setRequestProperty("Authorization", "Basic " + Base64.encodeToString((clientId + ":" + secret).getBytes("UTF-8"), Base64.NO_WRAP));
                    t.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                    t.getOutputStream().write("grant_type=client_credentials".getBytes("UTF-8"));
                    int tc = t.getResponseCode(); String tb = ppRead(t);
                    if (tc != 200) {
                        String msg = "PayPal-Anmeldung abgelehnt (" + tc + ")";
                        try { JSONObject e = new JSONObject(tb); msg += ": " + e.optString("error_description", e.optString("error", "")); } catch (Exception ignore) { }
                        throw new Exception(msg + ". Bitte Client-ID und Secret prüfen (Live, nicht Sandbox).");
                    }
                    JSONObject tj = new JSONObject(tb);
                    ppToken = tj.getString("access_token");
                    ppExp = System.currentTimeMillis() + (tj.optLong("expires_in", 3000) - 120) * 1000L;
                    ppKey = key;
                }
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(base + path).openConnection();
                String method = call.getString("method", "GET");
                c.setRequestMethod(method); c.setConnectTimeout(20000); c.setReadTimeout(60000);
                c.setRequestProperty("Authorization", "Bearer " + ppToken);
                c.setRequestProperty("Content-Type", "application/json");
                c.setRequestProperty("Accept", "application/json");
                String body = call.getString("body", null);
                if (body != null && !"GET".equals(method)) { c.setDoOutput(true); c.getOutputStream().write(body.getBytes("UTF-8")); }
                int code = c.getResponseCode(); String text = ppRead(c);
                if (code == 401) ppToken = null;
                JSObject o = new JSObject();
                o.put("status", code); o.put("text", text);
                call.resolve(o);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        }).start();
    }

    // ---------- E-Mail direkt senden (SMTP). App-Passwort verschlüsselt nur auf diesem Gerät ----------
    private android.content.SharedPreferences openPrefs() throws Exception {
        MasterKey mk = new MasterKey.Builder(getContext()).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
        return EncryptedSharedPreferences.create(getContext(), "fox_mail_sicher", mk,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
    }

    private android.content.SharedPreferences safePrefs = null;

    // Zugangsdaten nur verschlüsselt. Klappt das nicht, bleibt alles leer; nie wird unverschlüsselt gespeichert.
    private synchronized android.content.SharedPreferences mailPrefs() {
        if (safePrefs != null) return safePrefs;
        for (int i = 0; i < 3 && safePrefs == null; i++) {
            try {
                safePrefs = openPrefs();
            } catch (Exception e) {
                android.os.SystemClock.sleep(150);
            }
        }
        android.content.SharedPreferences plain = getContext().getSharedPreferences("fox_mail", Context.MODE_PRIVATE);
        if (safePrefs == null) return getContext().getSharedPreferences("fox_leer", Context.MODE_PRIVATE);
        if (!plain.getAll().isEmpty()) { // Altbestand aus früheren Versionen umziehen
            android.content.SharedPreferences.Editor e = safePrefs.edit();
            for (String k : new String[]{"pass", "pp_secret"}) {
                String v = plain.getString(k, "");
                if (v != null && !v.isEmpty() && safePrefs.getString(k, "").isEmpty()) e.putString(k, v);
            }
            if (e.commit()) plain.edit().clear().commit();
        }
        return safePrefs;
    }

    private boolean putSecret(PluginCall call, String key, String value) {
        mailPrefs();
        if (safePrefs == null) {
            call.reject("Android kann das Passwort gerade nicht sicher speichern. Bitte Handy neu starten und nochmal versuchen.");
            return false;
        }
        safePrefs.edit().putString(key, value).apply();
        return true;
    }

    @PluginMethod
    public void bakPwGet(PluginCall call) {
        JSObject o = new JSObject();
        o.put("pw", mailPrefs().getString("bak_pw", ""));
        call.resolve(o);
    }

    @PluginMethod
    public void bakPwSet(PluginCall call) {
        if (putSecret(call, "bak_pw", call.getString("pw", ""))) call.resolve();
    }

    /** Zufällige Kennung dieser Installation (für die Lizenz); bleibt bei Updates gleich. */
    @PluginMethod
    public void deviceId(PluginCall call) {
        android.content.SharedPreferences p = getContext().getSharedPreferences("fox_geraet", Context.MODE_PRIVATE);
        String id = p.getString("id", "");
        if (id.isEmpty()) {
            id = "android-" + java.util.UUID.randomUUID();
            p.edit().putString("id", id).commit();
        }
        JSObject o = new JSObject();
        o.put("id", id);
        call.resolve(o);
    }

    /** Alte Sicherungen ohne Passwort im Download-Ordner zählen oder (del) löschen. Sieht nur eigene Dateien. */
    @PluginMethod
    public void oldBackups(PluginCall call) {
        final boolean del = Boolean.TRUE.equals(call.getBoolean("del", false));
        final java.util.regex.Pattern re = java.util.regex.Pattern.compile("Fox-Rechnung-Sicherung \\d{4}-\\d\\d-\\d\\d( \\(\\d+\\))?\\.json");
        new Thread(() -> {
            try {
                int n = 0;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContext().getContentResolver();
                    Uri base = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    try (Cursor c = cr.query(base, new String[]{MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME},
                            MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?", new String[]{Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/Sicherung/%"}, null)) {
                        while (c != null && c.moveToNext()) {
                            String nm = c.getString(1);
                            if (nm == null || !re.matcher(nm).matches()) continue;
                            if (!del || cr.delete(android.content.ContentUris.withAppendedId(base, c.getLong(0)), null, null) > 0) n++;
                        }
                    }
                } else {
                    File[] l = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), FOLDER + "/Sicherung").listFiles();
                    if (l != null) for (File f : l) if (re.matcher(f.getName()).matches() && (!del || f.delete())) n++;
                }
                JSObject o = new JSObject();
                o.put("n", n);
                call.resolve(o);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Nicht möglich" : e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void mailSetPass(PluginCall call) {
        String p = call.getString("pass", "");
        if (!putSecret(call, "pass", p == null ? "" : p.replace(" ", ""))) return;
        call.resolve();
    }

    @PluginMethod
    public void mailHasPass(PluginCall call) {
        JSObject o = new JSObject();
        String p = mailPrefs().getString("pass", "");
        o.put("has", p != null && !p.isEmpty());
        call.resolve(o);
    }

    @PluginMethod
    public void sendMail(PluginCall call) {
        new Thread(() -> {
            try {
                final String host = call.getString("host", "");
                final int port = call.getInt("port", 465);
                final String sec = call.getString("secure", "ssl");
                final String user = call.getString("user", "");
                final String pass = mailPrefs().getString("pass", "");
                if (pass == null || pass.isEmpty()) {
                    throw new Exception("Das App-Passwort fehlt (Einstellungen › E-Mail-Versand).");
                }
                Properties p = new Properties();
                p.put("mail.smtp.host", host);
                p.put("mail.smtp.port", String.valueOf(port));
                p.put("mail.smtp.auth", "true");
                p.put("mail.smtp.connectiontimeout", "20000");
                p.put("mail.smtp.timeout", "40000");
                p.put("mail.smtp.writetimeout", "40000");
                if ("ssl".equals(sec)) {
                    p.put("mail.smtp.ssl.enable", "true");
                    p.put("mail.smtp.ssl.checkserveridentity", "true");
                } else {
                    p.put("mail.smtp.starttls.enable", "true");
                    p.put("mail.smtp.starttls.required", "true");
                }
                Session s = Session.getInstance(p, new Authenticator() {
                    @Override
                    protected PasswordAuthentication getPasswordAuthentication() {
                        return new PasswordAuthentication(user, pass);
                    }
                });
                MimeMessage m = new MimeMessage(s);
                m.setFrom(new InternetAddress(call.getString("from", user), call.getString("fromName", ""), "UTF-8"));
                m.setRecipients(Message.RecipientType.TO, InternetAddress.parse(call.getString("to", ""), false));
                String cc = call.getString("cc", "");
                if (cc != null && !cc.isEmpty()) {
                    m.setRecipients(Message.RecipientType.CC, InternetAddress.parse(cc, false));
                }
                String bcc = call.getString("bcc", "");
                if (bcc != null && !bcc.isEmpty()) {
                    m.setRecipients(Message.RecipientType.BCC, InternetAddress.parse(bcc, false));
                }
                m.setSubject(call.getString("subject", ""), "UTF-8");
                m.setSentDate(new Date());
                Multipart mp = new MimeMultipart();
                MimeBodyPart tb = new MimeBodyPart();
                tb.setText(call.getString("text", ""), "UTF-8");
                mp.addBodyPart(tb);
                com.getcapacitor.JSArray atts = call.getArray("attachments", new com.getcapacitor.JSArray());
                for (int i = 0; i < atts.length(); i++) {
                    org.json.JSONObject a = atts.getJSONObject(i);
                    MimeBodyPart ap = new MimeBodyPart();
                    byte[] data = Base64.decode(a.optString("data", ""), Base64.DEFAULT);
                    ap.setDataHandler(new DataHandler(new ByteArrayDataSource(data, a.optString("mime", "application/pdf"))));
                    ap.setFileName(MimeUtility.encodeText(a.optString("name", "Anhang.pdf"), "UTF-8", null));
                    mp.addBodyPart(ap);
                }
                m.setContent(mp);
                Transport.send(m);
                call.resolve();
            } catch (AuthenticationFailedException e) {
                call.reject("Anmeldung abgelehnt – bitte E-Mail-Adresse und App-Passwort prüfen.");
            } catch (Exception e) {
                String msg = e.getMessage();
                call.reject(msg == null ? "Senden fehlgeschlagen" : msg);
            }
        }).start();
    }

    // Vorschau in der App: Android zeichnet jede PDF-Seite als Bild (weisser Hintergrund).
    @PluginMethod
    public void render(PluginCall call) {
        final int width = Math.max(600, Math.min(2000, call.getInt("width", 1240)));
        new Thread(() -> {
            try {
                byte[] b = bytes(call);
                if (b.length < 200) {
                    throw new Exception("PDF ist leer (" + b.length + " Bytes)");
                }
                File f = cacheFile("vorschau.pdf", b);
                JSArray pages = new JSArray();
                try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
                     PdfRenderer r = new PdfRenderer(fd)) {
                    int n = Math.min(r.getPageCount(), 30);
                    for (int i = 0; i < n; i++) {
                        try (PdfRenderer.Page pg = r.openPage(i)) {
                            int h = Math.round(width * (float) pg.getHeight() / pg.getWidth());
                            Bitmap bm = Bitmap.createBitmap(width, h, Bitmap.Config.ARGB_8888);
                            bm.eraseColor(Color.WHITE);
                            pg.render(bm, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                            ByteArrayOutputStream o = new ByteArrayOutputStream();
                            bm.compress(Bitmap.CompressFormat.JPEG, 88, o);
                            bm.recycle();
                            pages.put(Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP));
                        }
                    }
                }
                JSObject res = new JSObject();
                res.put("pages", pages);
                res.put("bytes", b.length);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Vorschau fehlgeschlagen" : e.getMessage());
            }
        }).start();
    }

    // Oeffnet die Datei in einer passenden App (PDF-Anzeige).
    // Rechnung in Fox PDF oeffnen (bearbeiten, unterschreiben) – kommt mit "Zurueck an Fox Rechnung" wieder
    @PluginMethod
    public void toFoxPdf(PluginCall call) {
        try {
            String name = call.getString("name", "Rechnung.pdf");
            File f = cacheFile(name, bytes(call));
            Uri u = shareUri(f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(u, "application/pdf");
            i.setClipData(android.content.ClipData.newRawUri(name, u));
            i.setClassName("de.foxpdf.app", "de.foxpdf.app.MainActivity");
            i.putExtra("de.foxpdf.FROM", "de.foxrechnung.app");
            String ret = call.getString("ret", "");
            if (ret != null && !ret.isEmpty()) {
                i.putExtra("de.foxpdf.RETURN", ret);
            }
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            JSObject r = new JSObject();
            try {
                getActivity().startActivity(i);
                r.put("ok", true);
            } catch (ActivityNotFoundException ex) {
                r.put("ok", false);
            }
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Öffnen fehlgeschlagen" : e.getMessage());
        }
    }

    @PluginMethod
    public void open(PluginCall call) {
        try {
            String name = call.getString("name", "datei.pdf");
            String mime = call.getString("mime", "application/pdf");
            File f = cacheFile(name, bytes(call));
            Intent i = new Intent(Intent.ACTION_VIEW);
            Uri vu = shareUri(f);
            i.setDataAndType(vu, mime);
            i.setClipData(android.content.ClipData.newRawUri(name, vu));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getActivity().startActivity(i);
            } catch (ActivityNotFoundException ex) {
                call.reject("Keine App zum Anzeigen von PDFs gefunden. Installiere z. B. Google PDF Viewer oder Adobe Acrobat.");
                return;
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Öffnen fehlgeschlagen" : e.getMessage());
        }
    }
}
