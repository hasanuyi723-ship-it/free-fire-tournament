package com.tatour.esports;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.os.Vibrator;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;

public class MainActivity extends Activity {

    private static final String DEFAULT_URL = "https://ais-pre-igxlubtsvngbyyvzkch5ox-900891006562.asia-northeast1.run.app";
    private static final String DEFAULT_FALLBACK_URL = "https://ais-dev-igxlubtsvngbyyvzkch5ox-900891006562.asia-northeast1.run.app";
    private static final String CHANNEL_ID = "tatour_match_alerts";
    private static final int FILE_CHOOSER_REQ = 2001;
    private static final int NOTIF_PERM_REQ = 1001;

    private FrameLayout rootLayout;
    private WebView webView;
    private WebView popupWebView;
    private ValueCallback<Uri[]> filePathCallback;
    private String primaryUrl = DEFAULT_URL;
    private String fallbackUrl = DEFAULT_FALLBACK_URL;
    private long lastBackPressMs = 0L;
    private boolean triedFallback = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        loadAppConfig();
        applyDarkSystemBars();
        requestNotificationPermissionIfNeeded();
        ensureNotificationChannel();

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#030304"));
        rootLayout.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        webView = createConfiguredWebView(false);
        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(rootLayout);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(primaryUrl);
        }
    }

    private void loadAppConfig() {
        try {
            InputStream is = getAssets().open("app_config.json");
            BufferedReader reader = new BufferedReader(new InputStreamReader(is, "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();
            JSONObject obj = new JSONObject(sb.toString());
            String u = obj.optString("url", "").trim();
            String fb = obj.optString("fallbackUrl", "").trim();
            if (u.startsWith("http://") || u.startsWith("https://")) {
                primaryUrl = u;
            }
            if (fb.startsWith("http://") || fb.startsWith("https://")) {
                fallbackUrl = fb;
            }
        } catch (Exception ignored) {
            primaryUrl = DEFAULT_URL;
            fallbackUrl = DEFAULT_FALLBACK_URL;
        }
    }

    private void applyDarkSystemBars() {
        Window window = getWindow();
        if (window != null && Build.VERSION.SDK_INT >= 21) {
            int darkBg = Color.parseColor("#030304");
            window.setStatusBarColor(darkBg);
            window.setNavigationBarColor(darkBg);
        }
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, NOTIF_PERM_REQ);
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                Class<?> channelCls = Class.forName("android.app.NotificationChannel");
                Constructor<?> ctor = channelCls.getConstructor(String.class, CharSequence.class, int.class);
                Object channel = ctor.newInstance(CHANNEL_ID, "Match Alerts", 4);
                Method setDesc = channelCls.getMethod("setDescription", String.class);
                setDesc.invoke(channel, "T A TOUR 10-minute pre-match alerts and wallet updates");
                Method createCh = NotificationManager.class.getMethod("createNotificationChannel", channelCls);
                createCh.invoke(nm, channel);
            } catch (Exception ignored) {
            }
        }
    }

    private WebView createConfiguredWebView(final boolean isPopup) {
        WebView wv = new WebView(this);
        wv.setBackgroundColor(Color.parseColor("#030304"));
        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setJavaScriptCanOpenWindowsAutomatically(true);
        ws.setSupportMultipleWindows(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        if (Build.VERSION.SDK_INT >= 21) {
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        String ua = ws.getUserAgentString();
        if (ua != null) {
            ws.setUserAgentString(ua.replace("; wv)", ")").replace("Version/4.0 ", ""));
        }

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) {
            cm.setAcceptThirdPartyCookies(wv, true);
        }

        if (!isPopup) {
            wv.addJavascriptInterface(new NativeBridge(), "TATourAndroid");
        }

        wv.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                openExternalUrl(url);
            }
        });

        wv.setWebViewClient(new WebViewClient() {
            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrlOverride(view, url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (!isPopup && Build.VERSION.SDK_INT >= 23 && request != null && request.isForMainFrame()) {
                    handleMainFrameError(view);
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (!isPopup && failingUrl != null && failingUrl.equals(view.getUrl())) {
                    handleMainFrameError(view);
                }
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                if (popupWebView != null) {
                    rootLayout.removeView(popupWebView);
                    popupWebView.destroy();
                    popupWebView = null;
                }
                popupWebView = createConfiguredWebView(true);
                rootLayout.addView(popupWebView, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popupWebView);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public void onCloseWindow(WebView window) {
                if (popupWebView != null) {
                    rootLayout.removeView(popupWebView);
                    popupWebView.destroy();
                    popupWebView = null;
                }
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams fileChooserParams) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    startActivityForResult(Intent.createChooser(intent, "Select File"), FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                if (Build.VERSION.SDK_INT >= 21 && request != null) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                request.grant(request.getResources());
                            } catch (Exception ignored) {
                            }
                        }
                    });
                }
            }
        });

        return wv;
    }

    private boolean handleUrlOverride(WebView view, String url) {
        if (url == null) return false;
        String lower = url.toLowerCase();
        if (lower.startsWith("whatsapp:") || lower.startsWith("tg:") || lower.startsWith("tel:")
                || lower.startsWith("mailto:") || lower.startsWith("intent:")
                || lower.contains("wa.me/") || lower.contains("api.whatsapp.com/")
                || lower.contains("t.me/") || lower.contains("youtube.com/")
                || lower.contains("youtu.be/")) {
            openExternalUrl(url);
            return true;
        }
        return false;
    }

    private void openExternalUrl(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "No app found to open link", Toast.LENGTH_SHORT).show();
        }
    }

    private void handleMainFrameError(final WebView view) {
        if (!triedFallback && fallbackUrl != null && !fallbackUrl.equals(primaryUrl)) {
            triedFallback = true;
            view.loadUrl(fallbackUrl);
            return;
        }
        String html = "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>body{background:#030304;color:#fff;font-family:sans-serif;display:flex;flex-direction:column;"
                + "align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}"
                + ".card{background:#09090b;border:1px solid rgba(245,158,11,0.45);border-radius:20px;padding:28px;max-width:340px}"
                + "h2{color:#fbbf24;margin:0 0 10px}p{color:#a1a1aa;font-size:14px;line-height:1.5;margin:0 0 20px}"
                + "button{width:100%;padding:14px;border:none;border-radius:12px;background:#ef0000;color:#fff;font-weight:700;font-size:15px}"
                + "</style></head><body><div class='card'><h2>T A TOUR</h2>"
                + "<p>Internet connection unavailable or server unreachable. Please check your connection and try again.</p>"
                + "<button onclick=\"location.href='" + primaryUrl + "'\">Retry Connection</button></div></body></html>";
        view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    public void onBackPressed() {
        if (popupWebView != null) {
            rootLayout.removeView(popupWebView);
            popupWebView.destroy();
            popupWebView = null;
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000L) {
            super.onBackPressed();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "Press back again to exit T A TOUR", Toast.LENGTH_SHORT).show();
        }
    }

    private class NativeBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public void vibrate(long ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null && v.hasVibrator()) {
                    v.vibrate(Math.min(ms, 1000L));
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void showNotification(String title, String body) {
            try {
                Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getActivity(MainActivity.this, 0, openIntent, flags);

                Notification.Builder builder = new Notification.Builder(MainActivity.this)
                        .setContentTitle(title != null ? title : "T A TOUR")
                        .setContentText(body != null ? body : "Your match starts soon!")
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setAutoCancel(true)
                        .setContentIntent(pi);

                if (Build.VERSION.SDK_INT >= 26) {
                    try {
                        Method setCh = Notification.Builder.class.getMethod("setChannelId", String.class);
                        setCh.invoke(builder, CHANNEL_ID);
                    } catch (Exception ignored) {
                    }
                }

                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify((int) (System.currentTimeMillis() % 100000L), builder.build());
                }
            } catch (Exception ignored) {
            }
        }
    }
}
