package cn.climbingboard;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;

/**
 * Ephemeral, foreground-only LAN queue. Each room gets a fresh listener and
 * invitation. The local bridge is the only source of route details, decisions
 * on membership and queue revisions. No remote operation accepts a route ID.
 */
final class LocalRoom implements AutoCloseable {
    interface Sink { void send(String text); }
    private final Sink sink;
    private final InetAddress testAddress;
    private Session session;
    private ServerSocket listener;

    LocalRoom(Sink sink) { this(sink, null); }
    LocalRoom(Sink sink, InetAddress testAddress) {
        this.sink = sink;
        this.testAddress = testAddress;
    }
    private static long now() { return System.nanoTime() / 1_000_000L; }

    synchronized void request(String command) {
        if (command == null) return;
        if (command.startsWith("start:") && session == null && command.length() < 24576) {
            Session next = new Session(sink, command.substring(6));
            session = next;
            new Thread(() -> serve(next), "BoardRoom").start();
        } else if ("stop".equals(command)) {
            close();
        } else if (session != null) {
            session.host(command);
        }
    }

    @Override public synchronized void close() {
        if (session != null) end(session, "");
    }

    private synchronized void end(Session old, String reason) {
        if (session != old) return;
        session = null;
        old.finish();
        if (listener != null) {
            try { listener.close(); } catch (IOException ignored) {}
            listener = null;
        }
        sink.send("closed|" + reason);
    }

    // Bind only an actual Wi-Fi / tether / Ethernet address, never all interfaces.
    private static InetAddress localAddress() throws IOException {
        for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            String name = ni.getName().toLowerCase(Locale.ROOT);
            if (!name.matches("(wlan|swlan|ap|softap|wifi|eth|en|bridge|br)[a-z0-9._-]*")
                    || !ni.isUp() || ni.isLoopback()) continue;
            for (InetAddress ip : Collections.list(ni.getInetAddresses())) {
                if (ip instanceof Inet4Address && ip.isSiteLocalAddress()) return ip;
            }
        }
        throw new IOException("No local IPv4");
    }

    private void serve(Session next) {
        ThreadPoolExecutor workers = new ThreadPoolExecutor(0, 8, 15, TimeUnit.SECONDS,
                new SynchronousQueue<Runnable>());
        String reason = "无法创建房间，请连接 Wi-Fi 或开启热点并允许本地网络访问";
        try (ServerSocket server = new ServerSocket()) {
            InetAddress address = testAddress == null ? localAddress() : testAddress;
            server.bind(new InetSocketAddress(address, 0), 12);
            server.setSoTimeout(2000);
            synchronized (this) {
                if (session != next) return;
                listener = server;
                next.begin(address.getHostAddress() + ":" + server.getLocalPort(), now());
            }
            reason = "房间已结束，请检查局域网连接";
            while (next.live(now())) {
                try {
                    Socket socket = server.accept();
                    InetAddress peer = socket.getInetAddress();
                    if (!(peer instanceof Inet4Address) || !(peer.isSiteLocalAddress()
                            || testAddress != null && peer.isLoopbackAddress())) {
                        socket.close();
                        continue;
                    }
                    try {
                        workers.execute(() -> {
                            try (Socket channel = socket) {
                                channel.setSoTimeout(3000);
                                next.handle(new BufferedInputStream(channel.getInputStream()),
                                        channel.getOutputStream(), peer.getHostAddress(), now());
                            } catch (IOException ignored) {}
                        });
                    } catch (RejectedExecutionException busy) { socket.close(); }
                } catch (SocketTimeoutException ignored) {}
            }
            reason = "房间已到 3 小时上限";
        } catch (IOException | SecurityException ignored) {
            // Keep local addresses and invitation codes out of logs.
        } finally {
            workers.shutdownNow();
            end(next, reason);
        }
    }

    private static final class Guest {
        final String peer, name, id;
        long lastSeen, lastAction;
        boolean approved;
        Guest(String peer, String name, int id, long time) {
            this.peer = peer;
            this.name = name;
            this.id = String.valueOf(id);
            lastSeen = time;
            lastAction = time - 1000;
        }
    }
    private static final class Rate {
        long since;
        int posts, joins;
    }

    // Independent of Android and sockets so tests exercise the full HTTP handler.
    static final class Session {
        private final Sink sink;
        private final String html;
        private final SecureRandom random = new SecureRandom();
        private final Map<String, Guest> guests = new LinkedHashMap<>();
        private final Map<String, Rate> limits = new HashMap<>();
        private String pin, authority, state = "wait";
        private int serial;
        private long expires;
        private boolean closed;

        Session(Sink sink, String html) { this.sink = sink; this.html = html; }
        synchronized void begin(String address, long time) {
            if (closed) return;
            authority = address;
            expires = time + 3 * 60 * 60 * 1000L;
            pin = String.valueOf(10000000 + random.nextInt(90000000));
            sink.send("started|http://" + authority + "/|" + pin);
        }
        synchronized void finish() {
            closed = true;
            guests.clear();
            limits.clear();
            state = "wait";
        }
        synchronized boolean live(long time) {
            if (closed || time >= expires) return false;
            int before = guests.size();
            guests.values().removeIf(g -> time - g.lastSeen >= 90_000);
            if (guests.size() != before) members();
            limits.values().removeIf(rate -> time - rate.since >= 60_000);
            return true;
        }
        private void members() {
            StringBuilder list = new StringBuilder("members");
            for (Guest g : guests.values()) {
                list.append('|').append(g.id).append(g.approved ? ":ok:" : ":wait:").append(g.name);
            }
            sink.send(list.toString());
        }
        synchronized void host(String command) {
            if (closed) return;
            if (command.startsWith("state:{") && command.length() <= 100_000) {
                state = command.substring(6);
            } else if (command.startsWith("allow:") || command.startsWith("kick:")) {
                Iterator<Guest> items = guests.values().iterator();
                while (items.hasNext()) {
                    Guest g = items.next();
                    if (!command.endsWith(":" + g.id)) continue;
                    if (command.equals("allow:" + g.id)) g.approved = true;
                    else if (command.equals("kick:" + g.id)) items.remove();
                    members();
                    break;
                }
            }
        }
        private synchronized String process(String peer, String body, long time) {
            if (!live(time)) return "ended";
            if (!limits.containsKey(peer) && limits.size() >= 128) return "busy";
            Rate rate = limits.computeIfAbsent(peer, k -> new Rate());
            if (rate.posts == 0 || time - rate.since >= 10000) {
                rate.since = time;
                rate.joins = rate.posts = 0;
            }
            if (++rate.posts > 40) return "busy";
            String[] fields = body.split("[|]", -1);
            if (fields.length == 3 && fields[0].equals("join")) {
                if (++rate.joins > 4) return "busy";
                if (!pin.equals(fields[1])) return "pin";
                String name = fields[2].trim();
                if (!name.matches("[\\p{L}\\p{N} ._-]{1,16}")) return "name";
                if (guests.size() >= 8) return "full";
                byte[] nonce = new byte[18];
                random.nextBytes(nonce);
                String token = Base64.getUrlEncoder().withoutPadding().encodeToString(nonce);
                Guest g = new Guest(peer, name, ++serial, time);
                guests.put(token, g);
                members();
                return "ok|" + token + "|" + g.id;
            }
            if (fields.length < 2) return "invalid";
            Guest guest = guests.get(fields[1]);
            if (guest == null || !guest.peer.equals(peer)) return "ended";
            if (fields.length == 2 && fields[0].equals("leave")) {
                guests.remove(fields[1]);
                members();
                return "ended";
            }
            if (fields.length == 2 && fields[0].equals("poll")) {
                guest.lastSeen = time;
                return guest.approved ? state : "wait";
            }
            if (fields.length != 5 || !fields[0].equals("do")
                    || !fields[2].matches("[1-9][0-9]{0,8}")
                    || !fields[3].matches("add|remove|up|down|view")
                    || !fields[4].matches("[0-9]{1,3}")) return "invalid";
            if (!guest.approved) return "wait";
            if (time - guest.lastAction < 600) return "busy";
            guest.lastSeen = guest.lastAction = time;
            sink.send("action|" + guest.id + "|" + fields[2] + "|" + fields[3] + "|" + fields[4]);
            return "sent";
        }

        // One short request per connection. Reject duplicate, ambiguous and
        // cross-origin requests. A QR fragment never appears in the request URL.
        void handle(InputStream in, OutputStream out, String peer, long time) throws IOException {
            byte[] header = new byte[8192];
            int n = 0;
            while (true) {
                int next = in.read();
                if (next < 0 || n == header.length || now() - time > 5000) return;
                header[n++] = (byte) next;
                if (n >= 4 && header[n-4] == 13 && header[n-3] == 10 &&
                        header[n-2] == 13 && header[n-1] == 10) break;
            }
            String[] lines = new String(header, 0, n, StandardCharsets.US_ASCII).split("\r\n");
            boolean page = lines[0].equals("GET / HTTP/1.1");
            Map<String, String> fields = new HashMap<>();
            for (int i = 1; i < lines.length; i++) {
                int colon = lines[i].indexOf(':');
                if (colon < 1) return;
                String name = lines[i].substring(0, colon).toLowerCase(Locale.ROOT);
                if (fields.put(name, lines[i].substring(colon+1).trim()) != null) return;
            }
            String status = "403 Forbidden", result = "denied";
            if (authority.equals(fields.get("host")) && !fields.containsKey("transfer-encoding")) {
                if (page) {
                    result = html;
                    status = "200 OK";
                } else if (lines[0].equals("POST / HTTP/1.1")
                        && ("http://" + authority).equals(fields.get("origin"))
                        && "1".equals(fields.get("x-board-room"))) {
                    String length = fields.get("content-length");
                    if (length == null || !length.matches("[1-9][0-9]{0,2}")) return;
                    byte[] bytes = new byte[Integer.parseInt(length)];
                    if (bytes.length > 256) return;
                    for (int i = 0; i < bytes.length;) {
                        int read = in.read(bytes, i, bytes.length - i);
                        if (read < 1 || now() - time > 5000) return;
                        i += read;
                    }
                    result = process(peer, new String(bytes, StandardCharsets.UTF_8), now());
                    status = "200 OK";
                }
            }
            byte[] data = result.getBytes(StandardCharsets.UTF_8);
            String response = "HTTP/1.1 " + status + "\r\nConnection: close\r\nCache-Control: no-store\r\n"
                    + "X-Content-Type-Options: nosniff\r\nReferrer-Policy: same-origin\r\n"
                    + "Content-Security-Policy: default-src 'none'; connect-src 'self'; "
                    + "script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; "
                    + "base-uri 'none'; form-action 'none'\r\n"
                    + "Content-Type: " + (page ? "text/html" : "text/plain") + "; charset=utf-8\r\n"
                    + "Content-Length: " + data.length + "\r\n\r\n";
            out.write(response.getBytes(StandardCharsets.US_ASCII));
            out.write(data);
            out.flush();
        }
    }
}
