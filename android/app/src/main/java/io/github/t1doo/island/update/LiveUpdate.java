package io.github.t1doo.island.update;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;

/**
 * Chooses which copy of the game the app shows: the one inside the installer, or a newer one that was downloaded.
 * The choice is handed to Capacitor through the setting it already reads at start-up (the "server base path"),
 * which Capacitor itself clears whenever a new installer is installed.
 *
 * A downloaded build is on trial until the page reports that the game has loaded. If that fails three times, the app
 * goes back to the installer's copy and never tries that build again, so a broken update cannot lock anyone out.
 */
public final class LiveUpdate {

    static final String TAG = "LiveUpdate";
    // Capacitor's own names (com.getcapacitor.plugin.WebView)
    private static final String CAP_PREFS = "CapWebViewSettings";
    private static final String CAP_PATH = "serverBasePath";

    private static final String PREFS = "LiveUpdate";
    private static final String TRIAL = "trial";
    private static final String TRIAL_RUNS = "trialRuns";
    private static final String BAD = "bad";
    private static final int TRIAL_LIMIT = 3;   // more than two: a player may close the app while it loads

    private final Context context;
    private final SharedPreferences prefs;
    private final SharedPreferences capPrefs;
    public final LiveBundles bundles;

    public LiveUpdate(Context context) {
        this.context = context.getApplicationContext();
        this.prefs = this.context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        this.capPrefs = this.context.getSharedPreferences(CAP_PREFS, Context.MODE_PRIVATE);
        this.bundles = new LiveBundles(new File(this.context.getFilesDir(), "live"));
    }

    /** The build packed inside the installer. */
    public Manifest builtin() throws IOException {
        try (InputStream in = context.getAssets().open("public/" + Manifest.NAME)) {
            return Manifest.parse(LiveBundles.readAll(in));
        } catch (org.json.JSONException e) {
            throw new IOException(e);
        }
    }

    public LiveBundles.Source builtinFiles() {
        return (path) -> context.getAssets().open("public/" + path);
    }

    /** The downloaded build the app is set to show, or 0 for the installer's own. */
    public long chosen() {
        String path = capPrefs.getString(CAP_PATH, "");
        if (!bundles.owns(path)) return 0;
        try {
            return Long.parseLong(new File(path).getName().substring(1));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    public long bad() {
        return prefs.getLong(BAD, 0);
    }

    /** Points the app at a downloaded build (0: back to the installer's own) and starts its trial. */
    public void choose(long build) {
        capPrefs.edit().putString(CAP_PATH, build == 0 ? "" : bundles.dir(build).getAbsolutePath()).apply();
        prefs.edit().putLong(TRIAL, build).putInt(TRIAL_RUNS, 0).apply();
    }

    /** The game loaded: the build it came from is good. */
    public void confirm() {
        prefs.edit().remove(TRIAL).remove(TRIAL_RUNS).apply();
    }

    /** Call before Capacitor starts. Never throws: on any trouble the installer's copy is shown. */
    public static void prepareLaunch(Context context) {
        try {
            new LiveUpdate(context).prepare();
        } catch (Throwable t) {
            Log.w(TAG, "falling back to the built-in copy", t);
            try {
                context.getSharedPreferences(CAP_PREFS, Context.MODE_PRIVATE).edit().putString(CAP_PATH, "").apply();
            } catch (Throwable ignored) {}
        }
    }

    private void prepare() throws IOException {
        long builtin = builtin().build;
        long chosen = chosen();
        long trial = prefs.getLong(TRIAL, 0);

        if (trial != 0 && trial == chosen) {
            int runs = prefs.getInt(TRIAL_RUNS, 0) + 1;
            if (runs >= TRIAL_LIMIT) {
                Log.w(TAG, "build " + trial + " never finished loading; going back");
                prefs.edit().putLong(BAD, trial).remove(TRIAL).remove(TRIAL_RUNS).apply();
                capPrefs.edit().putString(CAP_PATH, "").apply();
                bundles.remove(trial);
                chosen = 0;
            } else {
                prefs.edit().putInt(TRIAL_RUNS, runs).apply();
            }
        } else if (trial != 0) {
            confirm();
        }

        if (chosen != 0 && chosen <= builtin) {   // a newer installer was installed over an older download
            capPrefs.edit().putString(CAP_PATH, "").apply();
            chosen = 0;
        }

        long active = chosen != 0 ? chosen : builtin;
        long newest = bundles.newest();
        if (newest > active && newest != bad()) {
            Log.i(TAG, "switching to downloaded build " + newest);
            choose(newest);
            chosen = newest;
        }
        bundles.clean(chosen, chosen != 0 ? chosen : builtin);
    }
}
