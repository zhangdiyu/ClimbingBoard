package cn.climbingboard;

/** Offline vector and timing tests. Only the Android adapter needs the SDK at compile time. */
@SuppressWarnings("auxiliaryclass")
public final class AngleTest {
    private static final double G = 9.80665;
    private static int checks;

    private static void check(boolean condition, String description) {
        if (!condition) throw new AssertionError(description);
        checks++;
    }

    private static void equal(double expected, double actual) {
        check(Math.abs(expected - actual) < 0.00001, expected + " != " + actual);
    }

    private static void pending(double actual) {
        check(Double.isNaN(actual), "Premature result " + actual);
    }

    private static double sample(AngleMath window, long millis, double tilt) {
        double radians = Math.toRadians(tilt);
        return window.add(millis * 1_000_000L, 0, G * Math.cos(radians), -G * Math.sin(radians));
    }

    public static void main(String[] args) {
        equal(0, AngleMath.degrees(0, G, 0));
        equal(0, AngleMath.degrees(-G, 0, 0));
        equal(90, AngleMath.degrees(0, 0, G));
        equal(90, AngleMath.degrees(0, 0, -G));
        equal(45, AngleMath.degrees(3, 4, -5));
        pending(AngleMath.degrees(0, 0, 0));
        pending(AngleMath.degrees(Double.NaN, G, 0));
        pending(AngleMath.degrees(G, 0, Double.POSITIVE_INFINITY));
        for (int angle = 0; angle <= 90; angle += 5) {
            double tilt = Math.toRadians(angle);
            for (int roll = 0; roll < 360; roll += 45) {
                double rot = Math.toRadians(roll);
                equal(angle, AngleMath.degrees(G * Math.cos(tilt) * Math.sin(rot),
                        G * Math.cos(tilt) * Math.cos(rot), -G * Math.sin(tilt)));
            }
        }

        AngleMath stable = new AngleMath();
        for (int i = 0; i < 50; i++) pending(sample(stable, i * 20, 40.26));
        equal(40.3, sample(stable, 1000, 40.26));
        AngleMath noisy = new AngleMath();
        for (int i = 0; i < 50; i++) pending(sample(noisy, i * 20, 25 + (i % 2 == 0 ? 0.25 : -0.25)));
        equal(25, sample(noisy, 1000, 25));

        AngleMath moving = new AngleMath();
        for (int i = 0; i < 100; i++) pending(sample(moving, 50L * i, i % 2 == 0 ? -5 : 5));
        check(moving.failure().contains("不稳定"), "motion hint");
        for (int i = 0; i < 10; i++) pending(sample(moving, 5000 + 100L * i, 35));
        equal(35, sample(moving, 6000, 35));

        AngleMath interrupted = new AngleMath();
        for (int i = 0; i < 4; i++) pending(sample(interrupted, 250L * i, 40));
        pending(sample(interrupted, 750, 40));
        pending(sample(interrupted, 740, 40));
        pending(interrupted.add(800_000_000L, 0, 15, 0));
        for (int i = 0; i < 4; i++) pending(sample(interrupted, 900 + 250L * i, 40));
        // A long pause invalidates the first part of the window.
        for (int i = 0; i < 4; i++) pending(sample(interrupted, 2100 + 250L * i, 40));
        equal(40, sample(interrupted, 3100, 40));

        AngleMath invalid = new AngleMath();
        check(invalid.failure().contains("未收到"), "no sensor results");
        pending(invalid.add(-1, 0, G, 0));
        pending(invalid.add(0, 0, 0, 0));
        pending(invalid.add(1, 0, 0, Double.NaN));
        pending(invalid.add(2, Double.POSITIVE_INFINITY, 0, G));
        pending(invalid.add(3, 0, 0, 1));
        check(invalid.failure().contains("异常"), "abnormal data");
        System.out.println("AngleTest: " + checks + " checks passed.");
    }
}
