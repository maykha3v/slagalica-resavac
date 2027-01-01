package app.slagalica.resavac;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.util.Arrays;
import java.util.Locale;

/** The bundled page inside a WebView, and the handful of phone functions the page may call. */
@SuppressLint({"SetJavaScriptEnabled", "ViewConstructor"})
class Web extends WebView {
    interface Host {
        void startBubble();
        void stopBubble();
    }

    private static final String ORIGIN = "https://appassets.androidplatform.net/";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Host host;
    private boolean loaded;
    private String waiting; // a picture that arrived before the page was ready

    Web(Context context, Host host, boolean panel) {
        super(context);
        this.host = host;
        setBackgroundColor(0xFF0E1322);
        getSettings().setJavaScriptEnabled(true);
        getSettings().setDomStorageEnabled(true);
        getSettings().setAllowFileAccess(false);
        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(context)).build();
        setWebViewClient(new WebViewClientCompat() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                WebResourceResponse own = assets.shouldInterceptRequest(r.getUrl()); // everything is in the app: nothing is ever fetched from the internet
                return own != null ? own : new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith(ORIGIN); // only the bundled page ever runs here
            }
            @Override public void onPageFinished(WebView v, String url) {
                loaded = true;
                if (waiting != null) { run(waiting); waiting = null; }
            }
        });
        addJavascriptInterface(new Bridge(), "Native");
        loadUrl(ORIGIN + "assets/web/index.html" + (panel ? "?panel" : ""));
    }

    void run(String js) { evaluateJavascript(js, null); }

    /** Reads the text in a picture on the phone and hands it to the page. The picture itself goes nowhere. */
    private static final TextRecognizer reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS); // one for the whole app

    void read(Bitmap picture) { read(picture, "onScreen"); }

    void read(Bitmap picture, String say) {
        reader.process(InputImage.fromBitmap(picture, 0)).addOnCompleteListener(t -> {
            JSONArray words = new JSONArray(), lines = new JSONArray();
            if (t.isSuccessful()) for (Text.TextBlock b : t.getResult().getTextBlocks()) for (Text.Line l : b.getLines()) {
                add(lines, l.getText(), l.getBoundingBox(), picture);
                for (Text.Element e : l.getElements()) add(words, e.getText(), e.getBoundingBox(), null);
            } else Log.w("Slagalica", "text reading failed", t.getException());
            String js = say + "(" + words + "," + lines + ")";
            if (loaded) run(js); else waiting = js;
        });
    }

    private static void add(JSONArray out, String text, Rect r, Bitmap picture) {
        if (r == null) return;
        try {
            JSONObject o = new JSONObject().put("t", text).put("x", r.left).put("y", r.top).put("w", r.width()).put("h", r.height());
            if (picture != null) o.put("c", behind(picture, r));
            out.put(o);
        } catch (JSONException ignored) { }
    }

    /** The colour around a line of text: a green or red button tells how the round ended. */
    private static String behind(Bitmap b, Rect r) {
        int gap = Math.max(2, r.height() / 5), n = 0;
        int[][] rgb = new int[3][16];
        for (int i = 0; i < 8; i++) for (int y : new int[]{r.top - gap, r.bottom + gap}) {
            int x = Math.min(b.getWidth() - 1, Math.max(0, r.left + r.width() * i / 7)), p = b.getPixel(x, Math.min(b.getHeight() - 1, Math.max(0, y)));
            rgb[0][n] = Color.red(p); rgb[1][n] = Color.green(p); rgb[2][n++] = Color.blue(p);
        }
        for (int[] c : rgb) Arrays.sort(c);
        return String.format(Locale.ROOT, "%02x%02x%02x", rgb[0][8], rgb[1][8], rgb[2][8]);
    }

    private class Bridge {
        @JavascriptInterface public void note(String text) { main.post(() -> Toast.makeText(getContext(), text, Toast.LENGTH_SHORT).show()); }
        @JavascriptInterface public boolean bubbleOn() { return BubbleService.running; }
        @JavascriptInterface public void startBubble() { main.post(host::startBubble); }
        @JavascriptInterface public void stopBubble() { main.post(host::stopBubble); }
        @JavascriptInterface public void readImage(String base64) {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Bitmap b = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (b != null) main.post(() -> read(b));
        }
        @JavascriptInterface public void openLink(String url) {
            if (!url.startsWith("https://") && !url.startsWith("http://")) return;
            getContext().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
    }
}
