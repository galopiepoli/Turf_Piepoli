package ar.turfpiepoli;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "app.turfpiepoli.invalid";
    private static final String ROOT = "https://" + HOST + "/";
    private static final int SAVE = 1;

    static {
        System.loadLibrary("turf");
    }

    private static native boolean initialize(String dataDirectory);
    private static native byte[] snapshot();

    private WebView browser;
    private byte[] export;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);

        if (!initialize(getFilesDir().getAbsolutePath())) {
            TextView message = new TextView(this);
            message.setPadding(24, 24, 24, 24);
            message.setText("No se pudo abrir la base local de Turf Piepoli.");
            setContentView(message);
            return;
        }

        browser = new WebView(this);
        browser.getSettings().setJavaScriptEnabled(true);
        browser.getSettings().setDomStorageEnabled(true);
        browser.getSettings().setAllowFileAccess(false);
        browser.getSettings().setAllowContentAccess(false);
        browser.addJavascriptInterface(new LocalFiles(), "TurfAndroid");
        browser.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!"GET".equals(request.getMethod()) || !ownOrigin(url)) {
                    return failure(403, "Forbidden");
                }
                String path = url.getPath();
                if ("/api/data".equals(path)) {
                    byte[] data = snapshot();
                    if (data == null) return failure(500, "Database unavailable");
                    return new WebResourceResponse("application/json", "UTF-8", new ByteArrayInputStream(data));
                }
                switch (path == null ? "" : path) {
                    case "/":
                    case "/index.html":
                        return asset("index.html", "text/html");
                    case "/app.js":
                    case "/analysis.js":
                    case "/themes.js":
                    case "/tabuladas.js":
                        return asset(path.substring(1), "text/javascript");
                    case "/logo.png":
                        return asset("logo.png", "image/png");
                    case "/style.css":
                        return asset("style.css", "text/css");
                    default:
                        return failure(404, "Not Found");
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (ownOrigin(url)) return false;
                if (request.isForMainFrame() && "https".equals(url.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (ActivityNotFoundException error) {
                        Toast.makeText(MainActivity.this, "No hay una app disponible para abrir el enlace.", Toast.LENGTH_LONG).show();
                    }
                }
                return true;
            }
        });
        setContentView(browser);
        browser.loadUrl(ROOT);
    }

    private static boolean ownOrigin(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && url.getPort() == -1;
    }

    private WebResourceResponse asset(String name, String type) {
        try {
            return new WebResourceResponse(type, type.startsWith("image/") ? null : "UTF-8", 200, "OK",
                Collections.singletonMap("Content-Security-Policy",
                    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'"),
                getAssets().open(name));
        } catch (IOException error) {
            return failure(404, "Not Found");
        }
    }

    private static WebResourceResponse failure(int code, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", code, reason,
            Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private final class LocalFiles {
        @JavascriptInterface
        public void save(String filename, String type, String content) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (export != null || !("turf-piepoli.csv".equals(filename) || "turf-piepoli.json".equals(filename)
                        || "turf-comparacion.csv".equals(filename) || "turf-tabuladas.csv".equals(filename))) return;
                    export = content.getBytes(StandardCharsets.UTF_8);
                    Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    picker.addCategory(Intent.CATEGORY_OPENABLE);
                    picker.setType(type.split(";")[0]);
                    picker.putExtra(Intent.EXTRA_TITLE, filename);
                    try {
                        startActivityForResult(picker, SAVE);
                    } catch (ActivityNotFoundException error) {
                        export = null;
                        Toast.makeText(MainActivity.this, "No hay una app para guardar archivos.", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void printPage() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                    if (manager != null) {
                        manager.print("Turf Piepoli", browser.createPrintDocumentAdapter("Turf Piepoli"),
                            new PrintAttributes.Builder().build());
                    }
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE) return;
        byte[] content = export;
        export = null;
        if (result != RESULT_OK || data == null || data.getData() == null || content == null) return;
        try (OutputStream file = getContentResolver().openOutputStream(data.getData())) {
            if (file == null) throw new IOException("No output stream");
            file.write(content);
        } catch (IOException error) {
            Toast.makeText(this, "No se pudo guardar el archivo.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (browser != null && browser.canGoBack()) browser.goBack();
        else super.onBackPressed();
    }
}
