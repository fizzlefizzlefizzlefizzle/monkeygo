package com.fizzle.monkeygo;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.ClipData;
import android.content.ClipboardManager;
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
 * What the game page sees as window.MonkeyLink. Phones look for each other over Wi-Fi and over Bluetooth at the same time.
 * Up to three guests are joined to the host, who is number 0, and get the numbers 1 to 3. What a guest says goes to the page
 * and on to the other guests, with the guest's number in front. The page hears back through linkEvent(what, text, more).
 */
final class Link {
    static final int ASKED = 71, SWITCHED = 72, MOST = 4;

    interface Page {
        void event(String what, String text, String more);
    }

    private final Activity app;
    private final ClipboardManager clip;
    private final Page page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WifiManager.MulticastLock open;
    private WifiManager.WifiLock quick;
    private Lan lan;
    private Near near;
    private final Wire[] wires = new Wire[MOST]; // by the number of the player at the other end
    private final boolean[] held = new boolean[MOST]; // numbers of guests that the page reached by itself
    private boolean hosting, looking, offered;
    private String name = "";
    private int round; // goes up with every stop, so nothing late from before is taken for now

    Link(Activity app, Page page) {
        this.app = app;
        clip = (ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE);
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
            if (id == null || id.isEmpty() || hosting || wires[0] != null) return;
            if (id.charAt(0) == 'w' && lan != null) lan.join(id);
            else if (id.charAt(0) == 'b' && near != null) near.join(id);
            else page.event("failed", "", "");
        });
    }

    @JavascriptInterface
    public void send(String line) {
        main.post(() -> {
            if (hosting) pass(0, line);
            else if (wires[0] != null) wires[0].send(line);
        });
    }

    /** What a guest said that the page reached by itself, for the guests of this phone. */
    @JavascriptInterface
    public void sendAs(int from, String line) {
        main.post(() -> {
            if (hosting && from > 0 && from < MOST) pass(from, line);
        });
    }

    @JavascriptInterface
    public void hold(int id, boolean on) {
        main.post(() -> {
            if (hosting && id > 0 && id < MOST) held[id] = on;
        });
    }

    /** The host closes the lobby while a run is going, and opens it again afterwards. */
    @JavascriptInterface
    public void door(boolean on) {
        main.post(() -> {
            if (!hosting || on == looking) return;
            if (on) search();
            else quiet();
        });
    }

    /** Keeps the Wi-Fi from dozing between two messages, which would hold every one of them up. */
    @JavascriptInterface
    public void awake(boolean on) {
        main.post(() -> {
            if (quick != null && quick.isHeld()) quick.release();
            quick = null;
            WifiManager wifi = (WifiManager) app.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (!on || wifi == null) return;
            try {
                quick = wifi.createWifiLock(Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF, "monkeygo");
                quick.setReferenceCounted(false);
                quick.acquire();
            } catch (RuntimeException e) {
                quick = null; // it only gets slower
            }
        });
    }

    /** The host sends one guest away. */
    @JavascriptInterface
    public void drop(int id) {
        main.post(() -> {
            if (!hosting || id < 1 || id >= MOST || wires[id] == null) return;
            wires[id].close();
            wires[id] = null;
        });
    }

    /** What was copied last, for moving progress. A page inside an app is not allowed to look for itself. */
    @JavascriptInterface
    public String paste() {
        try {
            ClipData d = clip.getPrimaryClip();
            CharSequence t = d == null || d.getItemCount() == 0 ? null : d.getItemAt(0).coerceToText(app);
            return t == null ? "" : t.toString();
        } catch (RuntimeException e) {
            return "";
        }
    }

    @JavascriptInterface
    public void copy(String text) {
        clip.setPrimaryClip(ClipData.newPlainText("MonkeyGo!", text));
    }

    @JavascriptInterface
    public void stop() {
        main.post(this::end);
    }

    // ---- everything below runs on the main thread
    private void pass(int from, String line) {
        for (int i = 1; i < MOST; i++) if (i != from && wires[i] != null) wires[i].send(from + line);
    }

    private void begin(boolean host, String who) {
        end();
        hosting = host;
        offered = false;
        name = who == null || who.isEmpty() ? "Monkey" : who.replaceAll("\\s+", " ");
        search();
    }

    private void search() {
        looking = true;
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
        if (hosting) lan.host(name);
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
                    Closeable hurry = hosting ? null : Near.hurry(app, s.getRemoteDevice());
                    take(now, s.getInputStream(), s.getOutputStream(), () -> {
                        if (hurry != null) hurry.close();
                        s.close();
                    });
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
            int id = 0;
            if (hosting) for (id = 1; id < MOST && (wires[id] != null || held[id]);) id++;
            if (now != round || !looking || id == MOST || wires[id] != null) { // too late, or full
                try {
                    socket.close();
                } catch (IOException e) {
                    // fine
                }
                return;
            }
            final int who = id;
            wires[who] = new Wire(in, out, socket, new Wire.Ears() {
                @Override
                public void heard(Wire w, String line) {
                    main.post(() -> {
                        if (w == wires[who]) hear(who, line);
                    });
                }

                @Override
                public void closed(Wire w) {
                    main.post(() -> {
                        if (w != wires[who]) return;
                        wires[who] = null;
                        if (!hosting) end();
                        page.event("closed", "", "" + who);
                    });
                }
            });
            wires[who].open();
            if (hosting) {
                wires[who].send("#" + who);
                page.event("open", "host", "" + who);
            } else {
                quiet(); // the host says "#" and this phone's number next
            }
        });
    }

    private void hear(int who, String line) {
        if (hosting) {
            if (line.startsWith("#")) return;
            page.event("line", line, "" + who);
            pass(who, line);
        } else if (line.matches("#[1-3]")) {
            page.event("open", "guest", line.substring(1));
        } else if (line.length() > 1 && line.charAt(0) >= '0' && line.charAt(0) < '0' + MOST) {
            page.event("line", line.substring(1), line.substring(0, 1));
        }
    }

    /** Stops looking and being found. The lines that are open stay open. */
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
        for (int i = 0; i < MOST; i++) {
            if (wires[i] != null) wires[i].close();
            wires[i] = null;
            held[i] = false;
        }
        hosting = false;
    }
}
