package cn.climbingboard;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Queue;

/** Offline protocol vectors and deterministic GATT transport, with no radio I/O. */
public final class LightTest {
    private static final BoardMatcher KILTER = BoardMatcher.identify("Kilter Board#751737@3", true);
    private static final BoardMatcher TENSION = BoardMatcher.identify("Tension Board#480221@2", true);
    private static final BoardMatcher MOON = BoardMatcher.identify("MoonBoard A", false);
    private static final BoardMatcher BARE = BoardMatcher.identify("Kilter Board", false);
    private static int checks;

    private static void check(boolean result, String reason) {
        if (!result) throw new AssertionError(reason);
        checks++;
    }

    private static void rejected(Runnable operation) {
        try {
            operation.run();
        } catch (IllegalArgumentException expected) {
            check(expected.getMessage() != null, "missing rejection reason");
            return;
        }
        throw new AssertionError("Invalid command accepted");
    }

    private static LightCodec.Light hold(int led, String role) {
        return new LightCodec.Light(led, role);
    }

    private static List<LightCodec.Light> series(int n, String role) {
        List<LightCodec.Light> list = new ArrayList<>();
        for (int i = 0; i < n; i++) list.add(hold(i, role));
        return list;
    }

    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(String.format("%02x", b & 255));
        return out.toString();
    }

    private static void vectors() {
        // Boardsesh Aurora and MoonBoard codec example vectors (Apache-2.0).
        byte[] green = LightCodec.encode(KILTER, series(1, "start"), 0);
        check((green[7] & 255) == 28 && green[5] == 0, "address zero must survive");
        check(hex(LightCodec.encode(KILTER, Collections.singletonList(hold(42, "start")), 0))
                .equals("01046502542a001c03"), "single green v3");
        check(hex(LightCodec.encode(TENSION, Arrays.asList(hold(10, "start"), hold(256, "hand"),
                hold(500, "finish")), 0)).equals("0107b302500a30000df4c103"), "Tension v2");
        check(hex(LightCodec.encode(KILTER, Arrays.asList(hold(68, "finish"), hold(476, "finish"),
                hold(0, "foot"), hold(33, "foot")), 0)).equals("010dbb02544400e3dc01e30000f42100f403"),
                "Kilter Original 12x12");
        check(new String(LightCodec.encode(MOON, Arrays.asList(hold(0, "start"), hold(35, "hand"),
                hold(197, "finish")), 18), StandardCharsets.US_ASCII).equals("l#S0,P35,E197#"), "Moon standard");
        check(new String(LightCodec.encode(MOON, Arrays.asList(hold(0, "start"), hold(23, "hand"),
                hold(131, "finish")), 12), StandardCharsets.US_ASCII).equals("l#S0,P23,E131#"), "Moon mini");
        check((LightCodec.encode(KILTER, series(1, "hand"), 0)[7] & 255) == 31, "Kilter cyan");
        check((LightCodec.encode(TENSION, series(1, "foot"), 0)[6] & 255) == 204, "Tension magenta");
        check(LightCodec.encode(BARE, series(1, "start"), 0)[4] == 'P', "no API uses v2");
        check(LightCodec.encode(BARE, series(100, "start"), 0)[6] == 32, "two-LED power budget");
        check(LightCodec.encode(TENSION, series(100, "start"), 0)[6] == 48, "one-LED power budget");
        check((LightCodec.encode(TENSION, Arrays.asList(hold(1023, "hand")), 0)[6] & 3) == 3, "v2 high bits");
        check(LightCodec.encode(KILTER, Arrays.asList(hold(65535, "hand")), 0)[6] == -1, "v3 high bits");
        checkFrames(KILTER, 84, "T");
        checkFrames(KILTER, 85, "RS");
        checkFrames(KILTER, 170, "RQS");
        checkFrames(TENSION, 127, "P");
        checkFrames(TENSION, 128, "NO");
        checkFrames(TENSION, 255, "NMO");
    }

    private static void checkFrames(BoardMatcher board, int n, String commands) {
        byte[] packet = LightCodec.encode(board, series(n, "start"), 0);
        int offset = 0;
        for (char command : commands.toCharArray()) {
            int length = packet[offset + 1] & 255;
            check(packet[offset] == 1 && packet[offset + 3] == 2 && packet[offset + length + 4] == 3,
                    "framing " + command);
            check(packet[offset + 4] == command, "command " + command);
            check((length - 1) % (board == KILTER ? 3 : 2) == 0, "record boundary");
            int sum = packet[offset + 2] & 255;
            for (int i = 0; i < length; i++) sum += packet[offset + 4 + i] & 255;
            check((sum & 255) == 255, "checksum");
            offset += length + 5;
        }
        check(offset == packet.length, "no trailing data");
    }

    private static void validation() {
        LightCodec.checkTarget("d", MOON, "d", "moon");
        rejected(() -> LightCodec.checkTarget(null, MOON, "d", "moon"));
        rejected(() -> LightCodec.checkTarget("d", MOON, "other", "moon"));
        rejected(() -> LightCodec.checkTarget("d", KILTER, "d", "tension"));
        rejected(() -> LightCodec.checkTarget("d", BoardMatcher.identify("Unknown", true), "d", "aurora"));
        rejected(() -> LightCodec.checkTarget("d", BoardMatcher.identify("MoonBoard Pro", false), "d", "moon"));
        rejected(() -> LightCodec.encode(BoardMatcher.identify("MoonBoard Mini", false), series(1, "hand"), 18));
        rejected(() -> LightCodec.encode(MOON, series(1, "foot"), 18));
        rejected(() -> LightCodec.encode(MOON, series(1, "hand"), 13));
        rejected(() -> LightCodec.encode(MOON, Arrays.asList(hold(198, "hand")), 18));
        rejected(() -> LightCodec.encode(MOON, Arrays.asList(hold(132, "hand")), 12));
        rejected(() -> LightCodec.encode(KILTER, series(0, "start"), 0));
        rejected(() -> LightCodec.encode(KILTER, series(1, "clear"), 0));
        rejected(() -> LightCodec.encode(KILTER, Arrays.asList(hold(-1, "hand")), 0));
        rejected(() -> LightCodec.encode(KILTER, Arrays.asList(hold(65536, "hand")), 0));
        rejected(() -> LightCodec.encode(BARE, Arrays.asList(hold(1024, "start")), 0));
        rejected(() -> LightCodec.encode(TENSION, Arrays.asList(hold(7, "start"), hold(7, "finish")), 0));
        rejected(() -> LightCodec.encode(BARE, series(500, "hand"), 0)); // Would scale to all dark.
        rejected(() -> LightCodec.encode(KILTER, series(1025, "hand"), 0));
        rejected(() -> new LightTransfer(new Fake(), BARE, new byte[1], false, true));
        rejected(() -> new LightTransfer(new Fake(), MOON, new byte[1], false, false));
    }

    private static final class Fake implements LightTransfer.Transport {
        final List<byte[]> writes = new ArrayList<>();
        final List<Boolean> ack = new ArrayList<>();
        final Map<Runnable, Long> tasks = new HashMap<>();
        final Queue<LightTransfer.Result> outcomes = new ArrayDeque<>();
        int finished;
        String error;

        @Override public LightTransfer.Result write(byte[] chunk, boolean acknowledged) {
            writes.add(chunk);
            ack.add(acknowledged);
            return outcomes.isEmpty() ? LightTransfer.Result.QUEUED : outcomes.remove();
        }
        @Override public void later(Runnable cb, long ms) { tasks.put(cb, ms); }
        @Override public void remove(Runnable cb) { tasks.remove(cb); }
        @Override public void finished(String reason) { finished++; error = reason; }
        void fire(long ms) {
            Runnable task = null;
            for (Map.Entry<Runnable, Long> entry : tasks.entrySet()) {
                if (entry.getValue() == ms) task = entry.getKey();
            }
            check(task != null, "missing scheduled action at " + ms);
            tasks.remove(task);
            task.run();
        }
    }

    private static void send(BoardMatcher board, boolean noResponse, boolean expectedAck, int delay) {
        Fake fake = new Fake();
        byte[] packet = LightCodec.encode(board, series(16, "hand"), 18);
        byte[] before = packet.clone();
        LightTransfer tx = new LightTransfer(fake, board, packet, true, noResponse);
        packet[0] = 0;
        tx.start();
        tx.start();
        ByteArrayOutputStream received = new ByteArrayOutputStream();
        for (int i = 0; i * 20 < packet.length; i++) {
            if (i > 0) fake.fire(delay);
            check(fake.writes.size() == i + 1 && fake.finished == 0, "one outstanding write");
            byte[] chunk = fake.writes.get(i);
            check(chunk.length == Math.min(20, packet.length - 20 * i), "ATT payload");
            check(fake.ack.get(i) == expectedAck, "write mode");
            received.write(chunk, 0, chunk.length);
            tx.completed(true, false);
            tx.completed(true, false); // Duplicate callback must not drain the next chunk.
        }
        check(fake.finished == 1 && fake.error == null && fake.tasks.isEmpty(), "single completion");
        check(Arrays.equals(before, received.toByteArray()), "packet preserved");
    }

    private static void transfers() {
        send(KILTER, true, false, 5);
        send(TENSION, true, false, 5);
        send(BARE, true, true, 100);
        send(MOON, true, false, 5);
        send(MOON, false, true, 5);
        Fake busy = new Fake();
        busy.outcomes.add(LightTransfer.Result.BUSY);
        busy.outcomes.add(LightTransfer.Result.BUSY);
        LightTransfer tx = new LightTransfer(busy, TENSION, new byte[8], true, true);
        tx.start();
        busy.fire(40);
        busy.fire(80);
        tx.completed(true, false);
        check(busy.finished == 1 && busy.error == null && busy.writes.size() == 3, "busy retry");

        Fake exhausted = new Fake();
        for (int i = 0; i < 5; i++) exhausted.outcomes.add(LightTransfer.Result.BUSY);
        tx = new LightTransfer(exhausted, KILTER, new byte[8], true, true);
        tx.start();
        exhausted.fire(40);
        exhausted.fire(80);
        check(exhausted.finished == 1 && exhausted.error != null && exhausted.writes.size() == 3
                && exhausted.tasks.isEmpty(), "bounded busy retries");

        Fake denied = new Fake();
        tx = new LightTransfer(denied, KILTER, new byte[8], true, true);
        tx.start();
        tx.completed(false, false);
        check(denied.finished == 1 && denied.error != null && denied.tasks.isEmpty(),
                "no retry after ambiguous write failure");

        Fake unsupported = new Fake();
        tx = new LightTransfer(unsupported, KILTER, new byte[30], true, true);
        tx.start();
        tx.completed(false, true);
        unsupported.fire(5);
        tx.completed(true, false);
        unsupported.fire(5);
        tx.completed(true, false);
        check(unsupported.ack.equals(Arrays.asList(false, true, true)), "unsupported first mode fallback");
        check(unsupported.finished == 1 && unsupported.error == null, "fallback success");

        Fake refused = new Fake();
        refused.outcomes.add(LightTransfer.Result.UNSUPPORTED);
        refused.outcomes.add(LightTransfer.Result.UNSUPPORTED);
        tx = new LightTransfer(refused, TENSION, new byte[9], true, true);
        tx.start();
        refused.fire(5);
        check(refused.ack.equals(Arrays.asList(false, true)) && refused.finished == 1
                && refused.error != null && refused.tasks.isEmpty(), "only one mode switch");

        Fake partial = new Fake();
        tx = new LightTransfer(partial, KILTER, new byte[24], true, true);
        tx.start();
        tx.completed(true, false);
        partial.fire(5);
        tx.completed(false, true);
        check(partial.finished == 1 && partial.error != null && partial.tasks.isEmpty(), "no partial replay");

        for (long deadline : new long[] {10_000, 30_000}) {
            Fake stalled = new Fake();
            tx = new LightTransfer(stalled, KILTER, new byte[21], true, true);
            tx.start();
            stalled.fire(deadline);
            tx.completed(true, false);
            check(stalled.finished == 1 && stalled.error != null && stalled.writes.size() == 1
                    && stalled.tasks.isEmpty(), "no replay on timeout");
        }
        Fake cancelled = new Fake();
        tx = new LightTransfer(cancelled, MOON, new byte[40], false, true);
        tx.start();
        tx.completed(true, false);
        tx.cancel();
        tx.completed(true, false);
        check(cancelled.writes.size() == 1 && cancelled.tasks.isEmpty() && cancelled.finished == 0,
                "disconnect cancels callbacks and pacing");
    }

    public static void main(String[] args) {
        vectors();
        validation();
        transfers();
        System.out.println("LightTest: " + checks + " checks passed.");
    }
}
