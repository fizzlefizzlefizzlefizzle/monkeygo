package com.fizzle.monkeygo;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/** One open line to the other phone, whatever carries it. A message is one line of text. */
final class Wire {
    interface Ears {
        void heard(Wire wire, String line);
        void closed(Wire wire);
    }

    private static final int LONGEST = 16384, AWAY = 4, PATIENCE = 1000;
    private final InputStream in;
    private final OutputStream out;
    private final Closeable socket;
    private final Ears ears;
    private final ArrayDeque<String> queue = new ArrayDeque<>();
    private final Map<String, String> places = new LinkedHashMap<>();
    private int away, answers; // places the other phone has not answered yet, and answers we still owe
    private long asked;
    private boolean closed;

    Wire(InputStream in, OutputStream out, Closeable socket, Ears ears) {
        this.in = new BufferedInputStream(in, 4096);
        this.out = out;
        this.socket = socket;
        this.ears = ears;
    }

    void open() {
        new Thread(this::read, "wire-in").start();
        new Thread(this::write, "wire-out").start();
    }

    /** Messages that start with "p" (behind the number of the player, if there is one) say where a monkey is. */
    private static boolean place(String line) {
        int at = !line.isEmpty() && line.charAt(0) >= '0' && line.charAt(0) <= '9' ? 1 : 0;
        return line.startsWith("p", at);
    }

    /**
     * Only the newest place of every player ever waits. The other phone answers each place with a "~", and no more than AWAY of
     * them are on their way at once. Otherwise a slow line would store up seconds of old places in buffers that nobody can empty.
     */
    void send(String line) {
        if (line.indexOf('\n') >= 0) return;
        synchronized (queue) {
            if (closed) return;
            int body = line.indexOf('[');
            if (place(line) && body > 0) places.put(line.substring(0, body), line);
            else queue.add(line);
            queue.notifyAll();
        }
    }

    private void write() {
        try {
            while (true) {
                StringBuilder say = new StringBuilder(); // everything that is ready goes out together
                synchronized (queue) {
                    while (true) {
                        long now = System.nanoTime() / 1000000;
                        if (away > 0 && now - asked > PATIENCE) away = 0;
                        for (; answers > 0; answers--) say.append("~\n");
                        while (!queue.isEmpty()) say.append(queue.poll()).append('\n');
                        for (Iterator<String> it = places.values().iterator(); away < AWAY && !closed && it.hasNext(); away++) {
                            say.append(it.next()).append('\n');
                            it.remove();
                            asked = now;
                        }
                        if (say.length() > 0) break;
                        if (closed) return; // everything has been said
                        if (places.isEmpty()) queue.wait();
                        else queue.wait(50);
                    }
                }
                out.write(say.toString().getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
        } catch (IOException | InterruptedException e) {
            // the reader notices too
        } finally {
            close();
            shut();
        }
    }

    private void take(String line) {
        if (line.equals("~")) {
            synchronized (queue) {
                if (away > 0) away--;
                queue.notifyAll();
            }
            return;
        }
        if (place(line)) {
            synchronized (queue) {
                answers++;
                queue.notifyAll();
            }
        }
        ears.heard(this, line);
    }

    private void read() {
        try {
            ByteArrayOutputStream line = new ByteArrayOutputStream();
            for (int b; (b = in.read()) >= 0;) {
                if (b == '\n') {
                    take(new String(line.toByteArray(), StandardCharsets.UTF_8));
                    line.reset();
                } else if (line.size() >= LONGEST) {
                    break; // not one of ours
                } else {
                    line.write(b);
                }
            }
        } catch (IOException e) {
            // gone
        }
        boolean mine;
        synchronized (queue) {
            mine = !closed;
        }
        close();
        shut();
        if (mine) ears.closed(this);
    }

    /** Says what is still waiting to be said, then hangs up. */
    void close() {
        synchronized (queue) {
            closed = true;
            queue.notifyAll();
        }
    }

    private void shut() {
        try {
            socket.close();
        } catch (IOException e) {
            // already closed
        }
    }
}
