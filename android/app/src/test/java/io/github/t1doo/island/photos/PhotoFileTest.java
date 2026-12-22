package io.github.t1doo.island.photos;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class PhotoFileTest {

    @Rule
    public final TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void keepsAnOrdinaryName() {
        assertEquals("海岛-20261222-153012.jpg", PhotoFile.name("海岛-20261222-153012.jpg"));
        assertEquals("a.jpg", PhotoFile.name("a.JPEG"));
    }

    @Test
    public void aNameCannotLeaveTheAlbum() {
        assertEquals("-..-x.jpg", PhotoFile.name("../../x.jpg"));
        assertEquals("a-b-c.jpg", PhotoFile.name("a\\b:c"));
        assertTrue(PhotoFile.name(null).matches("海岛-\\d+\\.jpg"));
        assertTrue(PhotoFile.name("..").matches("海岛-\\d+\\.jpg"));
    }

    @Test
    public void onlyJpegsAreTaken() throws IOException {
        byte[] ok = { (byte) 0xff, (byte) 0xd8, (byte) 0xff, 0 };
        assertArrayEquals(ok, PhotoFile.jpeg(ok));
        assertThrows(IOException.class, () -> PhotoFile.jpeg(new byte[0]));
        assertThrows(IOException.class, () -> PhotoFile.jpeg("<html>".getBytes()));
    }

    @Test
    public void aTakenNameGetsANumber() throws IOException {
        File dir = folder.getRoot();
        assertEquals("a.jpg", PhotoFile.unused(dir, "a.jpg").getName());
        assertTrue(new File(dir, "a.jpg").createNewFile());
        assertTrue(new File(dir, "a (1).jpg").createNewFile());
        assertEquals("a (2).jpg", PhotoFile.unused(dir, "a.jpg").getName());
    }
}
