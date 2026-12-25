package cn.climbingboard;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothStatusCodes;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.JsonReader;
import android.util.JsonToken;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Foreground-only BLE discovery and GATT sessions. Only light() initiates a route write. */
@SuppressLint("MissingPermission") // Runtime checks below, also handle revocation during a callback.
public final class BoardRadio {
    public interface Sink {
        void event(String json);
    }

    private static final long SCAN_MS = 8_000;
    private static final long CONNECT_MS = 12_000;
    private static final long HOLD_MS = 120_000;
    private static final ParcelUuid AURORA = new ParcelUuid(BoardMatcher.AURORA);
    private static final String NEED_PERMISSION = "请先在系统设置中允许访问附近设备";
    private static final String NEED_LOCATION = "此版本的 Android 需要定位权限才能扫描蓝牙设备";

    private final Activity activity;
    private final Sink sink;
    private final String localKey;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, Candidate> candidates = new HashMap<>();
    private Search search;
    private Link link;
    private boolean closed;
    private boolean notifying;

    public BoardRadio(Activity activity, Sink sink) {
        this.activity = activity;
        this.sink = sink;
        SharedPreferences prefs = activity.getSharedPreferences("board_radio", Activity.MODE_PRIVATE);
        String key = prefs.getString("device_key", null);
        if (key == null) {
            key = UUID.randomUUID().toString();
            prefs.edit().putString("device_key", key).apply();
        }
        localKey = key;
    }

    // Serialize both bridge commands and system callbacks. Each scan and link owns its
    // own callback object, so stale callbacks cannot mutate a replacement session.
    private void run(Runnable command) {
        if (Looper.myLooper() == main.getLooper() && !notifying) {
            if (!closed) command.run();
        } else {
            main.post(() -> { if (!closed) command.run(); });
        }
    }

    public void scan() {
        run(this::beginSearch);
    }

    public void stop() {
        run(() -> {
            if (search != null) search.end("finished", "已停止扫描");
        });
    }

    public void connect(String id) {
        run(() -> beginLink(id));
    }

    /** A route is never automatically replayed on scan, connection, or reconnect. */
    public void light(String id, String brand, String payload) {
        run(() -> {
            String eventId = id != null && id.matches("[a-f0-9]{32}") ? id : "";
            Link current = link;
            if (current == null || !current.verified || current.endpoint == null) {
                lightEvent("error", eventId, "请先连接训练板，再发送线路");
                return;
            }
            try {
                LightCodec.checkTarget(current.id, current.board, id, brand);
                if (current.transfer != null) {
                    lightEvent("error", eventId, "上一条线路正在发送，请稍候");
                    return;
                }
                byte[] packet = parseLights(current.board, payload);
                int properties = current.endpoint.getProperties();
                current.transfer = new LightTransfer(current, current.board, packet,
                        (properties & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0,
                        (properties & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0);
            } catch (IllegalArgumentException error) {
                lightEvent("error", eventId, error.getMessage());
                return;
            } catch (IOException | RuntimeException malformed) {
                lightEvent("error", eventId, "线路数据格式错误，请重新选择线路");
                return;
            }
            main.removeCallbacks(current.autoRelease);
            lightEvent("sending", current.id, "正在发送点灯指令");
            current.transfer.start();
        });
    }

    // Accept only a flat list of role/address pairs. The WebView cannot provide raw
    // bytes, write types, UUIDs, device addresses or arbitrary GATT commands.
    private static byte[] parseLights(BoardMatcher board, String payload) throws IOException {
        if (payload == null || payload.length() > 65536)
            throw new IllegalArgumentException("线路数据为空或过长");
        List<LightCodec.Light> lights = new ArrayList<>();
        int rows = 0;
        try (JsonReader reader = new JsonReader(new StringReader(payload))) {
            reader.setLenient(false);
            reader.beginArray();
            while (reader.hasNext()) {
                if (lights.size() >= LightCodec.MAX_LIGHTS) throw new IOException();
                reader.beginObject();
                int led = -1, height = -1;
                String role = null;
                while (reader.hasNext()) {
                    String key = reader.nextName();
                    if ("led".equals(key) && led == -1) led = unsigned(reader);
                    else if ("role".equals(key) && role == null && reader.peek() == JsonToken.STRING)
                        role = reader.nextString();
                    else if ("rows".equals(key) && height == -1 && "moon".equals(board.brand))
                        height = unsigned(reader);
                    else throw new IOException();
                }
                reader.endObject();
                if (height != -1) {
                    if ((height != 12 && height != 18) || (rows != 0 && rows != height))
                        throw new IllegalArgumentException("请检查 MoonBoard 线路行数");
                    rows = height;
                }
                if (led < 0 || role == null) throw new IOException();
                lights.add(new LightCodec.Light(led, role));
            }
            reader.endArray();
            if (reader.peek() != JsonToken.END_DOCUMENT) throw new IOException();
        }
        if (rows == 0) rows = 18;
        if (!board.supportsRows(rows)) throw new IllegalArgumentException("线路行数与 MoonBoard 型号不符，请重新选板");
        return LightCodec.encode(board, lights, rows);
    }

    private static int unsigned(JsonReader reader) throws IOException {
        if (reader.peek() != JsonToken.NUMBER) throw new IOException();
        String text = reader.nextString();
        if (!text.matches("[0-9]{1,5}")) throw new IOException();
        return Integer.parseInt(text);
    }

    public void release() {
        run(() -> {
            if (link != null) link.end("released", "已断开蓝牙连接");
        });
    }

    public void close() {
        run(() -> {
            closed = true;
            if (search != null) search.end(null, null);
            if (link != null) link.end(null, null);
            candidates.clear();
        });
    }

    private void emit(Object... fields) {
        if (closed) return;
        JSONObject obj = new JSONObject();
        try {
            for (int i = 0; i < fields.length; i += 2) obj.put((String) fields[i], fields[i + 1]);
        } catch (JSONException impossible) {
            throw new IllegalArgumentException(impossible);
        }
        // A synchronous sink may request a connection in response to "finished".
        // Finish the current state transition before processing that command.
        notifying = true;
        try {
            sink.event(obj.toString());
        } finally {
            notifying = false;
        }
    }

    private void scanEvent(String state, String message) {
        emit("type", "scan", "state", state, "message", message);
    }

    private void linkEvent(String state, String id, String message) {
        emit("type", "link", "state", state, "id", id, "message", message);
    }

    private void lightEvent(String state, String id, String message) {
        emit("type", "light", "state", state, "id", id, "message", message);
    }

    private BluetoothAdapter adapter() {
        BluetoothManager manager = activity.getSystemService(BluetoothManager.class);
        return manager == null ? null : manager.getAdapter();
    }

    private boolean denied(String permission) {
        return activity.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED;
    }

    @SuppressWarnings("deprecation")
    private String problem(boolean scanning) {
        if (Build.VERSION.SDK_INT >= 31) {
            if (denied(Manifest.permission.BLUETOOTH_CONNECT)
                    || (scanning && denied(Manifest.permission.BLUETOOTH_SCAN))) return NEED_PERMISSION;
        } else if (scanning) {
            if (denied(Manifest.permission.ACCESS_FINE_LOCATION)) return NEED_LOCATION;
            if (Settings.Secure.getInt(activity.getContentResolver(), Settings.Secure.LOCATION_MODE,
                    Settings.Secure.LOCATION_MODE_OFF) == Settings.Secure.LOCATION_MODE_OFF) {
                return "请在系统设置中开启定位服务后重新扫描";
            }
        }
        BluetoothAdapter adapter = adapter();
        if (adapter == null) return "此设备没有可用的蓝牙适配器";
        return adapter.isEnabled() ? null : "请先打开手机蓝牙";
    }

    private void beginSearch() {
        if (search != null) search.end(null, null);
        if (link != null) link.end("released", "已断开连接，准备重新扫描");
        candidates.clear();
        try {
            String problem = problem(true);
            if (problem != null) {
                scanEvent("error", problem);
                return;
            }
            BluetoothLeScanner scanner = adapter().getBluetoothLeScanner();
            if (scanner == null) {
                scanEvent("error", "设备暂时无法扫描低功耗蓝牙，请检查蓝牙开关");
                return;
            }
            Search next = new Search(scanner);
            search = next;
            // Filtering by a single service UUID would hide some MoonBoard controllers.
            scanner.startScan(null, new ScanSettings.Builder()
                    .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), next);
            main.postDelayed(next.timeout, SCAN_MS);
            scanEvent("started", "正在寻找附近的训练板");
        } catch (RuntimeException ex) {
            if (search != null) search.end(null, null);
            scanEvent("error", ex instanceof SecurityException ? permissionHint() : "蓝牙扫描启动失败，请稍后重试");
        }
    }

    private static String permissionHint() {
        return Build.VERSION.SDK_INT >= 31 ? NEED_PERMISSION : NEED_LOCATION;
    }

    private static final class Candidate {
        final BluetoothDevice device;
        final BoardMatcher match;
        final boolean connectable;
        final long seen;

        Candidate(ScanResult result, BoardMatcher match, long seen) {
            this.device = result.getDevice();
            this.connectable = result.isConnectable();
            this.match = match;
            this.seen = seen;
        }
    }

    private final class Search extends ScanCallback {
        final BluetoothLeScanner scanner;
        final Set<String> conflicts = new HashSet<>();
        final Runnable timeout = () -> {
            if (search != this) return;
            String error;
            try {
                error = problem(true);
            } catch (RuntimeException ex) {
                error = "蓝牙不可用，请检查系统设置";
            }
            if (error != null) end("error", error);
            else {
                end(null, null);
                emit("type", "scan", "state", "finished", "complete", conflicts.isEmpty(),
                        "message", !conflicts.isEmpty() ? "有灯控广播信息冲突，已隐藏并暂停自动连接，请靠近目标板重新扫描"
                        : candidates.isEmpty() ? "未发现训练板，请靠近已通电的灯控盒再试" : "扫描完成");
            }
        };

        Search(BluetoothLeScanner scanner) {
            this.scanner = scanner;
        }

        @Override public void onScanResult(int type, ScanResult result) {
            main.post(() -> accept(result));
        }

        @Override public void onBatchScanResults(List<ScanResult> results) {
            main.post(() -> {
                if (search != this || results == null) return;
                for (ScanResult item : results) accept(item);
            });
        }

        @Override public void onScanFailed(int code) {
            main.post(() -> {
                if (search != this) return;
                end("error", code == SCAN_FAILED_SCANNING_TOO_FREQUENTLY ? "扫描过于频繁，请等待 30 秒再试"
                        : "蓝牙扫描失败，请稍后重试（" + code + "）");
            });
        }

        private void accept(ScanResult result) {
            if (search != this || result == null || result.getDevice() == null) return;
            ScanRecord record = result.getScanRecord();
            if (record == null) return;
            List<ParcelUuid> services = record.getServiceUuids();
            BoardMatcher match = BoardMatcher.identify(record.getDeviceName(),
                    services != null && services.contains(AURORA));
            if (match == null) return;
            String id;
            try {
                id = BoardMatcher.privateId(localKey, result.getDevice().getAddress());
            } catch (RuntimeException ex) {
                end("error", ex instanceof SecurityException ? permissionHint() : "无法生成本机设备标识");
                return;
            }
            if (conflicts.contains(id)) return;
            Candidate previous = candidates.get(id);
            long now = SystemClock.elapsedRealtime();
            if (previous != null) {
                match = BoardMatcher.reconcile(previous.match, match);
                if (match == null) {
                    conflicts.add(id);
                    candidates.remove(id);
                    emit("type", "deviceConflict", "id", id);
                    return;
                }
                // An anonymous Aurora service packet is not a replacement
                // for a controller's actual connectable advertisement.
                if (match == previous.match && record.getDeviceName() == null) return;
                if (previous.match.name.equals(match.name) && previous.connectable == result.isConnectable()
                        && now - previous.seen < 300) return;
            }
            candidates.put(id, new Candidate(result, match, now));
            int rssi = result.getRssi();
            emit("type", "device", "id", id, "name", match.name, "brand", match.brand,
                    "rssi", rssi == 127 ? -127 : rssi, "serial", match.serial, "layouts", new JSONArray(match.layouts));
        }

        void end(String state, String message) {
            if (search != this) return;
            search = null;
            main.removeCallbacks(timeout);
            try { scanner.stopScan(this); } catch (RuntimeException ignored) { /* adapter off */ }
            if ("error".equals(state)) candidates.clear();
            if (state != null) scanEvent(state, message);
        }
    }

    private void beginLink(String id) {
        Candidate candidate = candidates.get(id);
        if (candidate == null) {
            linkEvent("error", id != null && id.matches("[a-f0-9]{32}") ? id : "", "请先重新扫描并选择附近的训练板");
            return;
        }
        if (link != null && link.id.equals(id)) return;
        if (!candidate.connectable) {
            linkEvent("error", id, "此灯控盒当前未开放连接，请稍后重新扫描");
            return;
        }
        if (search != null) search.end("finished", "已停止扫描，准备连接");
        if (link != null) link.end("released", "已断开上一块板");
        Link next = new Link(id, candidate.match);
        link = next;
        try {
            String problem = problem(false);
            if (problem != null) {
                next.end("error", problem);
                return;
            }
            next.gatt = candidate.device.connectGatt(activity, false, next, BluetoothDevice.TRANSPORT_LE);
            if (next.gatt == null) {
                next.end("error", "无法建立蓝牙连接，请稍后重试");
                return;
            }
            main.postDelayed(next.timeout, CONNECT_MS);
            linkEvent("connecting", id, "正在连接并核对灯控服务");
        } catch (RuntimeException ex) {
            next.end("error", ex instanceof SecurityException ? permissionHint() : "连接失败，请检查蓝牙并重试");
        }
    }

    private final class Link extends BluetoothGattCallback implements LightTransfer.Transport {
        final String id;
        final BoardMatcher board;
        BluetoothGatt gatt;
        BluetoothGattCharacteristic endpoint;
        LightTransfer transfer;
        boolean discovering;
        boolean verified;
        final Runnable timeout = () -> end("error", "连接超时，请靠近灯控盒或稍后重试");
        final Runnable autoRelease = () -> end("released", "空闲两分钟，已自动断开连接");

        Link(String id, BoardMatcher board) {
            this.id = id;
            this.board = board;
        }

        @Override public void onConnectionStateChange(BluetoothGatt source, int status, int state) {
            main.post(() -> {
                if (link != this || source != gatt) return;
                if (status != BluetoothGatt.GATT_SUCCESS || state == BluetoothProfile.STATE_DISCONNECTED) {
                    end("error", verified ? "蓝牙连接已中断" : "连接失败，请确认灯控盒可用并靠近重试");
                    return;
                }
                if (state != BluetoothProfile.STATE_CONNECTED || discovering) return;
                discovering = true;
                try {
                    if (!source.discoverServices()) end("error", "无法读取灯控服务，请重新连接");
                } catch (RuntimeException ex) {
                    end("error", ex instanceof SecurityException ? permissionHint() : "无法读取灯控服务");
                }
            });
        }

        @Override public void onServicesDiscovered(BluetoothGatt source, int status) {
            main.post(() -> {
                if (link != this || source != gatt || !discovering || verified) return;
                try {
                    if (status != BluetoothGatt.GATT_SUCCESS) {
                        end("error", "读取蓝牙服务失败，请重试");
                        return;
                    }
                    endpoint = controlEndpoint(source, board.brand);
                    if (endpoint == null) {
                        end("error", "没有找到兼容的灯控接口，请使用官方应用确认");
                        return;
                    }
                } catch (RuntimeException ex) {
                    end("error", ex instanceof SecurityException ? permissionHint() : "无法核对灯控服务");
                    return;
                }
                verified = true;
                main.removeCallbacks(timeout);
                main.postDelayed(autoRelease, HOLD_MS);
                String msg = "已连接，选择线路后可手动点灯，空闲两分钟自动断开";
                if ("aurora".equals(board.brand)) msg = "已连接，但无法确认灯控品牌，请使用官方应用";
                linkEvent("connected", id, msg);
            });
        }

        @Override public void onServiceChanged(BluetoothGatt source) {
            main.post(() -> {
                if (link == this && source == gatt) end("error", "灯控服务已更改，请重新连接");
            });
        }

        @Override public void later(Runnable callback, long delayMs) {
            main.postDelayed(callback, delayMs);
        }

        @Override public void remove(Runnable callback) {
            main.removeCallbacks(callback);
        }

        @Override @SuppressWarnings("deprecation")
        public LightTransfer.Result write(byte[] chunk, boolean acknowledged) {
            if (link != this || !verified || gatt == null || endpoint == null || transfer == null)
                return LightTransfer.Result.FAILED;
            int mode = acknowledged ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                    : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
            if (Build.VERSION.SDK_INT >= 33) {
                int result = gatt.writeCharacteristic(endpoint, chunk, mode);
                if (result == BluetoothStatusCodes.SUCCESS) return LightTransfer.Result.QUEUED;
                if (result == BluetoothStatusCodes.ERROR_GATT_WRITE_REQUEST_BUSY) return LightTransfer.Result.BUSY;
                if (result == BluetoothStatusCodes.FEATURE_NOT_SUPPORTED) return LightTransfer.Result.UNSUPPORTED;
                if (result == BluetoothStatusCodes.ERROR_MISSING_BLUETOOTH_CONNECT_PERMISSION)
                    throw new SecurityException();
                return LightTransfer.Result.FAILED;
            }
            // On API 26–32 one outstanding operation at a time is essential because
            // these APIs store the outgoing data on the characteristic itself.
            endpoint.setWriteType(mode);
            return endpoint.setValue(chunk) && gatt.writeCharacteristic(endpoint)
                    ? LightTransfer.Result.QUEUED : LightTransfer.Result.FAILED;
        }

        @Override public void onCharacteristicWrite(BluetoothGatt source, BluetoothGattCharacteristic c, int status) {
            main.post(() -> {
                if (link != this || gatt != source || transfer == null || c == null || endpoint == null) return;
                if (!endpoint.getUuid().equals(c.getUuid()) || endpoint.getInstanceId() != c.getInstanceId()) return;
                transfer.completed(status == BluetoothGatt.GATT_SUCCESS,
                        status == BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED);
            });
        }

        @Override public void finished(String error) {
            if (link != this || transfer == null) return;
            transfer = null;
            if (error != null) {
                lightEvent("error", id, error);
                end("error", "点灯发送失败，连接已释放");
                return;
            }
            main.postDelayed(autoRelease, HOLD_MS);
            lightEvent("sent", id, "点灯指令已发送，请查看墙面确认");
        }

        void end(String state, String message) {
            if (link != this) return;
            link = null;
            main.removeCallbacks(timeout);
            main.removeCallbacks(autoRelease);
            if (transfer != null) {
                transfer.cancel();
                transfer = null;
                lightEvent("error", id, "连接已断开，线路可能未完整发送");
            }
            verified = false;
            endpoint = null;
            BluetoothGatt old = gatt;
            gatt = null;
            if (old != null) {
                try { old.disconnect(); } catch (RuntimeException ignored) { /* adapter off */ }
                try { old.close(); } catch (RuntimeException ignored) { /* permission revoked */ }
            }
            if (state != null) linkEvent(state, id, message);
        }
    }

    private static BluetoothGattCharacteristic controlEndpoint(BluetoothGatt gatt, String brand) {
        int mask = BluetoothGattCharacteristic.PROPERTY_WRITE
                | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE;
        BluetoothGattCharacteristic legacy = null;
        for (BluetoothGattService service : gatt.getServices()) {
            for (BluetoothGattCharacteristic c : service.getCharacteristics()) {
                if (BoardMatcher.compatible(brand, service.getUuid(), c.getUuid(),
                        (c.getProperties() & mask) != 0)) {
                    if (BoardMatcher.UART.equals(service.getUuid())) return c;
                    legacy = c;
                }
            }
        }
        return legacy;
    }
}
