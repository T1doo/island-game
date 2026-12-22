package io.github.t1doo.island.photos;

import java.io.File;
import java.io.IOException;

/** Checks on what the page hands over. Plain Java, so it is covered by unit tests. */
final class PhotoFile {

    private PhotoFile() {}

    /** A safe file name: no folders, no characters a gallery or a memory card refuses, always ending in .jpg. */
    static String name(String wanted) {
        String s = wanted == null ? "" : wanted.replaceAll("(?i)\\.jpe?g$", "").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-").replaceAll("^[. ]+", "").trim();
        if (s.length() > 80) s = s.substring(0, 80);
        return (s.isEmpty() ? "海岛-" + System.currentTimeMillis() : s) + ".jpg";
    }

    /** Refuses anything that is not a JPEG. */
    static byte[] jpeg(byte[] data) throws IOException {
        if (data.length < 4 || (data[0] & 0xff) != 0xff || (data[1] & 0xff) != 0xd8) throw new IOException("照片数据不完整");
        return data;
    }

    /** The file itself, or the same name with a number when it is taken. */
    static File unused(File dir, String name) {
        File f = new File(dir, name);
        String base = name.substring(0, name.length() - 4);
        for (int i = 1; f.exists(); i++) f = new File(dir, base + " (" + i + ").jpg");
        return f;
    }
}
