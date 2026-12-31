package com.fizzle.monkeygo;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import org.json.JSONObject;

/** The whole game is one page. This shows it full screen, and lends it the phone's radios for playing with a friend. */
public class MainActivity extends Activity {
    private static final String HOST = "monkeygo.app.invalid", HOME = "https://" + HOST + "/index.html";
    private int[] inset = {0, 0, 0, 0};
    private boolean ready;
    private WebView web;
    private Link link;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        w.setBackgroundDrawableResource(R.color.jungle);
        fastest(w);
        link = new Link(this, this::tell);
        build();
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    }

    private void build() {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(42, 117, 71));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " MonkeyGoApp/2");
        web.addJavascriptInterface(link, "MonkeyLink"); // the page is the only thing that is ever loaded in here
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost()) && "/index.html".equals(r.getUrl().getPath())) {
                    try {
                        return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                    } catch (IOException e) {
                        // falls through to "not found"
                    }
                }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                ready = true;
                sendInsets();
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                ready = false;
                link.end();
                ((ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                build();
                return true;
            }
        });
        web.setOnApplyWindowInsetsListener((v, i) -> {
            DisplayCutout c = Build.VERSION.SDK_INT >= 28 ? i.getDisplayCutout() : null;
            inset = c == null ? new int[] {0, 0, 0, 0} : new int[] {c.getSafeInsetLeft(), c.getSafeInsetTop(), c.getSafeInsetRight(), c.getSafeInsetBottom()};
            sendInsets();
            return i;
        });
        setContentView(web, new ViewGroup.LayoutParams(-1, -1));
        web.loadUrl(HOME);
    }

    /** Something from the other phone, or about it. Everything is quoted, so it can only ever arrive as text. */
    private void tell(String what, String text, String more) {
        if (ready) web.evaluateJavascript("window.linkEvent&&linkEvent(" + quote(what) + "," + quote(text) + "," + quote(more) + ")", null);
    }

    private static String quote(String s) {
        return JSONObject.quote(s).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
    }

    private void sendInsets() {
        if (!ready) return;
        float d = getResources().getDisplayMetrics().density;
        web.evaluateJavascript("window.appInsets&&appInsets(" + Math.round(inset[0] / d) + "," + Math.round(inset[1] / d) + "," + Math.round(inset[2] / d) + "," + Math.round(inset[3] / d) + ")", null);
    }

    /** The highest refresh rate the screen has at its own size. */
    private void fastest(Window w) {
        Display d = getWindowManager().getDefaultDisplay();
        Display.Mode now = d.getMode(), best = now;
        for (Display.Mode m : d.getSupportedModes()) {
            if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight() && m.getRefreshRate() > best.getRefreshRate()) best = m;
        }
        WindowManager.LayoutParams a = w.getAttributes();
        a.preferredDisplayModeId = best.getModeId();
        w.setAttributes(a);
    }

    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(5894); // sticky full screen, with the page laid out behind the bars
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] what, int[] given) {
        super.onRequestPermissionsResult(code, what, given);
        link.answered(code);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        link.switched(code, result);
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) hideBars();
    }

    @Override
    protected void onPause() {
        if (ready) web.evaluateJavascript("pause()", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        hideBars();
    }

    @Override
    protected void onDestroy() {
        link.end();
        web.destroy();
        super.onDestroy();
    }

    private void back() {
        if (!ready) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript("appBack()", said -> {
            if (!"true".equals(said)) moveTaskToBack(true);
        });
    }

    @Override
    public boolean onKeyDown(int key, KeyEvent e) {
        if (key != KeyEvent.KEYCODE_BACK) return super.onKeyDown(key, e);
        back();
        return true;
    }
}
