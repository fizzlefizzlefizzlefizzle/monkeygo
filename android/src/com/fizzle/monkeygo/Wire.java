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

/** One open line to the other phone, whatever carries it. A message is one line of text. */
final class Wire {
    interface Ears {
        void heard(Wire wire, String line);
        void closed(Wire wire);
    }

    private static final int LONGEST = 16384, WAITING = 12;
    private final InputStream in;
    private final OutputStream out;
    private final Closeable socket;
    private final Ears ears;
    private final ArrayDeque<String> queue = new ArrayDeque<>();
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

    /** If the line is slow, only the newest places matter, so the older ones of the same player are dropped. */
    void send(String line) {
        if (line.indexOf('\n') >= 0) return;
        synchronized (queue) {
            if (closed) return;
            if (place(line) && queue.size() >= WAITING) {
                for (Iterator<String> it = queue.iterator(); it.hasNext();) {
                    String old = it.next();
                    if (place(old) && old.charAt(0) == line.charAt(0)) it.remove();
                }
            }
            queue.add(line);
            queue.notify();
        }
    }

    private void write() {
        try {
            while (true) {
                String line;
                synchronized (queue) {
                    while (queue.isEmpty() && !closed) queue.wait();
                    if (queue.isEmpty()) return; // closed, and everything has been said
                    line = queue.poll();
                }
                out.write((line + "\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
        } catch (IOException | InterruptedException e) {
            // the reader notices too
        } finally {
            close();
            shut();
        }
    }

    private void read() {
        try {
            ByteArrayOutputStream line = new ByteArrayOutputStream();
            for (int b; (b = in.read()) >= 0;) {
                if (b == '\n') {
                    ears.heard(this, new String(line.toByteArray(), StandardCharsets.UTF_8));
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
            queue.notify();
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
