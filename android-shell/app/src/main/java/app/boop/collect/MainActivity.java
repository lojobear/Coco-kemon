package app.boop.collect;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceResponse;
import android.webkit.MimeTypeMap;
import androidx.webkit.WebViewAssetLoader;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.io.IOException;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsIntent;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.WebViewCompat.WebMessageListener;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.JavaScriptReplyProxy;

import org.json.JSONObject;
import java.util.Collections;

/**
 * A real native Android toolbar and five-tab navigation surrounding Boop's
 * online game view. AI combining, cloud profiles and image generation are
 * served live from the HTTPS Worker. No game logic or image API keys in APK.
 */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://coco-kemon.logaandavid.workers.dev";
    private static final String START_URL = ORIGIN + "/?boop_android=1" + ((BuildConfig.BUNDLED_WEB || BuildConfig.LIVE_WEB_CHROME) ? "&boop_web_chrome=1" : "");
    private static final String AUTH_SCHEME = "boop";
    private static final String AUTH_HOST = "oauth-callback";
    private static final int FOREST = Color.rgb(165, 186, 255);
    private static final int INK = Color.rgb(240, 241, 245);
    private static final int MUTED = Color.rgb(176, 183, 197);
    private static final int PALE = Color.rgb(41, 46, 55);
    private static final String[][] TABS = {
        {"rooms", "Rooms", "⌂"},
        {"infinite-craft", "Craft", "⚗"},
        {"archive", "Collection", "▦"},
        {"sprite-lab", "Sprites", "✦"},
        {"profile", "Profile", "☻"}
    };

    private WebView webView;
    private FrameLayout webFrame;
    private ProgressBar progressBar;
    private TextView[] tabViews;
    // The same bundled SIL OFL Reddit Sans font powers all native Android chrome.
    private Typeface redditSansTypeface = Typeface.DEFAULT;
    private String selectedTab = "rooms";
    private ValueCallback<Uri[]> fileUploadCallback;
    private static final int FILE_CHOOSE_CODE = 4312;
    private static final int PROFILE_EXPORT_CODE = 4313;
    private String pendingProfileReport;
    private static final int ROOM_EXPORT_CODE = 4314;
    private byte[] pendingRoomImage;
    private String pendingOAuthCode;
    private long lastBackMillis = 0L;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) pendingProfileReport = state.getString("pendingProfileReport");
        loadBrandTypefaces();
        getWindow().setStatusBarColor(Color.rgb(21, 23, 27));
        getWindow().setNavigationBarColor(Color.rgb(21, 23, 27));
        getWindow().getDecorView().setSystemUiVisibility(0);
        Uri incoming = getIntent() == null ? null : getIntent().getData();
        if (isOAuthCallback(incoming)) pendingOAuthCode = incoming.getQueryParameter("code");

        LinearLayout screen = new LinearLayout(this);
        screen.setOrientation(LinearLayout.VERTICAL);
        screen.setBackgroundColor(Color.rgb(21, 23, 27));
        setContentView(screen);

        // Android 15 enforces edge-to-edge for target SDK 35: native controls
        // must stay out of the status and gesture-navigation system bars.
        if (Build.VERSION.SDK_INT >= 35) {
            screen.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
            screen.requestApplyInsets();
        }

        if (!BuildConfig.BUNDLED_WEB && !BuildConfig.LIVE_WEB_CHROME) screen.addView(buildToolbar(), new LinearLayout.LayoutParams(-1, dp(57)));
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setIndeterminate(true);
        progressBar.setVisibility(View.GONE);
        screen.addView(progressBar, new LinearLayout.LayoutParams(-1, dp(3)));

        webFrame = new FrameLayout(this);
        screen.addView(webFrame, new LinearLayout.LayoutParams(-1, 0, 1));
        createWebView();

        if (!BuildConfig.BUNDLED_WEB && !BuildConfig.LIVE_WEB_CHROME) screen.addView(buildBottomNav(), new LinearLayout.LayoutParams(-1, dp(73)));
        selectTabVisual(selectedTab);
        webView.loadUrl(urlForOAuthCode(pendingOAuthCode));
    }

    private void loadBrandTypefaces() {
        try {
            redditSansTypeface = Typeface.createFromAsset(getAssets(), "fonts/RedditSans.ttf");
        } catch (RuntimeException unavailable) {
            // Missing/unsupported font assets must never stop the game opening.
            redditSansTypeface = Typeface.DEFAULT;
        }
    }

    private LinearLayout buildToolbar() {
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(16), 0, dp(12), 0);
        toolbar.setBackgroundColor(Color.rgb(21, 23, 27));

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.ic_boop_planet);
        icon.setContentDescription("Boop fusion symbol");
        icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        toolbar.addView(icon, new LinearLayout.LayoutParams(dp(39), dp(39)));

        ImageView title = new ImageView(this);
        title.setImageResource(R.drawable.ic_boop_wordmark);
        title.setContentDescription("Boop");
        title.setScaleType(ImageView.ScaleType.FIT_START);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(dp(78), dp(36));
        titleParams.gravity = Gravity.CENTER_VERTICAL;
        View toolbarSpacer = new View(this);
        titleParams.leftMargin = dp(10);
        toolbar.addView(title, titleParams);
        toolbar.addView(toolbarSpacer, new LinearLayout.LayoutParams(0, 1, 1));

        TextView refresh = toolbarButton("↻", "Refresh Boop");
        refresh.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            webView.reload();
        });
        toolbar.addView(refresh, new LinearLayout.LayoutParams(dp(42), dp(42)));

        TextView profile = toolbarButton("☻", "Cloud saves and profile");
        profile.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            sendWebEvent("boop-native-profile", "");
        });
        LinearLayout.LayoutParams profileParams = new LinearLayout.LayoutParams(dp(42), dp(42));
        profileParams.leftMargin = dp(3);
        toolbar.addView(profile, profileParams);
        return toolbar;
    }

    private TextView toolbarButton(String label, String contentDescription) {
        TextView button = new TextView(this);
        button.setText(label);
        button.setTextSize(26);
        button.setTypeface(redditSansTypeface, Typeface.NORMAL);
        button.setGravity(Gravity.CENTER);
        button.setTextColor(FOREST);
        button.setContentDescription(contentDescription);
        button.setClickable(true);
        button.setFocusable(true);
        button.setBackground(roundRect(Color.rgb(41, 46, 55), 13, 0));
        return button;
    }

    private LinearLayout buildBottomNav() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER);
        bar.setPadding(dp(5), dp(7), dp(5), dp(6));
        bar.setBackgroundColor(Color.rgb(21, 23, 27));
        bar.setElevation(dp(9));
        tabViews = new TextView[TABS.length];
        for (int i = 0; i < TABS.length; i++) {
            final int index = i;
            TextView item = new TextView(this);
            item.setGravity(Gravity.CENTER);
            item.setTextSize(12);
            item.setTypeface(redditSansTypeface, Typeface.NORMAL);
            item.setIncludeFontPadding(false);
            item.setText(TABS[i][2] + "\n" + TABS[i][1]);
            item.setContentDescription(TABS[i][1]);
            item.setClickable(true);
            item.setFocusable(true);
            item.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                final String chosen = TABS[index][0];
                selectTabVisual(chosen);
                sendWebEvent("boop-native-tab", chosen);
            });
            bar.addView(item, new LinearLayout.LayoutParams(0, -1, 1));
            tabViews[i] = item;
        }
        return bar;
    }

    private void selectTabVisual(String tab) {
        selectedTab = tab;
        if (tabViews == null) return;
        for (int i = 0; i < TABS.length; i++) {
            boolean active = TABS[i][0].equals(tab) || ("notebook".equals(tab) && "archive".equals(TABS[i][0]));
            TextView item = tabViews[i];
            item.setTypeface(redditSansTypeface, active ? Typeface.BOLD : Typeface.NORMAL);
            item.setTextColor(active ? FOREST : MUTED);
            item.setBackground(roundRect(active ? PALE : Color.TRANSPARENT, 13, 0));
            item.setSelected(active);
        }
    }

    private void createWebView() {
        webView = new WebView(this);
        // Prevent Android's system Force Dark from recoloring transparent
        // pixel-art sprites rendered inside the WebView.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            webView.setForceDarkAllowed(false);
        }
        webView.setBackgroundColor(Color.rgb(21, 23, 27));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        WebSettings settings = webView.getSettings();
        // Supported on recent Android WebView implementations. This controls
        // algorithmic page darkening, not the player's system preference.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            androidx.webkit.WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false);
        }
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString() + " BoopAndroid/4");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        // Only the trusted game origin can send commands to the native shell.
        // Using origin-scoped WebMessage avoids an unrestricted JS interface.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "BoopNative",
                Collections.singleton(ORIGIN), (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                    if (!isMainFrame || !ORIGIN.equals(sourceOrigin.toString())) return;
                    String raw = message.getData();
                    if (raw == null || raw.length() > 32768) return;
                    runOnUiThread(() -> handleWebMessage(raw));
                });
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int progress) {
                if (progressBar == null) return;
                progressBar.setProgress(progress);
                progressBar.setVisibility(progress < 100 ? View.VISIBLE : View.GONE);
            }
            @Override public boolean onShowFileChooser(WebView view,
                ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileUploadCallback != null) fileUploadCallback.onReceiveValue(null);
                fileUploadCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSE_CODE);
                    return true;
                } catch (Exception error) {
                    fileUploadCallback = null;
                    return false;
                }
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("Confirm", (dialog, which) -> result.confirm())
                    .setNegativeButton("Cancel", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("OK", (dialog, which) -> result.confirm())
                    .setOnCancelListener(dialog -> result.confirm()).show();
                return true;
            }
        });
        // Serve this APK's exact frontend build under the trusted HTTPS game origin.
        // API requests still reach the existing backend, with no CORS workaround or embedded secrets.
        final WebViewAssetLoader bundledAssets = new WebViewAssetLoader.Builder()
            .setDomain(Uri.parse(ORIGIN).getHost())
            .addPathHandler("/", assetPath -> {
                String path = assetPath.isEmpty() ? "index.html" : assetPath;
                if (path.contains("..")) return null;
                try {
                    InputStream stream = getAssets().open("web/" + path);
                    String extension = MimeTypeMap.getFileExtensionFromUrl(path);
                    String mime = "js".equals(extension) ? "application/javascript" : MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
                    if (mime == null) mime = "application/octet-stream";
                    WebResourceResponse response = new WebResourceResponse(mime, mime.startsWith("text/") || "application/javascript".equals(mime) || "application/json".equals(mime) ? "UTF-8" : null, stream);
                    response.setResponseHeaders(Collections.singletonMap("Cache-Control", "no-store"));
                    return response;
                } catch (IOException missing) { return null; }
            }).build();
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String path = request.getUrl().getPath();
                if (!BuildConfig.BUNDLED_WEB || !"GET".equals(request.getMethod()) ||
                    path == null || path.equals("/api") || path.startsWith("/api/")) return null;
                return bundledAssets.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if (isGameUrl(url) && !"/privacy".equals(url.getPath()) && !"/account-deletion".equals(url.getPath())) return false;
                // Never embed Google OAuth or arbitrary third-party sites in
                // WebView. External links open with the real browser.
                if ("https".equals(url.getScheme())) {
                    openBrowser(url);
                    return true;
                }
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!BuildConfig.BUNDLED_WEB && !BuildConfig.LIVE_WEB_CHROME && isGameUrl(Uri.parse(url))) {
                    // Web renderer is online; native controls do not depend on
                    // the web site's original header or bottom navigation.
                    view.evaluateJavascript("document.documentElement.classList.add('boop-native-shell')", null);
                }
            }
        });
        webFrame.addView(webView, new FrameLayout.LayoutParams(-1, -1));
    }

    private void handleWebMessage(String raw) {
        try {
            JSONObject data = new JSONObject(raw);
            String type = data.optString("type", "");
            if ("tab".equals(type)) {
                String tab = data.optString("tab");
                if (isAllowedTab(tab)) selectTabVisual(tab);
            } else if ("exportProfileStats".equals(type)) {
                String text = data.optString("text", "");
                if (pendingProfileReport != null || text.isEmpty() || text.length() > 30000) return;
                new JSONObject(text); // Accept a bounded JSON report, never a URL or arbitrary filename.
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                save.addCategory(Intent.CATEGORY_OPENABLE);
                save.setType("application/json");
                save.putExtra(Intent.EXTRA_TITLE, "boop-profile-stats.json");
                pendingProfileReport = text;
                try { startActivityForResult(save, PROFILE_EXPORT_CODE); }
                catch (Exception error) {
                    pendingProfileReport = null;
                    Toast.makeText(this, "Could not open the save-file picker", Toast.LENGTH_LONG).show();
                }
            } else if ("exportRoomImage".equals(type)) {
                String url = data.optString("url", "");
                String prefix = "data:image/png;base64,";
                if (pendingRoomImage != null || !url.startsWith(prefix) || url.length() > 12000000) return;
                byte[] png = android.util.Base64.decode(url.substring(prefix.length()), android.util.Base64.DEFAULT);
                if (png.length < 8 || png[0] != (byte)137 || png[1] != 80 || png[2] != 78 || png[3] != 71) return;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                save.addCategory(Intent.CATEGORY_OPENABLE);
                save.setType("image/png");
                save.putExtra(Intent.EXTRA_TITLE, "boop-room.png");
                pendingRoomImage = png;
                try { startActivityForResult(save, ROOM_EXPORT_CODE); }
                catch (Exception error) {
                    pendingRoomImage = null;
                    Toast.makeText(this, "Could not open the image save picker", Toast.LENGTH_LONG).show();
                }
            } else if ("oauth".equals(type)) {
                Uri url = Uri.parse(data.optString("url", ""));
                // Supabase project's own OAuth initiation endpoint only.
                if ("https".equals(url.getScheme()) &&
                    "lrjszbguvqgdsqvvcoqe.supabase.co".equals(url.getHost()) &&
                    url.getPath() != null && url.getPath().startsWith("/auth/v1/authorize")) {
                    openBrowser(url);
                } else {
                    Toast.makeText(this, "Google sign-in URL was not trusted", Toast.LENGTH_LONG).show();
                }
            }
        } catch (Exception ignored) { /* Ignore malformed/untrusted UI events. */ }
    }

    private boolean isAllowedTab(String tab) {
        for (String[] t : TABS) if (t[0].equals(tab)) return true;
        return "notebook".equals(tab) || "foundry".equals(tab) || "kitchen".equals(tab);
    }

    private void sendWebEvent(String type, String detail) {
        if (webView == null) return;
        String argument = JSONObject.quote(detail);
        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent(" +
            JSONObject.quote(type) + ",{detail:" + argument + "}));", null);
    }

    private void openBrowser(Uri url) {
        try {
            new CustomTabsIntent.Builder().setShowTitle(true).setToolbarColor(FOREST)
                .build().launchUrl(this, url);
        } catch (Exception error) {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        }
    }

    private static boolean isGameUrl(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) &&
            "coco-kemon.logaandavid.workers.dev".equals(uri.getHost());
    }

    private static boolean isOAuthCallback(Uri uri) {
        return uri != null && AUTH_SCHEME.equals(uri.getScheme()) &&
            AUTH_HOST.equals(uri.getHost()) &&
            uri.getQueryParameter("code") != null &&
            uri.getQueryParameter("code").length() <= 2048;
    }

    private String urlForOAuthCode(String code) {
        if (code == null || code.isEmpty()) return START_URL;
        return START_URL + "&code=" + Uri.encode(code);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (isOAuthCallback(intent.getData())) {
            String code = intent.getData().getQueryParameter("code");
            if (webView != null) webView.loadUrl(urlForOAuthCode(code));
            else pendingOAuthCode = code;
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (pendingProfileReport != null) state.putString("pendingProfileReport", pendingProfileReport);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == ROOM_EXPORT_CODE) {
            byte[] image = pendingRoomImage;
            pendingRoomImage = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null && image != null) {
                try (OutputStream output = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    if (output == null) throw new IOException("No output stream");
                    output.write(image);
                    Toast.makeText(this, "Room image saved", Toast.LENGTH_SHORT).show();
                } catch (Exception error) {
                    Toast.makeText(this, "Could not save the image. Please try again.", Toast.LENGTH_LONG).show();
                }
            }
            return;
        }
        if (requestCode == PROFILE_EXPORT_CODE) {
            String report = pendingProfileReport;
            pendingProfileReport = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null && report != null) {
                try (OutputStream output = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    if (output == null) throw new IOException("No output stream");
                    output.write(report.getBytes(StandardCharsets.UTF_8));
                    Toast.makeText(this, "Profile report saved", Toast.LENGTH_SHORT).show();
                } catch (Exception error) {
                    Toast.makeText(this, "Could not save the report. Please try again.", Toast.LENGTH_LONG).show();
                }
            }
            return;
        }
        if (requestCode == FILE_CHOOSE_CODE && fileUploadCallback != null) {
            fileUploadCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileUploadCallback = null;
        }
    }

    @Override public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        // Let Boop close its own open modals first; otherwise go back to Rooms.
        webView.evaluateJavascript("(function(){var m=document.querySelector('dialog[open], .fixed.inset-0.z-50, .personal-room .room-scene.is-editing');" +
            "if(m){window.dispatchEvent(new Event('boop-native-back'));return 'modal'}return 'none'})()", response -> {
            if ("\"modal\"".equals(response)) return;
            if (!"rooms".equals(selectedTab)) {
                selectTabVisual("rooms");
                sendWebEvent("boop-native-tab", "rooms");
            } else if (SystemClock.elapsedRealtime() - lastBackMillis < 1800) {
                finish();
            } else {
                lastBackMillis = SystemClock.elapsedRealtime();
                Toast.makeText(this, "Press back again to exit Boop", Toast.LENGTH_SHORT).show();
            }
        });
    }

    @Override protected void onDestroy() {
        if (fileUploadCallback != null) {
            fileUploadCallback.onReceiveValue(null);
            fileUploadCallback = null;
        }
        if (webView != null) {
            webFrame.removeView(webView);
            webView.destroy();
        }
        super.onDestroy();
    }

    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private GradientDrawable roundRect(int fill, int radius, int unused) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radius));
        return d;
    }
}
