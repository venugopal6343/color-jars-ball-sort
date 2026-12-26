package com.colorjars.ballsort;

import android.app.Activity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

/**
 * Google Play In-App Updates. check() asks Google Play whether a newer version is out;
 * start() opens Google Play's full-screen update (download, install, restart the game).
 * On a copy not installed from Google Play, check() just says no update.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private AppUpdateManager manager;
    private boolean started = false;

    private AppUpdateManager mgr() {
        if (manager == null) manager = AppUpdateManagerFactory.create(getContext());
        return manager;
    }

    @PluginMethod
    public void check(PluginCall call) {
        try {
            mgr().getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    int a = info.updateAvailability();
                    JSObject o = new JSObject();
                    o.put("available", a == UpdateAvailability.UPDATE_AVAILABLE);
                    o.put("inProgress", a == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS);
                    o.put("versionCode", info.availableVersionCode());
                    o.put("immediate", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    o.put("flexible", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE));
                    Integer stale = info.clientVersionStalenessDays();
                    o.put("staleDays", stale == null ? -1 : stale);
                    o.put("priority", info.updatePriority());
                    call.resolve(o);
                })
                .addOnFailureListener(e -> call.resolve(none(e)));
        } catch (Exception e) {
            call.resolve(none(e));
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        Activity act = getActivity();
        if (act == null) {
            call.reject("No activity", "FAILED");
            return;
        }
        try {
            mgr().getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    int a = info.updateAvailability();
                    boolean ok = (a == UpdateAvailability.UPDATE_AVAILABLE || a == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
                        && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE);
                    if (!ok) {
                        call.reject("No update to install", "NOT_AVAILABLE");
                        return;
                    }
                    started = true;
                    launch(info, act, call);
                })
                .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage()), "FAILED"));
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "FAILED");
        }
    }

    private void launch(AppUpdateInfo info, Activity act, PluginCall call) {
        try {
            mgr().startUpdateFlow(info, act, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build())
                .addOnSuccessListener(code -> {
                    if (call == null) return;
                    JSObject o = new JSObject();
                    o.put("result", code == Activity.RESULT_OK ? "ok" : code == Activity.RESULT_CANCELED ? "cancelled" : "failed");
                    call.resolve(o);
                })
                .addOnFailureListener(e -> { if (call != null) call.reject(String.valueOf(e.getMessage()), "FAILED"); });
        } catch (Exception e) {
            if (call != null) call.reject(String.valueOf(e.getMessage()), "FAILED");
        }
    }

    /** Google asks apps to resume an update the player already accepted when they come back to the game. */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (!started) return;
        try {
            mgr().getAppUpdateInfo().addOnSuccessListener(info -> {
                Activity act = getActivity();
                if (act != null && info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) launch(info, act, null);
            });
        } catch (Exception ignored) {
        }
    }

    private static JSObject none(Exception e) {
        JSObject o = new JSObject();
        o.put("available", false);
        o.put("inProgress", false);
        o.put("immediate", false);
        o.put("error", e == null ? "" : String.valueOf(e.getMessage()));
        return o;
    }
}
