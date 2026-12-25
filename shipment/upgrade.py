"""Exercise the exact signed artifacts in a newly provisioned test AVD."""
import sys
sys.path.insert(0, 'tools')
import emulator_smoke as smoke

smoke.check_apk()
smoke.prepare(True)
with smoke.offline():
    pid=smoke.start()
    smoke.wait(pid, "扫描附近的板", timeout=60)
    smoke.wait(pid, "线路", tap=True, bottom=True)
    smoke.wait(pid, "已显示 30 条", timeout=235, catalog=True)
    smoke.wait(pid, "Floats Your Boat", "人完攀", tap=True)
    smoke.wait(pid, "＋ 待爬", tap=True)
    smoke.wait(pid, "待爬 1/1")
    pid=smoke.exercise_training(pid, True)
    smoke.wait(pid, "线路", tap=True, bottom=True)
    smoke.wait(pid, "待爬 1/1")
    smoke.back()
    smoke.wait(pid, "已显示 30 条", timeout=90, catalog=True)
smoke.wait_network(True)
smoke.exercise_host(pid)
print("PASS  Signed upgrade retained 0.4.0 catalog, queue and plan, recorded an attempt and opened a room")
