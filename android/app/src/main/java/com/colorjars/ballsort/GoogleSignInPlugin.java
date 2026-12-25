package com.colorjars.ballsort;

import android.os.Bundle;
import androidx.annotation.NonNull;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CredentialOption;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/**
 * Sign in with Google (Android Credential Manager). Returns a Google ID token that the game
 * exchanges with Firebase Auth. No passwords are ever seen by the app.
 *
 * signIn({clientId, mode}): mode "auto" = silent, only an account that already signed in to this app;
 * "sheet" = Google account bottom sheet; "button" = full Sign in with Google flow (lets the player add an account).
 * Rejects with code CANCELLED, NO_CREDENTIAL or FAILED.
 */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    private final Executor exec = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void signIn(PluginCall call) {
        String clientId = call.getString("clientId");
        String mode = call.getString("mode", "sheet");
        if (clientId == null || clientId.isEmpty()) {
            call.reject("Missing client id", "FAILED");
            return;
        }
        if (getActivity() == null) {
            call.reject("No activity", "FAILED");
            return;
        }
        CredentialOption option;
        if ("button".equals(mode)) {
            option = new GetSignInWithGoogleOption.Builder(clientId).build();
        } else {
            boolean auto = "auto".equals(mode);
            option = new GetGoogleIdOption.Builder()
                .setServerClientId(clientId)
                .setFilterByAuthorizedAccounts(auto)
                .setAutoSelectEnabled(auto)
                .build();
        }
        GetCredentialRequest req = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager cm = CredentialManager.create(getContext());
        try {
            cm.getCredentialAsync(getActivity(), req, null, exec,
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse r) {
                        Credential c = r.getCredential();
                        if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                            try {
                                Bundle data = c.getData();
                                GoogleIdTokenCredential g = GoogleIdTokenCredential.createFrom(data);
                                JSObject o = new JSObject();
                                o.put("idToken", g.getIdToken());
                                o.put("email", g.getId());
                                o.put("name", g.getDisplayName() == null ? "" : g.getDisplayName());
                                call.resolve(o);
                            } catch (Exception e) {
                                call.reject("Bad Google credential", "FAILED");
                            }
                        } else {
                            call.reject("Unexpected credential", "FAILED");
                        }
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) call.reject("Cancelled", "CANCELLED");
                        else if (e instanceof NoCredentialException) call.reject("No Google account", "NO_CREDENTIAL");
                        else call.reject(String.valueOf(e.getMessage()), "FAILED");
                    }
                });
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "FAILED");
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        try {
            CredentialManager.create(getContext()).clearCredentialStateAsync(new ClearCredentialStateRequest(), null, exec,
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override
                    public void onResult(Void v) { call.resolve(); }

                    @Override
                    public void onError(@NonNull ClearCredentialException e) { call.resolve(); }
                });
        } catch (Exception e) {
            call.resolve();
        }
    }

    /** A random id for this install, kept in no-backup storage (so two phones restored from one backup never share it). */
    @PluginMethod
    public void deviceId(PluginCall call) {
        try {
            File f = new File(getContext().getNoBackupFilesDir(), "cj_device_id");
            String id = null;
            if (f.exists()) {
                byte[] b = new byte[64];
                int n;
                try (FileInputStream in = new FileInputStream(f)) { n = in.read(b); }
                if (n > 0) id = new String(b, 0, n, StandardCharsets.US_ASCII).trim();
            }
            if (id == null || !id.matches("d[0-9a-f]{16}")) {
                byte[] r = new byte[8];
                new SecureRandom().nextBytes(r);
                StringBuilder sb = new StringBuilder("d");
                for (byte x : r) sb.append(String.format("%02x", x));
                id = sb.toString();
                try (FileOutputStream out = new FileOutputStream(f)) { out.write(id.getBytes(StandardCharsets.US_ASCII)); }
            }
            JSObject o = new JSObject();
            o.put("id", id);
            call.resolve(o);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "FAILED");
        }
    }
}
