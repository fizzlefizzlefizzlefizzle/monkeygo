package com.fizzle.monkeygo;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Two phones on the same Wi-Fi, or one on the other's hotspot. The one looking asks the whole network
 * "MonkeyGo?" every second, and a host answers it directly with its name and port.
 */
final class Lan {
    interface Finds {
        void found(String id, String name);
        void opened(Socket socket);
        void failed();
    }

    static final int PORT = 47291;
    private static final String ASK = "MonkeyGo?1", ANSWER = "MonkeyGo!1 ";
    private final Finds finds;
    private volatile boolean stopped;
    private ServerSocket server;
    private DatagramSocket voice;

    Lan(Finds finds) {
        this.finds = finds;
    }

    void host(String name) {
        new Thread(() -> {
            try {
                ServerSocket s = new ServerSocket(0, 1);
                keep(s, null);
                new Thread(() -> answer(name, s.getLocalPort()), "lan-answer").start();
                while (!stopped) finds.opened(s.accept());
            } catch (IOException e) {
                // closed, or no network
            }
        }, "lan-host").start();
    }

    private void answer(String name, int port) {
        try {
            DatagramSocket s = new DatagramSocket(null);
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(PORT));
            keep(null, s);
            byte[] reply = (ANSWER + port + " " + name).getBytes(StandardCharsets.UTF_8);
            while (!stopped) {
                DatagramPacket p = new DatagramPacket(new byte[256], 256);
                s.receive(p);
                if (ASK.equals(text(p))) s.send(new DatagramPacket(reply, reply.length, p.getAddress(), p.getPort()));
            }
        } catch (IOException e) {
            // closed
        }
    }

    void find() {
        new Thread(() -> {
            try {
                DatagramSocket s = new DatagramSocket();
                s.setBroadcast(true);
                s.setSoTimeout(250);
                keep(null, s);
                byte[] ask = ASK.getBytes(StandardCharsets.UTF_8);
                for (long next = 0; !stopped;) {
                    if (System.currentTimeMillis() >= next) {
                        next = System.currentTimeMillis() + 1000;
                        for (InetAddress a : everyone()) {
                            try {
                                s.send(new DatagramPacket(ask, ask.length, a, PORT));
                            } catch (IOException e) {
                                // this network doesn't take it, another one may
                            }
                        }
                    }
                    DatagramPacket p = new DatagramPacket(new byte[256], 256);
                    try {
                        s.receive(p);
                    } catch (SocketTimeoutException e) {
                        continue;
                    }
                    String[] said = text(p).split(" ", 3);
                    if (said.length == 3 && ANSWER.trim().equals(said[0]) && said[1].matches("\\d{1,5}")) {
                        finds.found("w" + p.getAddress().getHostAddress() + "|" + said[1], said[2]);
                    }
                }
            } catch (IOException e) {
                // closed
            }
        }, "lan-find").start();
    }

    /** id is what found() gave: the address and the port of the host. */
    void join(String id) {
        new Thread(() -> {
            Socket s = new Socket();
            try {
                int bar = id.lastIndexOf('|');
                s.connect(new InetSocketAddress(id.substring(1, bar), Integer.parseInt(id.substring(bar + 1))), 5000);
                finds.opened(s);
            } catch (IOException | RuntimeException e) {
                finds.failed();
            }
        }, "lan-join").start();
    }

    private static String text(DatagramPacket p) {
        return new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
    }

    private static Set<InetAddress> everyone() throws IOException {
        Set<InetAddress> all = new LinkedHashSet<>();
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || n.isLoopback()) continue;
            for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null) all.add(a.getBroadcast());
        }
        return all;
    }

    private synchronized void keep(ServerSocket s, DatagramSocket d) throws IOException {
        if (s != null) server = s;
        if (d != null) voice = d;
        if (stopped) {
            stop();
            throw new IOException("stopped");
        }
    }

    synchronized void stop() {
        stopped = true;
        try {
            if (server != null) server.close();
        } catch (IOException e) {
            // already closed
        }
        if (voice != null) voice.close();
    }
}
