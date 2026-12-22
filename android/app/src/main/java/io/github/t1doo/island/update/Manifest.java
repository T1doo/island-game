package io.github.t1doo.island.update;

import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The list of files that make up one build of the game (tools/app/manifest.mjs writes it as app-manifest.json). */
public final class Manifest {

    public static final String NAME = "app-manifest.json";

    public static final class Entry {

        public final String hash;
        public final long size;

        Entry(String hash, long size) {
            this.hash = hash;
            this.size = size;
        }
    }

    /** Builds are ordered by this number: a larger one is newer. */
    public final long build;
    public final String commit;
    /** The lowest installer version that can run this build. */
    public final int shell;
    /** Where a newer installer can be downloaded. */
    public final String apk;
    public final Map<String, Entry> files;
    /** The bytes the manifest was read from, kept so a downloaded bundle stores exactly what the site served. */
    public final byte[] raw;

    private Manifest(long build, String commit, int shell, String apk, Map<String, Entry> files, byte[] raw) {
        this.build = build;
        this.commit = commit;
        this.shell = shell;
        this.apk = apk;
        this.files = files;
        this.raw = raw;
    }

    public static Manifest parse(byte[] raw) throws JSONException {
        JSONObject o = new JSONObject(new String(raw, StandardCharsets.UTF_8));
        if (o.getInt("format") != 1) throw new JSONException("unknown manifest format");
        JSONObject list = o.getJSONObject("files");
        Map<String, Entry> files = new LinkedHashMap<>();
        for (Iterator<String> it = list.keys(); it.hasNext(); ) {
            String path = it.next();
            if (!safePath(path)) throw new JSONException("unsafe path in manifest: " + path);
            JSONArray e = list.getJSONArray(path);
            String hash = e.getString(0);
            if (!hash.matches("[0-9a-f]{64}")) throw new JSONException("bad hash for " + path);
            files.put(path, new Entry(hash, e.getLong(1)));
        }
        if (!files.containsKey("index.html")) throw new JSONException("manifest has no index.html");
        return new Manifest(o.getLong("build"), o.optString("commit", ""), o.optInt("shell", 1), o.optString("apk", ""), files, raw);
    }

    /** A plain relative path: no empty, "." or ".." segments, no backslashes, nothing that could leave the bundle folder. */
    static boolean safePath(String path) {
        if (path.isEmpty() || path.startsWith("/") || path.contains("\\") || path.contains(":")) return false;
        for (String part : path.split("/", -1)) {
            if (part.isEmpty() || part.equals(".") || part.equals("..")) return false;
        }
        return true;
    }
}
