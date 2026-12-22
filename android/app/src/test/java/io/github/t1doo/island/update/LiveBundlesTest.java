package io.github.t1doo.island.update;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class LiveBundlesTest {

    @Rule
    public TemporaryFolder tmp = new TemporaryFolder();

    private File root;
    private LiveBundles bundles;

    @Before
    public void setUp() throws IOException {
        root = tmp.newFolder("live");
        bundles = new LiveBundles(root);
    }

    private static String sha(byte[] data) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static byte[] bytes(String s) {
        return LiveBundles.utf8(s);
    }

    /** A build as the site would serve it: its files and the manifest that lists them. */
    private static final class Site {

        final Map<String, byte[]> files = new LinkedHashMap<>();
        final List<String> fetched = new ArrayList<>();
        Manifest manifest;

        Site(long build, int shell, String... pathsAndContents) throws Exception {
            StringBuilder json = new StringBuilder("{\"format\":1,\"build\":" + build + ",\"commit\":\"c" + build + "\",\"shell\":" + shell + ",\"apk\":\"https://example.invalid/a.apk\",\"files\":{");
            for (int i = 0; i < pathsAndContents.length; i += 2) {
                byte[] data = bytes(pathsAndContents[i + 1]);
                files.put(pathsAndContents[i], data);
                if (i > 0) json.append(',');
                json.append('"').append(pathsAndContents[i]).append("\":[\"").append(sha(data)).append("\",").append(data.length).append(']');
            }
            manifest = Manifest.parse(bytes(json.append("}}").toString()));
        }

        LiveBundles.Source source() {
            return (path) -> {
                byte[] data = files.get(path);
                if (data == null) throw new IOException("no " + path);
                return new ByteArrayInputStream(data);
            };
        }

        LiveBundles.Remote remote() {
            return (path, key) -> {
                fetched.add(path);
                byte[] data = files.get(path);
                if (data == null) throw new IOException("404 " + path);
                return new ByteArrayInputStream(data);
            };
        }
    }

    private static String read(File f) throws IOException {
        return new String(Files.readAllBytes(f.toPath()), "UTF-8");
    }

    @Test
    public void downloadsOnlyWhatChangedAndCopiesTheRest() throws Exception {
        Site v1 = new Site(100, 1, "index.html", "<v1>", "assets/app-1.js", "js one", "models/palm.glb", "PALM", "audio/sea.ogg", "SEA");
        Site v2 = new Site(200, 1, "index.html", "<v2>", "assets/app-2.js", "js two", "models/palm.glb", "PALM", "sounds/sea.ogg", "SEA");

        assertEquals(bytes("<v2>").length + bytes("js two").length, bundles.downloadSize(v1.manifest, v2.manifest));
        long[] seen = { -1, -1 };
        File dir = bundles.build(v1.manifest, v1.source(), v2.manifest, v2.remote(), (done, total) -> {
            assertTrue(done >= seen[0]);
            seen[0] = done;
            seen[1] = total;
        });

        assertEquals(bundles.dir(200), dir);
        assertEquals(List.of("assets/app-2.js", "index.html"), v2.fetched);   // the moved sound and the palm came from v1
        assertEquals("<v2>", read(new File(dir, "index.html")));
        assertEquals("js two", read(new File(dir, "assets/app-2.js")));
        assertEquals("PALM", read(new File(dir, "models/palm.glb")));
        assertEquals("SEA", read(new File(dir, "sounds/sea.ogg")));
        assertFalse(new File(dir, "assets/app-1.js").exists());
        assertArrayEquals(v2.manifest.raw, Files.readAllBytes(new File(dir, Manifest.NAME).toPath()));
        assertEquals(seen[1], seen[0]);
        assertEquals(200, bundles.newest());
        assertTrue(bundles.owns(dir.getAbsolutePath()));
        assertEquals(200, bundles.manifest(200).build);
        assertEquals(0, root.listFiles((f) -> f.getName().startsWith("tmp")).length);
    }

    @Test
    public void aSecondUpdateBuildsOnTheDownloadedOne() throws Exception {
        Site v1 = new Site(100, 1, "index.html", "<v1>", "a.bin", "AAAA");
        Site v2 = new Site(200, 1, "index.html", "<v2>", "a.bin", "AAAA", "b.bin", "BBBB");
        Site v3 = new Site(300, 1, "index.html", "<v3>", "a.bin", "AAAA", "b.bin", "BBBB");
        bundles.build(v1.manifest, v1.source(), v2.manifest, v2.remote(), null);
        bundles.build(bundles.manifest(200), bundles.source(200), v3.manifest, v3.remote(), null);
        assertEquals(List.of("index.html"), v3.fetched);
        assertEquals("BBBB", read(new File(bundles.dir(300), "b.bin")));
        assertEquals(300, bundles.newest());
    }

    @Test
    public void aFileThatDoesNotMatchItsHashIsRefusedAndNothingIsInstalled() throws Exception {
        Site v1 = new Site(100, 1, "index.html", "<v1>");
        Site v2 = new Site(200, 1, "index.html", "<v2>", "big.bin", "RIGHT");
        v2.files.put("big.bin", bytes("WRONG"));   // the site changed under us, or the download was damaged
        try {
            bundles.build(v1.manifest, v1.source(), v2.manifest, v2.remote(), null);
            fail("a damaged file was accepted");
        } catch (IOException expected) {}
        assertEquals(0, bundles.newest());
        assertFalse(bundles.dir(200).exists());
        assertEquals(3, v2.fetched.stream().filter("big.bin"::equals).count());   // it was tried three times
    }

    @Test
    public void anInterruptedDownloadCarriesOn() throws Exception {
        Site v1 = new Site(100, 1, "index.html", "<v1>");
        Site v2 = new Site(200, 1, "index.html", "<v2>", "one.bin", "ONE", "two.bin", "TWO");
        byte[] two = v2.files.remove("two.bin");
        try {
            bundles.build(v1.manifest, v1.source(), v2.manifest, v2.remote(), null);
            fail();
        } catch (IOException expected) {}
        v2.files.put("two.bin", two);
        v2.fetched.clear();
        assertEquals(two.length, bundles.downloadSize(v1.manifest, v2.manifest));
        bundles.build(v1.manifest, v1.source(), v2.manifest, v2.remote(), null);
        assertEquals(List.of("two.bin"), v2.fetched);
        assertEquals("ONE", read(new File(bundles.dir(200), "one.bin")));
    }

    @Test
    public void aDamagedLocalCopyIsFetchedInstead() throws Exception {
        Site v1 = new Site(100, 1, "index.html", "<v1>", "keep.bin", "KEEP");
        Site v2 = new Site(200, 1, "index.html", "<v2>", "keep.bin", "KEEP");
        Site broken = new Site(100, 1, "index.html", "<v1>", "keep.bin", "K??P");
        bundles.build(v1.manifest, broken.source(), v2.manifest, v2.remote(), null);
        assertEquals("KEEP", read(new File(bundles.dir(200), "keep.bin")));
        assertTrue(v2.fetched.contains("keep.bin"));
    }

    @Test
    public void cleaningKeepsTheChosenBundleAndNewerHalfBuiltOnes() throws Exception {
        Site v1 = new Site(100, 1, "index.html", "<v1>");
        for (long b : new long[] { 200, 300 }) {
            Site s = new Site(b, 1, "index.html", "<v" + b + ">");
            bundles.build(v1.manifest, v1.source(), s.manifest, s.remote(), null);
        }
        new File(root, "tmp250/x").mkdirs();
        new File(root, "tmp400/x").mkdirs();
        bundles.clean(300, 300);
        assertFalse(bundles.dir(200).exists());
        assertTrue(bundles.dir(300).exists());
        assertFalse(new File(root, "tmp250").exists());
        assertTrue(new File(root, "tmp400").exists());
        bundles.clean(0, 500);
        assertEquals(0, root.listFiles().length);
    }

    @Test
    public void manifestsWithPathsThatLeaveTheFolderAreRejected() throws Exception {
        for (String path : new String[] { "../evil", "/abs", "a//b", "a/../../b", "a\\b", "c:x", "" }) {
            assertFalse(path, Manifest.safePath(path));
        }
        assertTrue(Manifest.safePath("assets/index-BX5hMvHX.js"));
        String h = sha(bytes("x"));
        try {
            Manifest.parse(bytes("{\"format\":1,\"build\":1,\"files\":{\"index.html\":[\"" + h + "\",1],\"../x\":[\"" + h + "\",1]}}"));
            fail();
        } catch (org.json.JSONException expected) {}
        try {
            Manifest.parse(bytes("{\"format\":1,\"build\":1,\"files\":{\"a.js\":[\"" + h + "\",1]}}"));
            fail("a build without index.html was accepted");
        } catch (org.json.JSONException expected) {}
        assertFalse(bundles.owns(new File(root, "../b5").getPath()));
        assertFalse(bundles.owns(""));
    }
}
