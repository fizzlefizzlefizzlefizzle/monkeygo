package com.fizzle.monkeygo;

import android.annotation.TargetApi;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.os.ParcelUuid;
import java.io.Closeable;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * Phones next to each other with no network at all, over Bluetooth. The host calls out its name and the number of its
 * channel, the other phone hears it and opens that channel. Needs Android 10, and no pairing.
 */
@TargetApi(29)
@SuppressWarnings("MissingPermission") // MainActivity asks before it makes one of these
final class Near {
    interface Finds {
        void found(String id, String name);
        void opened(BluetoothSocket socket);
        void failed();
        void deaf(); // this phone can't do it
    }

    private static final ParcelUuid DOOR = ParcelUuid.fromString("6d6f6e6b-6579-476f-8001-62616e616e61");
    private static final ParcelUuid NAME = ParcelUuid.fromString("6d6f6e6b-6579-476f-8002-62616e616e61");
    private final BluetoothAdapter radio;
    private final Finds finds;
    private final Map<String, BluetoothDevice> heard = new HashMap<>();
    private final Map<String, Integer> doors = new HashMap<>();
    private volatile boolean stopped;
    private BluetoothServerSocket server;
    private BluetoothLeAdvertiser caller;
    private BluetoothLeScanner scanner;

    private final AdvertiseCallback calling = new AdvertiseCallback() {
        @Override
        public void onStartFailure(int error) {
            finds.deaf();
        }
    };
    private final ScanCallback hearing = new ScanCallback() {
        @Override
        public void onScanResult(int type, ScanResult r) {
            ScanRecord q = r.getScanRecord();
            byte[] door = q == null ? null : q.getServiceData(DOOR), name = q == null ? null : q.getServiceData(NAME);
            if (door == null || door.length != 2) return;
            String id = "b" + r.getDevice().getAddress();
            synchronized (heard) {
                heard.put(id, r.getDevice());
                doors.put(id, (door[0] & 255) << 8 | door[1] & 255);
            }
            finds.found(id, name == null ? "" : new String(name, StandardCharsets.UTF_8));
        }

        @Override
        public void onScanFailed(int error) {
            finds.deaf();
        }
    };

    Near(BluetoothAdapter radio, Finds finds) {
        this.radio = radio;
        this.finds = finds;
    }

    void host(String name) {
        caller = radio.getBluetoothLeAdvertiser();
        if (caller == null) {
            finds.deaf();
            return;
        }
        try {
            server = radio.listenUsingInsecureL2capChannel();
        } catch (IOException e) {
            finds.deaf();
            return;
        }
        int door = server.getPsm();
        AdvertiseSettings how = new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH).setConnectable(true).setTimeout(0).build();
        AdvertiseData first = new AdvertiseData.Builder().addServiceData(DOOR, new byte[] {(byte) (door >> 8), (byte) door}).build();
        AdvertiseData more = new AdvertiseData.Builder().addServiceData(NAME, cut(name, 13)).build(); // 13 bytes is all that fits
        BluetoothLeAdvertiser call = caller;
        call.startAdvertising(how, first, more, calling);
        BluetoothServerSocket s = server;
        new Thread(() -> {
            try {
                while (!stopped) {
                    finds.opened(s.accept());
                    if (stopped) break;
                    call.stopAdvertising(calling); // some phones fall silent once somebody has come in, so call out anew
                    call.startAdvertising(how, first, more, calling);
                }
            } catch (IOException | RuntimeException e) {
                // closed, or Bluetooth was switched off
            }
        }, "near-host").start();
    }

    /** Two phones on Bluetooth usually talk about 20 times a second. This asks for a lot more often, for as long as they play. */
    static Closeable hurry(Context app, BluetoothDevice who) {
        try {
            BluetoothGatt line = who.connectGatt(app, false, new BluetoothGattCallback() {
                @Override
                public void onConnectionStateChange(BluetoothGatt g, int status, int now) {
                    if (now == BluetoothProfile.STATE_CONNECTED) g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH);
                }
            }, BluetoothDevice.TRANSPORT_LE);
            return line == null ? null : line::close;
        } catch (RuntimeException e) {
            return null; // it works without, only slower
        }
    }

    static byte[] cut(String name, int most) {
        String s = name;
        while (s.getBytes(StandardCharsets.UTF_8).length > most) s = s.substring(0, s.offsetByCodePoints(s.length(), -1));
        return s.getBytes(StandardCharsets.UTF_8);
    }

    void find() {
        scanner = radio.getBluetoothLeScanner();
        if (scanner == null) {
            finds.deaf();
            return;
        }
        ScanFilter ours = new ScanFilter.Builder().setServiceData(DOOR, new byte[] {0, 0}, new byte[] {0, 0}).build();
        scanner.startScan(Collections.singletonList(ours), new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), hearing);
    }

    void join(String id) {
        BluetoothDevice who;
        Integer door;
        synchronized (heard) {
            who = heard.get(id);
            door = doors.get(id);
        }
        if (who == null || door == null) {
            finds.failed();
            return;
        }
        quiet(); // listening and connecting at once is slow
        new Thread(() -> {
            BluetoothSocket s = null;
            try {
                s = who.createInsecureL2capChannel(door);
                s.connect();
                finds.opened(s);
            } catch (IOException | RuntimeException e) {
                try {
                    if (s != null) s.close();
                } catch (IOException e2) {
                    // never opened
                }
                finds.failed();
            }
        }, "near-join").start();
    }

    private void quiet() {
        try {
            if (scanner != null) scanner.stopScan(hearing);
            if (caller != null) caller.stopAdvertising(calling);
        } catch (RuntimeException e) {
            // Bluetooth was switched off meanwhile
        }
        scanner = null;
        caller = null;
    }

    void stop() {
        stopped = true;
        quiet();
        try {
            if (server != null) server.close();
        } catch (IOException e) {
            // already closed
        }
    }
}
