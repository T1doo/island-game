package io.github.t1doo.island;

import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import io.github.t1doo.island.photos.PhotosPlugin;
import io.github.t1doo.island.update.LiveUpdate;
import io.github.t1doo.island.update.LiveUpdatePlugin;

/**
 * The whole app is one landscape, full-screen window that shows the game's web page from files stored on the
 * phone. This class only sets up the window; the game itself is the same code as the web version.
 */
public class MainActivity extends BridgeActivity {

    private long lastBack;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        LiveUpdate.prepareLaunch(this);          // pick the newest copy of the game before the page loads
        registerPlugin(LiveUpdatePlugin.class);
        registerPlugin(PhotosPlugin.class);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(window, false);
        hideSystemBars();

        if (bridge != null && bridge.getWebView() != null) {
            WebSettings settings = bridge.getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);   // sound may start without waiting for a tap
            settings.setTextZoom(100);                             // the phone's font-size setting must not stretch the HUD
            bridge.getWebView().setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        }

        // Back first goes to the game, which closes whatever panel is open (window.__appBack in src/app/AppShell.ts).
        // With nothing to close, pressing it twice in a row leaves for the home screen; the game stays loaded.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) {
                    leave();
                    return;
                }
                bridge.getWebView().evaluateJavascript("!!(window.__appBack && window.__appBack())", (handled) -> {
                    if (!"true".equals(handled)) leave();
                });
            }
        });
    }

    private void leave() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) {
            moveTaskToBack(true);
            return;
        }
        lastBack = now;
        Toast.makeText(this, "再按一次返回键回到桌面", Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** Hides the status and navigation bars; a swipe from the edge shows them for a moment. */
    private void hideSystemBars() {
        Window window = getWindow();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }
}
