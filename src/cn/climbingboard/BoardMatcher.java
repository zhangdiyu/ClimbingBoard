package cn.climbingboard;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Pure Java rules for advertising names and compatible LED control endpoints.
 * Reference examples: github.com/boardsesh/boardsesh, packages/shared/{aurora,
 * moonboard}-ble-protocol and packages/mobile/src/lib/ble/quickstart-scan-device.
 * Advertised names are hints, never evidence of a physical layout or angle.
 */
final class BoardMatcher {
    static final UUID AURORA = UUID.fromString("4488b571-7806-4df6-bcff-a2897e4953ff");
    static final UUID UART = UUID.fromString("6e400001-b5a3-f393-e0a9-e50e24dcca9e");
    static final UUID UART_RX = UUID.fromString("6e400002-b5a3-f393-e0a9-e50e24dcca9e");
    static final UUID REDBEAR = UUID.fromString("713d0000-503e-4c75-ba94-3148f18d941e");
    static final UUID REDBEAR_RX = UUID.fromString("713d0003-503e-4c75-ba94-3148f18d941e");

    // @N is the controller protocol level, not the board generation.
    private static final Pattern PARTS = Pattern.compile(
            "(?i)([^#@]+?)(?: *#([a-z0-9][a-z0-9-]{0,31}))?(?:@\\d{1,3})?");
    private static final Pattern MOON = Pattern.compile(
            "(?:(mini|standard|masters) )?moon ?board ?(mini|standard|masters|pro|[a-z](?= |$))?"
            + " ?(?:(2016|2017|2019|2020|2024|2025) )?([a-f0-9]{12}|[0-9]{4,11})?");
    private static final Pattern WALL = Pattern.compile(
            "(?:(kilter|tension)( ?board)?|tb([12])) ?(.*)");
    private static final String SIZE = "([0-9]{1,2}) ?(?:['′]|ft)? ?[x×] ?([0-9]{1,2}) ?(?:['′]|ft)?";
    private static final Pattern DIMENSION = Pattern.compile(" ?" + SIZE + "$");
    // Some wall names put the dimensions before the layout description.
    // Reorder only these exact labels, then apply the usual brand/size rules.
    private static final Pattern SIZE_FIRST = Pattern.compile(
            "(?:(tb[12]|[12]) )?" + SIZE
            + " (mirror|spray|original|full wall|home ?wall(?: full ride)?|full ride)");
    private static final Pattern TENSION = Pattern.compile(
            "(?:(?:tb)?([12]))? ?(mirror|spray|original|full wall)?");
    private static final Pattern OTHER_BOARD = Pattern.compile(
            "(?i)^(?:grasshopper|decoy|so[ -]*ill|touchstone|woods)(?:[ -]*board|\\b)");
    private static final Pattern UNSAFE = Pattern.compile("[\\p{Cntrl}\\p{Cf}\\p{Zl}\\p{Zp}<>]");

    final String name;
    final String brand;
    final String serial;

    // IDs from assets/catalog.js. An empty list means no layout hint.
    final List<String> layouts;

    private BoardMatcher(String name, String brand, String serial, String... layouts) {
        this.name = name;
        this.brand = brand;
        this.serial = serial == null ? "" : serial;
        this.layouts = Arrays.asList(layouts);
    }

    /** A generic Nordic UART or RedBear service by itself is insufficient. */
    static BoardMatcher identify(String advertisedName, boolean advertisesAurora) {
        String name = advertisedName == null ? "" : advertisedName.trim();
        if (name.length() > 128 || UNSAFE.matcher(name).find() || OTHER_BOARD.matcher(name).find()) {
            return null;
        }
        Matcher parts = PARTS.matcher(name);
        if (parts.matches()) {
            // Strip the serial and protocol suffix before interpreting model tokens.
            String label = parts.group(1).toLowerCase(Locale.ROOT).replaceAll("[ _-]+", " ").trim();
            String serial = parts.group(2);
            Matcher moon = MOON.matcher(label);
            if (moon.matches()) return advertisesAurora ? null : moon(name, serial, moon);
            Matcher wall = WALL.matcher(label);
            if (wall.matches()) return wall(name, serial, wall, advertisesAurora);
        }
        return advertisesAurora ? new BoardMatcher(name, "aurora", "") : null;
    }

    private static BoardMatcher moon(String name, String serial, Matcher match) {
        if (match.group(1) != null && match.group(2) != null) return null;
        String type = match.group(1) != null ? match.group(1) : match.group(2);
        String year = match.group(3);
        String number = match.group(4);
        if (year == null && number != null && number.matches("2016|2017|2019|2020|2024|2025")) {
            year = number;
        } else if (number != null) {
            if (serial != null) return null;
            serial = number;
        }
        boolean mini = "mini".equals(type);
        boolean masters = "masters".equals(type);
        if (year != null) {
            boolean shortWall = "2020".equals(year) || "2025".equals(year);
            if ("pro".equals(type) || (mini && !shortWall) || ("standard".equals(type) && shortWall)
                    || (masters && !"2017".equals(year) && !"2019".equals(year))) return null;
            return new BoardMatcher(name, "moon", serial, (shortWall ? "mm" : "m") + year.substring(2));
        }
        if (mini) return new BoardMatcher(name, "moon", serial, "mm20", "mm25");
        if (masters) return new BoardMatcher(name, "moon", serial, "m17", "m19");
        if ("standard".equals(type))
            return new BoardMatcher(name, "moon", serial, "m16", "m17", "m19", "m24");
        // Pro remains visible for identification. LightCodec rejects Pro writes.
        return new BoardMatcher(name, "moon", serial);
    }

    private static BoardMatcher wall(String name, String serial, Matcher wall, boolean aurora) {
        String label = wall.group(4);
        Matcher reversed = SIZE_FIRST.matcher(label);
        if (reversed.matches()) {
            label = (reversed.group(1) == null ? "" : reversed.group(1) + " ")
                    + reversed.group(4) + " " + reversed.group(2) + "x" + reversed.group(3);
        }
        String size = "";
        Matcher dimensions = DIMENSION.matcher(label);
        if (dimensions.find()) {
            size = dimensions.group(1) + "x" + dimensions.group(2);
            label = label.substring(0, dimensions.start()).trim();
        }
        // A short alias such as TB2 can be unrelated hardware. Require a second signal.
        if (!aurora && wall.group(2) == null && label.isEmpty() && size.isEmpty()) return null;
        if ("kilter".equals(wall.group(1))) {
            if (label.isEmpty() || "1".equals(label) || "2".equals(label)) {
                if (size.isEmpty()) return new BoardMatcher(name, "kilter", serial);
            } else if (label.matches("home ?wall(?: full ride)?|full ride")) {
                return size.isEmpty() || "10x12".equals(size)
                        ? new BoardMatcher(name, "kilter", serial, "kh") : null;
            } else if (!"original".equals(label)) return null;
            switch (size) {
                case "": return new BoardMatcher(name, "kilter", serial, "ko", "k16", "k8", "k14");
                case "12x12": return new BoardMatcher(name, "kilter", serial, "ko");
                case "16x12": return new BoardMatcher(name, "kilter", serial, "k16");
                case "8x12": return new BoardMatcher(name, "kilter", serial, "k8");
                case "12x14": return new BoardMatcher(name, "kilter", serial, "k14");
                case "10x12": return label.isEmpty() ? new BoardMatcher(name, "kilter", serial, "kh") : null;
                default: return null;
            }
        }
        Matcher info = TENSION.matcher(label);
        if (!info.matches() || (wall.group(3) != null && info.group(1) != null)) return null;
        String version = wall.group(3) == null ? info.group(1) : wall.group(3);
        String type = info.group(2);
        boolean mirror = "mirror".equals(type);
        boolean spray = "spray".equals(type);
        if ("1".equals(version) || "original".equals(type) || "full wall".equals(type)) {
            if ("2".equals(version) || mirror || spray || (!size.isEmpty() && !"8x12".equals(size))) return null;
            return new BoardMatcher(name, "tension", serial, "t1");
        }
        switch (size) {
            case "":
                if (mirror) return new BoardMatcher(name, "tension", serial, "tm", "tm8", "tm16");
                if (spray) return new BoardMatcher(name, "tension", serial, "ts", "ts16");
                if (version == null) return new BoardMatcher(name, "tension", serial);
                return new BoardMatcher(name, "tension", serial, "tm", "ts", "tm8", "tm16", "ts16");
            case "8x12":
                if (spray) return null;
                if (!mirror && version == null) return new BoardMatcher(name, "tension", serial, "t1", "tm8");
                return new BoardMatcher(name, "tension", serial, "tm8");
            case "12x12":
            case "16x12":
                String suffix = "12x12".equals(size) ? "" : "16";
                if (mirror || spray) return new BoardMatcher(name, "tension", serial, (mirror ? "tm" : "ts") + suffix);
                return new BoardMatcher(name, "tension", serial, "tm" + suffix, "ts" + suffix);
            default: return null;
        }
    }

    private String protocolSuffix() {
        int i = name.lastIndexOf('@');
        return i < 0 ? "" : name.substring(i);
    }

    /**
     * Only compare packets for the same address in one scan. A controller can
     * alternate a full label with a short one. Never construct a new identity
     * from parts of different packets. A null result quarantines that address.
     */
    static BoardMatcher reconcile(BoardMatcher previous, BoardMatcher latest) {
        if ("aurora".equals(latest.brand)) {
            if ("moon".equals(previous.brand)) return null;
            return "aurora".equals(previous.brand) ? latest : previous;
        }
        if ("aurora".equals(previous.brand)) return "moon".equals(latest.brand) ? null : latest;
        if (!previous.brand.equals(latest.brand)) return null;
        if (previous.name.equals(latest.name)) return latest;
        if (!previous.serial.equals(latest.serial) || !previous.protocolSuffix().equals(latest.protocolSuffix()))
            return null;
        if ("moon".equals(latest.brand) && previous.name.toLowerCase(Locale.ROOT).contains("pro")
                != latest.name.toLowerCase(Locale.ROOT).contains("pro")) return null;
        if (previous.layouts.equals(latest.layouts)) return latest;
        if (latest.serial.isEmpty()) return null;
        if (latest.layouts.isEmpty() || latest.layouts.containsAll(previous.layouts) && !previous.layouts.isEmpty())
            return previous;
        if (previous.layouts.isEmpty() || previous.layouts.containsAll(latest.layouts)) return latest;
        return null;
    }

    boolean supportsRows(int rows) {
        return !"moon".equals(brand) || layouts.isEmpty() || rows == (layouts.get(0).startsWith("mm") ? 12 : 18);
    }

    static boolean compatible(String brand, UUID service, UUID characteristic, boolean writable) {
        if (!writable) return false;
        if (REDBEAR.equals(service) && REDBEAR_RX.equals(characteristic)) return "moon".equals(brand);
        if (!UART.equals(service) || !UART_RX.equals(characteristic)) return false;
        return "moon".equals(brand) || "kilter".equals(brand) || "tension".equals(brand)
                || "aurora".equals(brand);
    }

    /** Pseudonym local to this installation. Never expose an address to the web view. */
    static String privateId(String localKey, String address) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(localKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(address.toUpperCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
            StringBuilder id = new StringBuilder(32);
            for (int i = 0; i < 16; i++) {
                id.append(Character.forDigit((digest[i] >>> 4) & 15, 16));
                id.append(Character.forDigit(digest[i] & 15, 16));
            }
            return id.toString();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("无法生成本机设备标识", e);
        }
    }
}
