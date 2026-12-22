package io.github.t1doo.island.update;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Downloaded builds of the game, kept as folders under one root: {@code b<build>} is a complete, checked copy
 * of every file of that build, {@code tmp<build>} is one still being put together. A build is assembled from
 * the files the app already has (same hash: copied) plus the ones that changed (downloaded), every file is
 * checked against the manifest's SHA-256, and only then is the folder renamed to its final name. So a folder
 * called {@code b<build>} is always whole. No Android classes here, so this is tested on a plain JVM.
 */
public final class LiveBundles {

    /** The files the app is running now: the installer's own, or a downloaded bundle. */
    public interface Source {
        InputStream open(String path) throws IOException;
    }

    /** The live site: opens a path relative to the site's root. */
    public interface Remote {
        InputStream open(String path, String cacheKey) throws IOException;
    }

    public interface Progress {
        /** @param done bytes downloaded so far, @param total bytes this update downloads in all */
        void report(long done, long total);
    }

    private static final int ATTEMPTS = 3;

    private final File root;

    public LiveBundles(File root) {
        this.root = root;
    }

    public File dir(long build) {
        return new File(root, "b" + build);
    }

    private File tmp(long build) {
        return new File(root, "tmp" + build);
    }

    /** True when {@code path} is one of this store's complete bundles. */
    public boolean owns(String path) {
        if (path == null || path.isEmpty()) return false;
        File f = new File(path);
        return root.equals(f.getParentFile()) && buildOf(f.getName(), "b") > 0 && new File(f, Manifest.NAME).isFile();
    }

    private static long buildOf(String name, String prefix) {
        if (!name.startsWith(prefix)) return 0;
        try {
            return Long.parseLong(name.substring(prefix.length()));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** The newest complete bundle on disk, or 0 when there is none. */
    public long newest() {
        long best = 0;
        File[] list = root.listFiles();
        if (list != null) for (File f : list) if (f.isDirectory() && new File(f, Manifest.NAME).isFile()) best = Math.max(best, buildOf(f.getName(), "b"));
        return best;
    }

    public Manifest manifest(long build) throws IOException {
        try (InputStream in = new FileInputStream(new File(dir(build), Manifest.NAME))) {
            return Manifest.parse(readAll(in));
        } catch (org.json.JSONException e) {
            throw new IOException(e);
        }
    }

    /** A {@link Source} that reads from a complete bundle. */
    public Source source(long build) {
        File dir = dir(build);
        return (path) -> new FileInputStream(new File(dir, path));
    }

    /** Bytes that building {@code next} would download, given the app has {@code current}. */
    public long downloadSize(Manifest current, Manifest next) {
        Map<String, String> have = byHash(current);
        long total = 0;
        File work = tmp(next.build);
        for (Map.Entry<String, Manifest.Entry> e : next.files.entrySet()) {
            if (have.containsKey(e.getValue().hash)) continue;
            File done = new File(work, e.getKey());
            if (done.isFile() && done.length() == e.getValue().size) continue;   // already fetched by an interrupted run
            total += e.getValue().size;
        }
        return total;
    }

    private static Map<String, String> byHash(Manifest m) {
        Map<String, String> out = new HashMap<>();
        for (Map.Entry<String, Manifest.Entry> e : m.files.entrySet()) out.put(e.getValue().hash, e.getKey());
        return out;
    }

    /**
     * Puts together the bundle for {@code next} and returns its folder. Safe to call again after a failure:
     * files an earlier run already fetched are checked and kept.
     */
    public File build(Manifest current, Source currentFiles, Manifest next, Remote remote, Progress progress) throws IOException {
        File done = dir(next.build);
        if (new File(done, Manifest.NAME).isFile()) return done;
        File work = tmp(next.build);
        if (!work.isDirectory() && !work.mkdirs()) throw new IOException("cannot create " + work);

        Map<String, String> have = byHash(current);
        List<String> missing = new ArrayList<>();
        long total = 0;
        for (Map.Entry<String, Manifest.Entry> e : next.files.entrySet()) {
            String path = e.getKey();
            Manifest.Entry want = e.getValue();
            File out = new File(work, path);
            if (out.isFile() && out.length() == want.size && want.hash.equals(hash(out))) continue;
            String from = have.get(want.hash);
            if (from != null) {
                try (InputStream in = currentFiles.open(from)) {
                    if (want.hash.equals(write(in, out, null))) continue;
                } catch (IOException ignored) {
                    // the copy we have is unreadable or damaged: fetch this file instead
                }
            }
            missing.add(path);
            total += want.size;
        }

        java.util.Collections.sort(missing);
        long[] got = { 0 };
        if (progress != null) progress.report(0, total);
        for (String path : missing) {
            Manifest.Entry want = next.files.get(path);
            File out = new File(work, path);
            IOException last = null;
            boolean ok = false;
            for (int attempt = 0; attempt < ATTEMPTS && !ok; attempt++) {
                long before = got[0];
                final long sum = total;
                try (InputStream in = remote.open(path, want.hash.substring(0, 12))) {
                    String h = write(in, out, (n) -> {
                        got[0] += n;
                        if (progress != null) progress.report(Math.min(got[0], sum), sum);
                    });
                    if (want.hash.equals(h)) ok = true;
                    else last = new IOException("the site served a different " + path + " than its list promises");
                } catch (IOException e) {
                    last = e;
                }
                if (!ok) got[0] = before;
            }
            if (!ok) throw last;
        }

        try (OutputStream os = new FileOutputStream(new File(work, Manifest.NAME))) {
            os.write(next.raw);
        }
        if (!work.renameTo(done)) throw new IOException("cannot finish " + done);
        return done;
    }

    /**
     * Tidies up at start-up: deletes every complete bundle except {@code keep} (0: none), and every half-built
     * one that is not newer than {@code active}, the build the app is showing. A half-built newer one stays so
     * its download can carry on.
     */
    public void clean(long keep, long active) {
        File[] list = root.listFiles();
        if (list == null) return;
        for (File f : list) {
            long done = buildOf(f.getName(), "b");
            long half = buildOf(f.getName(), "tmp");
            if ((done != 0 && done == keep) || half > active) continue;
            delete(f);
        }
    }

    public void remove(long build) {
        delete(dir(build));
        delete(tmp(build));
    }

    private static void delete(File f) {
        File[] list = f.listFiles();
        if (list != null) for (File c : list) delete(c);
        f.delete();
    }

    private interface Counter {
        void add(int bytes);
    }

    /** Copies {@code in} to {@code out} and returns the SHA-256 of what was written. */
    private static String write(InputStream in, File out, Counter counter) throws IOException {
        File parent = out.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("cannot create " + parent);
        MessageDigest md = sha256();
        byte[] buf = new byte[64 * 1024];
        try (OutputStream os = new FileOutputStream(out)) {
            for (int n; (n = in.read(buf)) > 0; ) {
                os.write(buf, 0, n);
                md.update(buf, 0, n);
                if (counter != null) counter.add(n);
            }
        }
        return hex(md.digest());
    }

    static String hash(File f) throws IOException {
        MessageDigest md = sha256();
        byte[] buf = new byte[64 * 1024];
        try (InputStream in = new FileInputStream(f)) {
            for (int n; (n = in.read(buf)) > 0; ) md.update(buf, 0, n);
        }
        return hex(md.digest());
    }

    public static byte[] readAll(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(Character.forDigit((b >> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
        return sb.toString();
    }

    static byte[] utf8(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }
}
