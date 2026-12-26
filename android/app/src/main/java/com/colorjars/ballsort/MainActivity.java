package com.colorjars.ballsort;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GoogleSignInPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // Keep the game layout stable when the phone's "Font size" setting is very large.
        try {
            Bridge b = getBridge();
            WebView w = b != null ? b.getWebView() : null;
            if (w != null) w.getSettings().setTextZoom(100);
        } catch (Exception ignored) {
        }
    }
}
