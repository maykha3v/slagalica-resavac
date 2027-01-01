package app.slagalica.resavac;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.nio.ByteBuffer;

/** The floating button. Tap: take one picture of the screen, read it, show the answer in a panel over the game. */
public class BubbleService extends Service implements Web.Host {
    static volatile boolean running;
    private static final String CHANNEL = "bubble", STOP = "stop";

    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private Image latest; // newest frame; a still screen sends no new ones, so it has to be kept
    private View bubble;
    private LinearLayout panel;
    private Web web;
    private WindowManager.LayoutParams bubbleAt;
    private boolean busy;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent == null || STOP.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        if (running) return START_NOT_STICKY;
        foreground();
        windows = getSystemService(WindowManager.class);
        projection = getSystemService(MediaProjectionManager.class).getMediaProjection(intent.getIntExtra("result", 0), intent.getParcelableExtra("data"));
        if (projection == null) { stopSelf(); return START_NOT_STICKY; }
        projection.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { stopSelf(); } // stopped from the system's status bar
        }, main);
        startCapture();
        addPanel();
        addBubble();
        running = true;
        Toast.makeText(this, "Otvori igru i dodirni plavo dugme", Toast.LENGTH_LONG).show();
        return START_NOT_STICKY;
    }

    private void foreground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Plutajuće dugme", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 0, new Intent(this, BubbleService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_fg)
                .setContentTitle("Dugme za čitanje igre je uključeno").setContentText("Ekran se čita kad dodirneš dugme i minut posle toga")
                .setContentIntent(open).addAction(new Notification.Action.Builder(null, "Isključi", stop).build()).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(1, n);
    }

    // ---------- Screen pictures ----------
    private DisplayMetrics screen() {
        DisplayMetrics m = new DisplayMetrics();
        windows.getDefaultDisplay().getRealMetrics(m);
        return m;
    }

    private void startCapture() {
        DisplayMetrics m = screen();
        if (latest != null) { latest.close(); latest = null; }
        ImageReader old = reader;
        reader = ImageReader.newInstance(m.widthPixels, m.heightPixels, PixelFormat.RGBA_8888, 3);
        reader.setOnImageAvailableListener(r -> {
            Image i = r.acquireLatestImage();
            if (i == null) return;
            if (latest != null) latest.close();
            latest = i;
        }, main);
        if (display == null) {
            display = projection.createVirtualDisplay("slagalica", m.widthPixels, m.heightPixels, m.densityDpi,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, null);
        } else { // the same display is resized: a second one would need the person's consent again
            display.resize(m.widthPixels, m.heightPixels, m.densityDpi);
            display.setSurface(reader.getSurface());
        }
        if (old != null) old.close();
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (!running) return;
        startCapture();
        windows.updateViewLayout(panel, panelLayout());
    }

    private void readScreen() {
        if (busy) return;
        busy = true;
        main.removeCallbacks(watch);
        bubble.setVisibility(View.INVISIBLE); // keep the button and the old answer out of the picture
        panel.setVisibility(View.GONE);
        main.postDelayed(() -> {
            Bitmap b = frame();
            busy = false;
            bubble.setVisibility(View.VISIBLE);
            if (b == null) { Toast.makeText(this, "Ekran još nije spreman, probaj ponovo", Toast.LENGTH_SHORT).show(); return; }
            panel.setVisibility(View.VISIBLE);
            web.read(b);
        }, 350);
    }

    // After the answer is closed, the next minute is watched for the round's result, so it can be remembered
    private long watchUntil, watched;
    private final Runnable watch = new Runnable() {
        @Override public void run() {
            if (busy || panel.getVisibility() == View.VISIBLE || SystemClock.uptimeMillis() > watchUntil) return;
            if (latest != null && latest.getTimestamp() != watched) { watched = latest.getTimestamp(); again = 2; }
            if (latest != null && again-- > 0) web.read(frame(), "onWatch");
            main.postDelayed(this, 1200);
        }
    };
    private int again;
    private void closePanel() {
        panel.setVisibility(View.GONE);
        watchUntil = SystemClock.uptimeMillis() + 60_000;
        again = 2;
        main.removeCallbacks(watch);
        main.postDelayed(watch, 600);
    }

    private Bitmap frame() {
        if (latest == null) return null;
        Image.Plane p = latest.getPlanes()[0];
        ByteBuffer buf = p.getBuffer();
        buf.rewind();
        int w = latest.getWidth(), h = latest.getHeight(), padded = p.getRowStride() / p.getPixelStride();
        Bitmap full = Bitmap.createBitmap(padded, h, Bitmap.Config.ARGB_8888);
        full.copyPixelsFromBuffer(buf);
        return padded == w ? full : Bitmap.createBitmap(full, 0, 0, w, h);
    }

    // ---------- Windows over the game ----------
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private static GradientDrawable shape(int color, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radius);
        return g;
    }

    @SuppressLint("ClickableViewAccessibility")
    private void addBubble() {
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.ic_fg);
        icon.setBackground(shape(0xFFFFFFFF, dp(30)));
        icon.setContentDescription("Pročitaj igru");
        FrameLayout box = new FrameLayout(this);
        box.setBackground(shape(0xFF1D4ED8, dp(33)));
        box.setPadding(dp(3), dp(3), dp(3), dp(3));
        box.addView(icon);
        bubble = box;
        bubbleAt = new WindowManager.LayoutParams(dp(62), dp(62), WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
        bubbleAt.gravity = Gravity.TOP | Gravity.START;
        bubbleAt.x = screen().widthPixels - dp(70);
        bubbleAt.y = dp(120);
        int slop = ViewConfiguration.get(this).getScaledTouchSlop();
        float[] from = new float[4];
        bubble.setOnTouchListener((v, e) -> {
            switch (e.getAction()) {
                case MotionEvent.ACTION_DOWN -> { from[0] = e.getRawX(); from[1] = e.getRawY(); from[2] = bubbleAt.x; from[3] = bubbleAt.y; }
                case MotionEvent.ACTION_MOVE -> {
                    bubbleAt.x = (int) (from[2] + e.getRawX() - from[0]);
                    bubbleAt.y = (int) (from[3] + e.getRawY() - from[1]);
                    windows.updateViewLayout(bubble, bubbleAt);
                }
                case MotionEvent.ACTION_UP -> { if (Math.hypot(e.getRawX() - from[0], e.getRawY() - from[1]) < slop) readScreen(); }
                default -> { }
            }
            return true;
        });
        windows.addView(bubble, bubbleAt);
    }

    private WindowManager.LayoutParams panelLayout() {
        DisplayMetrics m = screen();
        boolean wide = m.widthPixels > m.heightPixels;
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(wide ? m.widthPixels / 2 : m.widthPixels, (int) (m.heightPixels * (wide ? .9 : .6)),
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.BOTTOM | Gravity.START;
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
        return p;
    }

    private void addPanel() {
        panel = new LinearLayout(this) {
            @Override public boolean dispatchKeyEvent(android.view.KeyEvent e) {
                if (e.getKeyCode() == android.view.KeyEvent.KEYCODE_BACK) {
                    if (e.getAction() == android.view.KeyEvent.ACTION_UP) closePanel();
                    return true;
                }
                return super.dispatchKeyEvent(e);
            }
        };
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(shape(0xFF1D4ED8, dp(18)));
        panel.setPadding(dp(3), 0, dp(3), 0);
        TextView close = new TextView(this);
        close.setText("Zatvori  ✕");
        close.setTextColor(0xFFFFFFFF);
        close.setTextSize(16);
        close.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        close.setGravity(Gravity.CENTER);
        close.setOnClickListener(v -> closePanel());
        panel.addView(close, new LinearLayout.LayoutParams(-1, dp(46)));
        web = new Web(this, this, true);
        panel.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        panel.setVisibility(View.GONE);
        windows.addView(panel, panelLayout());
    }

    @Override public void startBubble() { }
    @Override public void stopBubble() { stopSelf(); }

    @Override public void onDestroy() {
        running = false;
        main.removeCallbacksAndMessages(null);
        if (bubble != null) windows.removeView(bubble);
        if (panel != null) { windows.removeView(panel); web.destroy(); }
        if (latest != null) latest.close();
        if (display != null) display.release();
        if (reader != null) reader.close();
        if (projection != null) projection.stop();
        super.onDestroy();
    }
}
