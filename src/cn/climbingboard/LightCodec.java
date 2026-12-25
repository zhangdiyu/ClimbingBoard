/*
 * Java adaptation of the public Boardsesh protocol codecs (Apache License 2.0).
 * https://github.com/boardsesh/boardsesh/tree/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/shared
 * See aurora-ble-protocol, kilter-ble-protocol, moonboard-ble-protocol and
 * packages/board-constants/src/hold-states.ts. Changes: explicit physical addresses,
 * fixed per-brand role palettes, strict validation and no clear/configuration commands.
 */
package cn.climbingboard;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Converts a complete route to controller bytes. No radio or Android dependencies. */
final class LightCodec {
    private LightCodec() {}

    static final int MAX_LIGHTS = 1024;
    private static final double[] SCALES = {1, .8, .6, .4, .2, .1, .05};

    static final class Light {
        final int led;
        final String role;

        Light(int led, String role) {
            this.led = led;
            this.role = role;
        }
    }

    static void checkTarget(String connected, BoardMatcher board, String requested, String brand) {
        if (connected == null || connected.isEmpty() || !connected.equals(requested) || board == null)
            throw new IllegalArgumentException("请先连接当前选择的训练板");
        if (!board.brand.equals(brand))
            throw new IllegalArgumentException("线路和已连接训练板的品牌不一致，请重新选板");
        if (!"kilter".equals(brand) && !"tension".equals(brand) && !"moon".equals(brand))
            throw new IllegalArgumentException("无法确认灯控品牌，请使用官方应用");
        if ("moon".equals(brand) && board.name.toLowerCase(Locale.ROOT).contains("pro"))
            throw new IllegalArgumentException("MoonBoard Pro 请使用官方应用连接");
    }

    /** rows is specific to MoonBoard. Every index is already a physical, zero-based address. */
    static byte[] encode(BoardMatcher board, List<Light> lights, int rows) {
        if (lights == null || lights.isEmpty() || lights.size() > MAX_LIGHTS)
            throw new IllegalArgumentException("请检查线路的岩点数量");
        boolean moon = "moon".equals(board.brand);
        boolean kilter = "kilter".equals(board.brand);
        if (!moon && !kilter && !"tension".equals(board.brand))
            throw new IllegalArgumentException("没有可用的灯控协议");
        if (moon && (rows != 12 && rows != 18))
            throw new IllegalArgumentException("MoonBoard 需要选择标准板或 Mini");
        if (moon && rows != 12 && board.name.toLowerCase(Locale.ROOT).contains("mini"))
            throw new IllegalArgumentException("已连接 Mini，请选择 12 行的布局");
        String name = board.name;
        int suffix = name.lastIndexOf('@');
        int api = suffix < 0 ? 2 : Integer.parseInt(name.substring(suffix + 1));
        boolean v3 = api >= 3;
        int max = moon ? 11 * rows - 1 : (v3 ? 65535 : 1023);
        Set<Integer> used = new HashSet<>();
        for (Light item : lights) {
            if (item == null || item.led < 0 || item.led > max)
                throw new IllegalArgumentException("岩点超出当前灯控范围，请核对布局");
            if (!used.add(item.led)) throw new IllegalArgumentException("线路包含重复灯位，请核对岩点");
            if (!"start".equals(item.role) && !"hand".equals(item.role) && !"finish".equals(item.role)
                    && !"foot".equals(item.role)) throw new IllegalArgumentException("无法识别岩点类型");
        }
        if (moon) {
            StringBuilder packet = new StringBuilder("l#");
            for (Light item : lights) {
                if ("foot".equals(item.role)) throw new IllegalArgumentException("MoonBoard 不支持单独的脚点");
                if (packet.length() > 2) packet.append(',');
                packet.append("start".equals(item.role) ? 'S' : "finish".equals(item.role) ? 'E' : 'P');
                packet.append(item.led);
            }
            return packet.append('#').toString().getBytes(StandardCharsets.US_ASCII);
        }
        return aurora(lights, v3, kilter);
    }

    private static int rgb(boolean kilter, String role) {
        if ("start".equals(role)) return 0x00ff00;
        if ("hand".equals(role)) return kilter ? 0x00ffff : 0x0000ff;
        if ("finish".equals(role)) return kilter ? 0xff00ff : 0xff0000;
        return kilter ? 0xffaa00 : 0xff00ff;
    }

    /** The v2 budget counts powered diodes, not distinct LED addresses. */
    private static double brightness(List<Light> lights, boolean kilter) {
        for (double factor : SCALES) {
            double watts = 0;
            for (Light light : lights) {
                int color = rgb(kilter, light.role);
                int channels = v2(color >> 16, factor) + v2(color >> 8, factor) + v2(color, factor);
                watts += channels / 30.0;
            }
            if (watts * (kilter ? 2 : 1) <= 18.0) return factor;
        }
        return 0;
    }

    private static int v2(int channel, double factor) {
        return ((int) ((channel & 255) * factor)) >> 6;
    }

    private static byte[] aurora(List<Light> lights, boolean v3, boolean kilter) {
        int width = v3 ? 3 : 2;
        int perFrame = 254 / width;  // leave room for the command in the 255-byte body
        double factor = v3 ? 1 : brightness(lights, kilter);
        ByteArrayOutputStream packet = new ByteArrayOutputStream();
        boolean visible = false;
        for (int start = 0; start < lights.size(); start += perFrame) {
            int end = Math.min(start + perFrame, lights.size());
            boolean first = start == 0, last = end == lights.size();
            int command = (v3 ? 'Q' : 'M') + (first ? 1 : 0) + (last ? 2 : 0);
            byte[] body = new byte[1 + (end - start) * width];
            body[0] = (byte) command;
            int pos = 1;
            for (int i = start; i < end; i++) {
                Light item = lights.get(i);
                int c = rgb(kilter, item.role);
                int r = c >> 16, g = (c >> 8) & 255, b = c & 255;
                body[pos++] = (byte) item.led;
                if (v3) {
                    body[pos++] = (byte) (item.led >> 8);
                    int color = (r & 0xe0) | ((g >> 5) << 2) | (b >> 6);
                    visible |= color != 0;
                    body[pos++] = (byte) color;
                } else {
                    int color = (v2(r, factor) << 6) | (v2(g, factor) << 4) | (v2(b, factor) << 2);
                    visible |= color != 0;
                    body[pos++] = (byte) (color | (item.led >> 8));
                }
            }
            int sum = 0;
            for (byte value : body) sum += value & 255;
            packet.write(1);
            packet.write(body.length);
            packet.write(~sum);
            packet.write(2);
            packet.write(body, 0, body.length);
            packet.write(3);
        }
        if (!visible) throw new IllegalArgumentException("岩点过多，超出灯控功率范围，请减少点数");
        return packet.toByteArray();
    }
}
