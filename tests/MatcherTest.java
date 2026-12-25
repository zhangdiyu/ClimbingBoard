package cn.climbingboard;

import java.util.UUID;
import java.util.Arrays;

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

    private static void verify(String label, String brand, String serial, String... layouts) {
        BoardMatcher m = BoardMatcher.identify(label, false);
        check(m != null && brand.equals(m.brand) && serial.equals(m.serial)
                && m.layouts.equals(Arrays.asList(layouts)), "Wrong layout for " + label);
    }

    public static void main(String[] args) {
        verify("MoonBoard Mini 2025","moon","","mm25");
        verify("MoonBoard Mini 2020","moon","","mm20");
        verify("MoonBoard Mini","moon","","mm20","mm25");
        verify("MoonBoard Masters 2017#2034","moon","2034","m17");
        verify("MoonBoard 2016","moon","","m16");
        verify("MoonBoard 2019","moon","","m19");
        verify("MoonBoard 2024","moon","","m24");
        verify("MoonBoard#2024","moon","2024");
        verify("Tension Board#480221@3","tension","480221");
        verify("Tension Board 2 Mirror#480221@3","tension","480221","tm","tm8","tm16");
        verify("Tension Board 2 Mirror 12x12","tension","","tm");
        verify("Tension Board 2 Spray 16x12","tension","","ts16");
        verify("Tension Board 2 Mirror 16x12","tension","","tm16");
        verify("Tension Board 2 Spray 12x12","tension","","ts");
        verify("Tension Board 2 Mirror 8x12","tension","","tm8");
        verify("Tension Board 1","tension","","t1");
        verify("Kilter Board#751737@3","kilter","751737");
        verify("Kilter Board 8x12#A-2@3","kilter","A-2","k8");
        verify("Kilter Board Original 12×12","kilter","","ko");
        verify("Kilter Board Original 16x12","kilter","","k16");
        verify("Kilter Board Original 12x14","kilter","","k14");
        verify("Kilter Board Homewall 10x12","kilter","","kh");
        verify("Kilter Board 10x12 Homewall Full Ride","kilter","","kh");
        verify("Kilter Board 12x12 Original#AB-2@3","kilter","AB-2","ko");
        verify("TB2 16×12 Spray","tension","","ts16");
        verify("Tension Board 2 12x12 Mirror","tension","","tm");
        verify("Tension Board 2 8' x 12' Mirror#480221@3","tension","480221","tm8");
        reject("Tension Board 1 12x12 Mirror",true);
        reject("TB2 8x12 Spray",true);
        reject("Kilter Board 10x12 Original",true);
        reject("Kilter Board 16x12 Homewall",true);
        reject("Kilter Board 12x12 Mirror",true);
        reject("Tension Board 2 16x12 Speaker",false);
        reject("Tension Board 2 12x12 Mirror 16x12",true);
        BoardMatcher full = BoardMatcher.identify("Tension Board 2 Mirror 12x12#480221@3",true);
        BoardMatcher group = BoardMatcher.identify("Tension Board 2 Mirror#480221@3",true);
        BoardMatcher basic = BoardMatcher.identify("Tension Board#480221@3",true);
        BoardMatcher unknown = BoardMatcher.identify(null,true);
        check(BoardMatcher.reconcile(full,basic)==full,"shorter name retains exact wall");
        check(BoardMatcher.reconcile(full,group)==full,"group retains exact wall");
        check(BoardMatcher.reconcile(group,full)==full,"exact wall refines group");
        check(BoardMatcher.reconcile(basic,full)==full,"exact wall refines brand");
        check(BoardMatcher.reconcile(full,unknown)==full,"unnamed Aurora after TB2");
        check(BoardMatcher.reconcile(unknown,full)==full,"unnamed Aurora before TB2");
        for(String conflict:new String[]{"Tension Board 2 Spray#480221@3","Tension Board 2 Mirror 8x12#480221@3",
                "Tension Board#480222@3","Tension Board#480221@2","Tension Board#480221",
                "Kilter Board#480221@3","MoonBoard#480221"}) {
            BoardMatcher other = BoardMatcher.identify(conflict,false);
            check(other!=null && BoardMatcher.reconcile(full,other)==null
                    && BoardMatcher.reconcile(other,full)==null,"conflict "+conflict);
        }
        check(BoardMatcher.reconcile(BoardMatcher.identify("MoonBoard",false),
                BoardMatcher.identify("MoonBoard Pro",false))==null,"Pro conflict");
        check(BoardMatcher.reconcile(BoardMatcher.identify("MoonBoard",false),
                BoardMatcher.identify("MoonBoard Mini",false))==null,"no cross-packet layout without serial");
        BoardMatcher mini=BoardMatcher.identify("MoonBoard Mini 2025",false);
        BoardMatcher standard=BoardMatcher.identify("MoonBoard Standard",false);
        check(mini.supportsRows(12)&&!mini.supportsRows(18),"mini row count");
        check(!standard.supportsRows(12)&&standard.supportsRows(18),"standard row count");
        reject("MoonBoard Mini 2019",false);
        reject("Tension Board 1 Spray",true);
        reject("Kilter Board Homewall 16x12",true);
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
