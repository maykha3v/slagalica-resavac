package app.slagalica.resavac;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.graphics.BitmapFactory;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.InputStream;

public class MainActivity extends Activity implements Web.Host {
    private static final int OVERLAY = 1, CAPTURE = 2, FILE = 3, NOTIFY = 4;
    private Web web;
    private ValueCallback<Uri[]> chosen;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new Web(this, this, false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> result, FileChooserParams p) {
                if (chosen != null) chosen.onReceiveValue(null);
                chosen = result;
                startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE), FILE);
                return true;
            }
        });
        setContentView(web);
        if (state == null) shared(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); shared(intent); }
    @Override protected void onResume() { super.onResume(); web.run("window.refresh&&refresh()"); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    /** A screenshot shared from the gallery or the screenshot menu. */
    private void shared(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return;
        Uri uri = i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return;
        try {
            Bitmap b;
            if (Build.VERSION.SDK_INT >= 28) {
                b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(), uri), (d, info, s) -> {
                    d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    int big = Math.max(info.getSize().getWidth(), info.getSize().getHeight());
                    if (big > 3200) d.setTargetSampleSize(big / 1600);
                });
            } else try (InputStream in = getContentResolver().openInputStream(uri)) { b = BitmapFactory.decodeStream(in); }
            if (b == null) throw new java.io.IOException("not a picture");
            web.read(b);
        } catch (Exception e) {
            Toast.makeText(this, "Slika ne može da se otvori", Toast.LENGTH_LONG).show();
        }
    }

    // Floating button: overlay permission, then the system's own screen-capture question, then the service
    @Override public void startBubble() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Dozvoli prikaz preko drugih aplikacija, pa se vrati nazad", Toast.LENGTH_LONG).show();
            startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())), OVERLAY);
        } else if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != 0 && !asked) {
            asked = true;
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
        } else {
            MediaProjectionManager m = getSystemService(MediaProjectionManager.class);
            startActivityForResult(Build.VERSION.SDK_INT >= 34
                    ? m.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay()) : m.createScreenCaptureIntent(), CAPTURE);
        }
    }
    private boolean asked;

    @Override public void stopBubble() {
        stopService(new Intent(this, BubbleService.class));
        web.postDelayed(() -> web.run("refresh()"), 300);
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { if (code == NOTIFY) startBubble(); }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == OVERLAY && Settings.canDrawOverlays(this)) startBubble();
        if (code == CAPTURE && result == RESULT_OK && data != null) {
            startForegroundService(new Intent(this, BubbleService.class).putExtra("result", result).putExtra("data", data));
            web.postDelayed(() -> web.run("refresh()"), 600);
        }
        if (code == FILE && chosen != null) {
            chosen.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
            chosen = null;
        }
    }
}
