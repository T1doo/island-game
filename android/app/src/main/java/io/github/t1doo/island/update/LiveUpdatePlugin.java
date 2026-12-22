package io.github.t1doo.island.update;

import android.os.StatFs;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import io.github.t1doo.island.BuildConfig;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * What the game's page can ask of {@link LiveUpdate}: which build is running, fetch a newer one from the live
 * site, and switch to it. See src/app/AppShell.ts for the other side.
 */
@CapacitorPlugin(name = "LiveUpdate")
public class LiveUpdatePlugin extends Plugin {

    private static final long SPARE_BYTES = 64L * 1024 * 1024;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private LiveUpdate live;

    @Override
    public void load() {
        live = new LiveUpdate(getContext());
    }

    /** The build the page is running right now. */
    private long active() {
        String path = bridge.getServerBasePath();
        if (live.bundles.owns(path)) {
            try {
                return Long.parseLong(new java.io.File(path).getName().substring(1));
            } catch (NumberFormatException ignored) {}
        }
        return 0;
    }

    private Manifest activeManifest() throws IOException {
        long active = active();
        return active != 0 ? live.bundles.manifest(active) : live.builtin();
    }

    @PluginMethod
    public void info(PluginCall call) {
        try {
            Manifest m = activeManifest();
            JSObject out = new JSObject();
            out.put("build", m.build);
            out.put("commit", m.commit);
            out.put("downloaded", active() != 0);
            out.put("shell", BuildConfig.SHELL_VERSION);
            out.put("version", BuildConfig.VERSION_NAME);
            call.resolve(out);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), e);
        }
    }

    /** The page calls this once it is up, which ends the trial of a freshly downloaded build. */
    @PluginMethod
    public void confirm(PluginCall call) {
        live.confirm();
        call.resolve();
    }

    /**
     * Looks at the live site and downloads a newer build if there is one. Resolves with status "current",
     * "ready" (downloaded, waiting for {@link #apply}) or "shell" (a newer installer is needed first).
     * Sends a "found" event {build, size} when there is something to fetch, then "progress" events
     * {done, total} in bytes while it downloads.
     */
    @PluginMethod
    public void sync(PluginCall call) {
        String base = call.getString("url", "");
        // Debug builds may also use plain http, so tools/app/device-test.mjs can serve a build from the test machine.
        boolean secure = base.startsWith("https://") || (BuildConfig.DEBUG && base.startsWith("http://"));
        if (!secure || !base.endsWith("/")) {
            call.reject("url must be an https address ending in /");
            return;
        }
        worker.execute(() -> {
            try {
                call.resolve(sync(base));
            } catch (Throwable t) {
                Log.w(LiveUpdate.TAG, "update failed", t);
                call.reject(t.getClass().getSimpleName() + ": " + t.getMessage());
            }
        });
    }

    private JSObject sync(String base) throws Exception {
        Manifest current = activeManifest();
        long active = active();
        Manifest next;
        try (InputStream in = open(base + Manifest.NAME + "?t=" + System.currentTimeMillis())) {
            next = Manifest.parse(LiveBundles.readAll(in));
        }
        JSObject out = new JSObject();
        out.put("build", next.build);
        out.put("commit", next.commit);
        if (next.shell > BuildConfig.SHELL_VERSION) {
            out.put("status", "shell");
            out.put("apk", next.apk);
            return out;
        }
        if (next.build <= current.build || next.build == live.bad()) {
            out.put("status", "current");
            return out;
        }
        long size = live.bundles.downloadSize(current, next);
        long whole = 0;
        for (Manifest.Entry e : next.files.values()) whole += e.size;
        StatFs fs = new StatFs(getContext().getFilesDir().getPath());
        if (fs.getAvailableBytes() < whole + SPARE_BYTES) throw new IOException("not enough free storage");

        JSObject found = new JSObject();
        found.put("build", next.build);
        found.put("size", size);
        notifyListeners("found", found);

        LiveBundles.Source files = active != 0 ? live.bundles.source(active) : live.builtinFiles();
        long[] last = { 0 };
        live.bundles.build(current, files, next, (path, key) -> open(base + path + "?v=" + key), (done, total) -> {
            long now = System.currentTimeMillis();
            if (done < total && now - last[0] < 150) return;
            last[0] = now;
            JSObject p = new JSObject();
            p.put("done", done);
            p.put("total", total);
            notifyListeners("progress", p);
        });
        out.put("status", "ready");
        out.put("size", size);
        return out;
    }

    /** Switches to the newest downloaded build and reloads the page. Resolves with {applied: false} when there is nothing newer. */
    @PluginMethod
    public void apply(PluginCall call) {
        worker.execute(() -> {
            try {
                long newest = live.bundles.newest();
                JSObject out = new JSObject();
                boolean go = newest > activeManifest().build && newest != live.bad();
                out.put("applied", go);
                call.resolve(out);
                if (!go) return;
                live.choose(newest);
                String path = live.bundles.dir(newest).getAbsolutePath();
                bridge.executeOnMainThread(() -> bridge.setServerBasePath(path));
            } catch (Throwable t) {
                call.reject(t.getClass().getSimpleName() + ": " + t.getMessage());
            }
        });
    }

    private static InputStream open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        int code = c.getResponseCode();
        if (code != 200) {
            c.disconnect();
            throw new IOException("HTTP " + code + " for " + url);
        }
        return c.getInputStream();
    }
}
