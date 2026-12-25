package cn.climbingboard;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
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
    private static final String SUFFIX = "(?:\\s*#([a-z0-9][a-z0-9-]{0,31}))?(?:@\\d{1,3})?";
    private static final Pattern WALL = Pattern.compile(
            "(?i)(kilter|tension)[ -]*board(?:[ -]?[12])?" + SUFFIX);
    private static final Pattern SHORT = Pattern.compile("(?i)(kilter|tension)" + SUFFIX);
    private static final Pattern MOON = Pattern.compile(
            "(?i)moon[ -]*board(?:[ -]+(?:mini|standard|pro|[a-z]))?"
            + "(?:[ #_-]*([a-f\\d]{12}|\\d{4,11})|#([a-z\\d-]{1,32}))?(?:@\\d{1,3})?");
    private static final Pattern OTHER_BOARD = Pattern.compile(
            "(?i)^(?:grasshopper|decoy|so[ -]*ill|touchstone|woods)(?:[ -]*board|\\b)");
    private static final Pattern UNSAFE = Pattern.compile("[\\p{Cntrl}\\p{Cf}\\p{Zl}\\p{Zp}<>]");

    final String name;
    final String brand;
    final String serial;

    private BoardMatcher(String name, String brand, String serial) {
        this.name = name;
        this.brand = brand;
        this.serial = serial == null ? "" : serial;
    }

    /** A generic Nordic UART or RedBear service by itself is insufficient. */
    static BoardMatcher identify(String advertisedName, boolean advertisesAurora) {
        String name = advertisedName == null ? "" : advertisedName.trim();
        if (name.length() > 128 || UNSAFE.matcher(name).find() || OTHER_BOARD.matcher(name).find()) {
            return null;
        }
        Matcher moon = MOON.matcher(name);
        if (moon.matches()) {
            if (advertisesAurora) return null;  // Conflicting identities
            return new BoardMatcher(name, "moon", moon.group(1) != null ? moon.group(1) : moon.group(2));
        }
        Matcher wall = WALL.matcher(name);
        if (!wall.matches()) {
            if (!advertisesAurora) return null;
            wall = SHORT.matcher(name);
            if (!wall.matches()) return new BoardMatcher(name, "aurora", "");
        }
        return new BoardMatcher(name, wall.group(1).toLowerCase(Locale.ROOT), wall.group(2));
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
