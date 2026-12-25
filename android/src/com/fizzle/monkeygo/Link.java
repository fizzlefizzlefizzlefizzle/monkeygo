package com.fizzle.monkeygo;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;

/**
 * What the game page sees as window.MonkeyLink. It looks for the other phone over Wi-Fi and over Bluetooth at the same time,
 * and whichever connects first is the line. The page hears back through linkEvent(what, text, more).
 */
final class Link {
    static final int ASKED = 71, SWITCHED = 72;

    interface Page {
        void event(String what, String text, String more);
    }

    private final Activity app;
    private final Page page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WifiManager.MulticastLock open;
    private Lan lan;
    private Near near;
    private Wire wire;
    private boolean hosting, looking, offered;
    private String name = "";
    private int round; // goes up with every stop, so nothing late from before is taken for now

    Link(Activity app, Page page) {
        this.app = app;
        this.page = page;
    }

    // ---- called by the page, on a thread of its own
    @JavascriptInterface
    public void host(String who) {
        main.post(() -> begin(true, who));
    }

    @JavascriptInterface
    public void find() {
        main.post(() -> begin(false, ""));
    }

    @JavascriptInterface
    public void join(String id) {
        main.post(() -> {
            if (id == null || id.isEmpty() || wire != null) return;
            if (id.charAt(0) == 'w' && lan != null) lan.join(id);
            else if (id.charAt(0) == 'b' && near != null) near.join(id);
            else page.event("failed", "", "");
        });
    }

    @JavascriptInterface
    public void send(String line) {
        main.post(() -> {
            if (wire != null) wire.send(line);
        });
    }

    @JavascriptInterface
    public void stop() {
        main.post(this::end);
    }

    // ---- everything below runs on the main thread
    private void begin(boolean host, String who) {
        end();
        hosting = host;
        looking = true;
        offered = false;
        name = who == null || who.isEmpty() ? "Monkey" : who.replaceAll("\\s+", " ");
        WifiManager wifi = (WifiManager) app.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifi != null) {
            open = wifi.createMulticastLock("monkeygo");
            open.setReferenceCounted(false);
            open.acquire();
        }
        final int now = round;
        lan = new Lan(new Lan.Finds() {
            @Override
            public void found(String id, String who) {
                on(now, () -> page.event("found", id, who));
            }

            @Override
            public void opened(Socket s) {
                try {
                    s.setTcpNoDelay(true);
                    take(now, s.getInputStream(), s.getOutputStream(), s);
                } catch (IOException e) {
                    failed();
                }
            }

            @Override
            public void failed() {
                on(now, () -> page.event("failed", "", ""));
            }
        });
        if (host) lan.host(name);
        else lan.find();
        bluetooth();
    }

    private String[] needed() {
        if (Build.VERSION.SDK_INT >= 31) return new String[] {Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT};
        return hosting ? new String[0] : new String[] {Manifest.permission.ACCESS_FINE_LOCATION}; // Android 10 and 11 count looking for a phone as looking for a place
    }

    private boolean allowed() {
        for (String p : needed()) if (app.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    /** Bluetooth comes on top of Wi-Fi: if the player says no, or the phone is too old, Wi-Fi still looks. */
    private void bluetooth() {
        if (!looking || near != null) return;
        BluetoothManager m = (BluetoothManager) app.getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter radio = m == null ? null : m.getAdapter();
        if (Build.VERSION.SDK_INT < 29 || radio == null || !app.getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) {
            page.event("wifi", "old", "");
            return;
        }
        if (!allowed()) {
            if (offered) page.event("wifi", "no", "");
            else {
                offered = true;
                app.requestPermissions(needed(), ASKED);
            }
            return;
        }
        if (!radio.isEnabled()) {
            page.event("wifi", "off", "");
            try {
                app.startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), SWITCHED);
            } catch (RuntimeException e) {
                // no such screen on this phone
            }
            return;
        }
        final int now = round;
        near = new Near(radio, new Near.Finds() {
            @Override
            public void found(String id, String who) {
                on(now, () -> page.event("found", id, who));
            }

            @Override
            public void opened(BluetoothSocket s) {
                try {
                    take(now, s.getInputStream(), s.getOutputStream(), s);
                } catch (IOException e) {
                    failed();
                }
            }

            @Override
            public void failed() {
                on(now, () -> page.event("failed", "", ""));
            }

            @Override
            public void deaf() {
                on(now, () -> page.event("wifi", "old", ""));
            }
        });
        try {
            if (hosting) near.host(name);
            else near.find();
            page.event("wifi", "", "");
        } catch (RuntimeException e) {
            page.event("wifi", "old", "");
        }
    }

    void answered(int code) {
        if (code == ASKED) bluetooth();
    }

    void switched(int code, int result) {
        if (code == SWITCHED && result == Activity.RESULT_OK) bluetooth();
    }

    private void on(int then, Runnable what) {
        main.post(() -> {
            if (then == round) what.run();
        });
    }

    private void take(int now, InputStream in, OutputStream out, Closeable socket) {
        main.post(() -> {
            if (now != round || wire != null) { // somebody else was first
                try {
                    socket.close();
                } catch (IOException e) {
                    // fine
                }
                return;
            }
            wire = new Wire(in, out, socket, new Wire.Ears() {
                @Override
                public void heard(Wire w, String line) {
                    main.post(() -> {
                        if (w == wire) page.event("line", line, "");
                    });
                }

                @Override
                public void closed(Wire w) {
                    main.post(() -> {
                        if (w != wire) return;
                        wire = null;
                        end();
                        page.event("closed", "", "");
                    });
                }
            });
            wire.open();
            quiet();
            page.event("open", hosting ? "host" : "guest", "");
        });
    }

    /** Once two phones have each other, nobody else needs to find them. */
    private void quiet() {
        looking = false;
        if (lan != null) lan.stop();
        if (near != null) near.stop();
        lan = null;
        near = null;
        if (open != null && open.isHeld()) open.release();
        open = null;
    }

    void end() {
        round++;
        quiet();
        if (wire != null) wire.close();
        wire = null;
    }
}
