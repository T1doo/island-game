package io.github.t1doo.island.photos;

import android.Manifest;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Puts a picture the page made into the phone's gallery (album 海岛), or hands it to another app through the system's
 * share sheet. Both take {name, data}: a file name ending in .jpg and the JPEG as base64 without a "data:" prefix.
 * The page side is src/game/photo/save.ts. Messages of rejected calls are shown to the player, so they are in Chinese.
 */
@CapacitorPlugin(name = "Photos", permissions = @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "gallery"))
public class PhotosPlugin extends Plugin {

    private static final String TAG = "Photos", ALBUM = "海岛", TYPE = "image/jpeg";

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    /** Resolves with {saved: true} once the picture is in the gallery. */
    @PluginMethod
    public void save(PluginCall call) {
        // From Android 10 on an app may add its own pictures without asking; 8 and 9 need the storage permission.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("gallery") != PermissionState.GRANTED) {
            requestPermissionForAlias("gallery", call, "saveAfterAsking");
            return;
        }
        run(call, () -> {
            store(PhotoFile.name(call.getString("name")), PhotoFile.jpeg(decode(call)));
            JSObject out = new JSObject();
            out.put("saved", true);
            return out;
        });
    }

    @PermissionCallback
    private void saveAfterAsking(PluginCall call) {
        if (getPermissionState("gallery") == PermissionState.GRANTED) save(call);
        else call.reject("没有存储权限，照片没有存进相册");
    }

    /** Resolves with {opened: true} when the share sheet has been asked for; what the player picks there is not reported. */
    @PluginMethod
    public void share(PluginCall call) {
        run(call, () -> {
            // Only the picture being shared is kept: the app it was sent to may still be reading it after this returns.
            File dir = new File(getContext().getCacheDir(), "shared");
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("无法准备要分享的照片");
            File file = new File(dir, PhotoFile.name(call.getString("name")));
            try (OutputStream to = new FileOutputStream(file)) {
                to.write(PhotoFile.jpeg(decode(call)));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND).setType(TYPE).putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(ClipData.newRawUri(null, uri));        // lets the share sheet show a preview
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, null));
            JSObject out = new JSObject();
            out.put("opened", true);
            return out;
        });
    }

    private interface Job {
        JSObject run() throws Exception;
    }

    private void run(PluginCall call, Job job) {
        worker.execute(() -> {
            try {
                call.resolve(job.run());
            } catch (Throwable t) {
                Log.w(TAG, "photo not handed over", t);
                call.reject(t instanceof IOException && t.getMessage() != null ? t.getMessage() : "照片没有保存成功");
            }
        });
    }

    private static byte[] decode(PluginCall call) throws IOException {
        try {
            return Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            throw new IOException("照片数据不完整");
        }
    }

    private void store(String name, byte[] jpeg) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues about = new ContentValues();
        about.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        about.put(MediaStore.Images.Media.MIME_TYPE, TYPE);
        about.put(MediaStore.Images.Media.DATE_TAKEN, System.currentTimeMillis());
        Uri uri;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            about.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + ALBUM);
            about.put(MediaStore.Images.Media.IS_PENDING, 1);       // hidden from the gallery until it is written
            uri = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), about);
        } else {
            File album = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM);
            if (!album.isDirectory() && !album.mkdirs()) throw new IOException("无法建立相册");
            about.put(MediaStore.Images.Media.DATA, PhotoFile.unused(album, name).getAbsolutePath());
            uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, about);
        }
        if (uri == null) throw new IOException("手机没有接受这张照片");
        try {
            try (OutputStream to = resolver.openOutputStream(uri)) {
                if (to == null) throw new IOException("手机没有接受这张照片");
                to.write(jpeg);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues done = new ContentValues();
                done.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(uri, done, null, null);
            }
        } catch (IOException | RuntimeException e) {
            resolver.delete(uri, null, null);                       // no empty picture left behind
            throw e;
        }
    }
}
