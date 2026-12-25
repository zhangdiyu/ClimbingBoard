package cn.climbingboard;

import java.util.UUID;

/** Offline regression cases, no Android device, Bluetooth or network required. */
public final class MatcherTest {
    private static int count;

    private static void check(boolean condition, String reason) {
        if (!condition) throw new AssertionError(reason);
        count++;
    }

    private static void match(String name, boolean aurora, String brand, String serial) {
        BoardMatcher found = BoardMatcher.identify(name, aurora);
        check(found != null && brand.equals(found.brand) && serial.equals(found.serial)
                && found.name.equals(name == null ? "" : name.trim()), "Expected " + brand + " for " + name);
    }

    private static void reject(String name, boolean aurora) {
        check(BoardMatcher.identify(name, aurora) == null, "Unexpected board " + name);
    }

    public static void main(String[] args) {
        match("Kilter Board#751737@3", true, "kilter", "751737");
        match("Tension Board#480221@3", false, "tension", "480221");
        match("Tension Board 2#A-123@2", true, "tension", "A-123");
        match("TENSIONBOARD2", false, "tension", "");
        match("  kilter-board@2  ", false, "kilter", "");
        match("Kilter Board", false, "kilter", "");
        match("Tension Board", false, "tension", "");
        match("Kilter", true, "kilter", "");
        match("Tension", true, "tension", "");
        match("MoonBoard", false, "moon", "");
        match("Moonboard A", false, "moon", "");
        match("MOON BOARD MINI", false, "moon", "");
        match("MoonBoard A#99000003", false, "moon", "99000003");
        match("MoonBoard-123456789012", false, "moon", "123456789012");
        match("MoonBoard Pro", false, "moon", "");
        match(null, true, "aurora", "");
        match("Club Wall #2", true, "aurora", "");
        for (String name : new String[] {null, "", "Kilter", "Tension", "Tensioner",
                "Kilterboard Speaker", "Kilter-anything", "Kilter Board Pro", "Printer #751737@3",
                "My MoonBoard Lights", "Moonboarding", "MoonBoard Speaker", "Woods Board 12x12",
                "Nordic UART", "Decoy", "TB2", "Kilter Board#@", "Tension Board#123@invalid"}) {
            reject(name, false);
        }
        for (String name : new String[] {"Grasshopper Board#1001@2", "Touchstone Board",
                "Decoy Board", "So iLL Board", "Woods Board", "MoonBoard", "<div>", "X\nY"}) {
            reject(name, true);
        }

        UUID uart = BoardMatcher.UART, rx = BoardMatcher.UART_RX;
        UUID old = BoardMatcher.REDBEAR, oldRx = BoardMatcher.REDBEAR_RX;
        for (String brand : new String[] {"tension", "moon", "kilter", "aurora"}) {
            check(BoardMatcher.compatible(brand, uart, rx, true), brand + " UART");
            check(!BoardMatcher.compatible(brand, uart, rx, false), brand + " read-only");
            check(!BoardMatcher.compatible(brand, uart, oldRx, true), brand + " wrong characteristic");
            check(!BoardMatcher.compatible(brand, old, rx, true), brand + " wrong service");
            check(BoardMatcher.compatible(brand, old, oldRx, true) == "moon".equals(brand), brand + " legacy");
        }
        check(!BoardMatcher.compatible("other", uart, rx, true), "unknown family");
        check(!BoardMatcher.compatible("moon", old, oldRx, false), "read-only legacy");
        String id = BoardMatcher.privateId("installation1", "aa:bb:cc:dd:ee:aa");
        check(id.matches("[0-9a-f]{32}"), "opaque id");
        check(id.equals(BoardMatcher.privateId("installation1", "AA:BB:CC:DD:EE:AA")), "same device");
        check(!id.equals(BoardMatcher.privateId("installation1", "AA:BB:CC:DD:EE:BB")), "same-name devices");
        check(!id.equals(BoardMatcher.privateId("installation2", "AA:BB:CC:DD:EE:AA")), "different install");
        System.out.println("MatcherTest: " + count + " checks passed.");
    }
}
