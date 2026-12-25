package cn.climbingboard;

import android.app.Activity;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.util.Locale;

/** One foreground measurement. All calls and callbacks are on the main thread. */
public final class AngleMeter {
    public interface Sink {
        void event(String json);
    }

    private final SensorManager manager;
    private final Sink sink;
    private final Handler main = new Handler(Looper.getMainLooper());
    private Measurement current;

    public AngleMeter(Activity activity, Sink sink) {
        manager = activity.getSystemService(SensorManager.class);
        this.sink = sink;
    }

    public void start() {
        stop();
        if (manager != null && (listen(Sensor.TYPE_GRAVITY) || listen(Sensor.TYPE_ACCELEROMETER))) return;
        error("此设备没有可用的重力或加速度传感器，请手动选择板角");
    }

    private boolean listen(int type) {
        Measurement next = new Measurement();
        try {
            Sensor sensor = manager.getDefaultSensor(type);
            if (sensor == null || !manager.registerListener(next, sensor, SensorManager.SENSOR_DELAY_GAME, main)) {
                return false;
            }
        } catch (RuntimeException unavailable) {
            return false;
        }
        current = next;
        main.postDelayed(next, 6_000);
        return true;
    }

    /** Cancels the active listener without emitting a result, including on activity pause. */
    public void stop() {
        Measurement previous = current;
        current = null;
        if (previous == null) return;
        main.removeCallbacks(previous);
        try {
            manager.unregisterListener(previous);
        } catch (RuntimeException unavailable) {
            // If the sensor service restarted, any queued callbacks still fail the identity check.
        }
    }

    private void error(String message) {
        sink.event("{\"error\":" + JSONObject.quote(message) + "}");
    }

    private final class Measurement implements SensorEventListener, Runnable {
        private final AngleMath samples = new AngleMath();

        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

        @Override public void onSensorChanged(SensorEvent event) {
            if (current != this) return;
            if (event == null || event.values == null || event.values.length < 3) {
                stop();
                error("传感器未返回完整数据，请重试或手动选择板角");
                return;
            }
            double angle = samples.add(event.timestamp, event.values[0], event.values[1], event.values[2]);
            if (Double.isNaN(angle)) return;
            stop();
            sink.event(String.format(Locale.ROOT, "{\"angle\":%.1f}", angle));
        }

        @Override public void run() {
            if (current != this) return;
            stop();
            error(samples.failure());
        }
    }
}

/** Stateless geometry and a short stability window. Does not depend on Android. */
final class AngleMath {
    private static final long STABLE_NS = 1_000_000_000L;
    private static final long MAX_GAP_NS = 300_000_000L;
    private static final double MIN_DOT = Math.cos(Math.toRadians(2));
    private static final double EARTH_GRAVITY = 9.80665;

    private boolean received;
    private boolean usable;
    private long firstTime, lastTime;
    private int count;
    private double firstX, firstY, firstZ, sumX, sumY, sumZ;

    // Z is normal to the screen. atan2(|z|, length(x,y)) equals asin(|z|/|g|)
    // and remains well conditioned near 90 degrees. In-plane rotation is irrelevant.
    static double degrees(double x, double y, double z) {
        if (!Double.isFinite(x) || !Double.isFinite(y) || !Double.isFinite(z)
                || (x == 0 && y == 0 && z == 0)) return Double.NaN;
        return Math.toDegrees(Math.atan2(Math.abs(z), Math.hypot(x, y)));
    }

    /** Returns NaN until a full stationary second is available. Input uses ns and m/s². */
    double add(long time, double x, double y, double z) {
        received = true;
        double magnitude = Math.sqrt(x * x + y * y + z * z);
        if (!Double.isFinite(magnitude) || Math.abs(magnitude - EARTH_GRAVITY) > 0.7 || time < 0) {
            count = 0;
            return Double.NaN;
        }
        usable = true;
        if (count > 0 && time <= lastTime) return Double.NaN;
        x /= magnitude;
        y /= magnitude;
        z /= magnitude;
        // Check the whole vector, so rocking through the vertical cannot average to a false 0°.
        if (count == 0 || time - lastTime > MAX_GAP_NS || x * firstX + y * firstY + z * firstZ < MIN_DOT) {
            firstTime = time;
            firstX = x;
            firstY = y;
            firstZ = z;
            sumX = sumY = sumZ = 0;
            count = 0;
        }
        lastTime = time;
        sumX += x;
        sumY += y;
        sumZ += z;
        count++;
        if (count < 5 || time - firstTime < STABLE_NS) return Double.NaN;
        return Math.round(degrees(sumX, sumY, sumZ) * 10.0) / 10.0;
    }

    String failure() {
        if (!received) return "未收到传感器数据，请重试或手动选择板角";
        if (!usable) return "传感器读数异常，请将手机背面贴平板面再试";
        return "测量不稳定，请把手机背面贴平板面，保持静止一秒后重试";
    }
}
