/*
 * Android-oriented adaptation of Boardsesh BLE transport (Apache License 2.0).
 * https://github.com/boardsesh/boardsesh/tree/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/shared
 * Changes: conservative 20-byte ATT payloads without MTU negotiation, one active
 * command, bounded Android busy handling and one deadline for the entire route.
 */
package cn.climbingboard;

import java.util.Arrays;

/** Serial state machine for a single, user-initiated light command. */
final class LightTransfer {
    enum Result { QUEUED, BUSY, UNSUPPORTED, FAILED }

    interface Transport {
        Result write(byte[] chunk, boolean acknowledged);
        void later(Runnable callback, long delayMs);
        void remove(Runnable callback);
        void finished(String error);
    }

    private final Transport transport;
    private final byte[] packet;
    private final boolean fallback;
    private final int delayMs;
    private boolean acknowledged;
    private int offset;
    private int retries;
    private boolean active, started, waiting;

    private final Runnable next = this::write;
    private final Runnable timeout = () -> finish("点灯发送超时，已断开连接，请确认墙面后再试");

    LightTransfer(Transport transport, BoardMatcher board, byte[] packet,
                  boolean canWrite, boolean canWriteWithoutResponse) {
        if (packet == null || packet.length == 0)
            throw new IllegalArgumentException("没有可用的线路数据");
        boolean aurora = !"moon".equals(board.brand);
        boolean bare = aurora && board.serial.isEmpty();
        if (!canWrite && (bare || !canWriteWithoutResponse))
            throw new IllegalArgumentException("此训练板的蓝牙写入方式不受支持，请使用官方应用");
        this.transport = transport;
        this.packet = packet.clone();
        this.acknowledged = bare || !canWriteWithoutResponse;
        this.fallback = aurora && canWrite && !acknowledged;
        this.delayMs = bare ? 100 : 5;
    }

    void start() {
        if (started) return;
        started = active = true;
        transport.later(frameTimeout, 30_000);
        write();
    }

    private final Runnable frameTimeout = () -> finish("整条线路发送超时，请核对墙面再重新连接");

    private void write() {
        if (!active || waiting) return;
        byte[] chunk = Arrays.copyOfRange(packet, offset, Math.min(packet.length, offset + 20));
        Result result;
        try {
            result = transport.write(chunk, acknowledged);
        } catch (SecurityException denied) {
            finish("蓝牙权限不足，已停止发送");
            return;
        } catch (RuntimeException error) {
            finish("蓝牙写入异常，已停止发送");
            return;
        }
        if (result == Result.QUEUED) {
            waiting = true;
            transport.later(timeout, 10_000);
        } else if (result == Result.BUSY && retries < 2) {
            // Only the *local*, synchronous Android rejection guarantees no enqueue.
            transport.later(next, 40L << retries++);
        } else if (result == Result.UNSUPPORTED) {
            unsupported();
        } else {
            finish("蓝牙未接受点灯指令，请重新连接");
        }
    }

    /** Called on the same thread as start, only for the current GATT and characteristic. */
    void completed(boolean success, boolean unsupportedMode) {
        if (!active || !waiting) return;
        waiting = false;
        transport.remove(timeout);
        if (!success) {
            if (unsupportedMode) unsupported();
            else finish("点灯发送中断，已断开连接，请核对墙面再试");
            return;
        }
        offset += 20;
        retries = 0;
        if (offset >= packet.length) finish(null);
        else transport.later(next, delayMs);
    }

    private void unsupported() {
        // Never replay a partially accepted message or retry an ambiguous failure.
        if (fallback && !acknowledged && offset == 0) {
            acknowledged = true;
            transport.later(next, delayMs);
        } else {
            finish("灯控不支持该写入方式，请尝试官方应用");
        }
    }

    void cancel() {
        active = false;
        started = true;
        waiting = false;
        transport.remove(next);
        transport.remove(timeout);
        transport.remove(frameTimeout);
    }

    private void finish(String error) {
        if (!active) return;
        cancel();
        transport.finished(error);
    }
}
