#!/usr/bin/env python3
"""Exercise the local WebView on the workflow's newly created, disposable AVD only."""
import argparse
import hashlib
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from zipfile import ZipFile


PACKAGE = "cn.climbingboard"
SERIAL = "emulator-5554"
APK = Path("out/ClimbingBoard-0.4.1.apk")
SCREENS = Path("out/screens")
DUMP = "/data/local/tmp/climbingboard-smoke.xml"


def ensure(condition, message):
    if not condition:
        raise RuntimeError(message)


def adb(*args, timeout=35):
    proc = subprocess.run(["adb", "-s", SERIAL, *args], text=True, capture_output=True, timeout=timeout)
    ensure(proc.returncode == 0, f"adb {args[0]} failed\n{proc.stderr or proc.stdout}")
    return proc.stdout.strip()


def shell(*args):
    return adb("shell", *args)


def check_apk():
    expected = {(board, layout) for board, layouts in (
        ("kilter", [1, 8]), ("tension", [9, 10, 11]), ("moonboard", range(2, 8))
    ) for layout in layouts}
    with ZipFile(APK) as apk:
        entries = json.loads(apk.read("assets/catalog/manifest.json"))["entries"]
        ensure(len(entries) == len(expected) and
               {(e["boardType"], e["layoutId"]) for e in entries} == expected,
               "Incorrect set of embedded catalog layouts")
        for entry in entries:
            info = apk.getinfo("assets/catalog/" + entry["asset"])
            ensure(info.file_size == entry["assetBytes"] > 0, "Missing or truncated " + entry["asset"])
    print("PASS  APK contains all 11 catalogs")


def prepare(upgrade):
    ensure(os.getenv("GITHUB_ACTIONS") == "true" and os.getenv("CI_HOSTED") == "github-hosted",
           "This smoke test only runs on a GitHub-hosted Actions runner.")
    name = "climbing_smoke_" + os.environ["GITHUB_RUN_ID"] + "_" + os.environ["GITHUB_RUN_ATTEMPT"]
    adb("wait-for-device", timeout=150)
    ensure(name in adb("emu", "avd", "name").splitlines(), "Unexpected emulator name")
    ensure(shell("getprop", "ro.product.cpu.abi") == "x86_64", "Expected an x86_64 AVD")
    deadline = time.monotonic() + 180
    while shell("getprop", "sys.boot_completed") != "1":
        ensure(time.monotonic() < deadline, "Boot timed out")
        time.sleep(2)
    shell("wm", "dismiss-keyguard")
    # Give the WebView a tall viewport and let UI Automator obtain the accessibility tree.
    shell("wm", "density", "432")
    shell("settings", "put", "secure", "accessibility_enabled", "1")
    for key in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"):
        shell("settings", "put", "global", key, "0")
    if upgrade:
        base = Path("out/ClimbingBoard-0.4.0.apk")
        ensure(hashlib.sha256(base.read_bytes()).hexdigest() ==
               "09cfaeac1b18d4c31cae8795b2bd5a1ebf009bc4793bfd5935a4273eceb5ab17",
               "Unexpected upgrade source")
        print(adb("install", "-R", str(base), timeout=180))
    else:
        print(adb("install", "-R", str(APK), timeout=180))


def wait_network(online):
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        state = shell("dumpsys", "connectivity")
        hit = re.search(r"Active default network:[ \t]*(\S+)", state, re.I)
        if hit and (hit[1].isdigit() if online else hit[1].lower() in ("none", "null", "-1")):
            print("PASS  Android default network", hit[1])
            return
        time.sleep(1)
    raise RuntimeError(f"Android default route {hit[1] if hit else 'unknown'}, expected online={online}")


@contextmanager
def offline():
    # The AVD is newly provisioned for this job and positively identified in prepare().
    try:
        shell("cmd", "connectivity", "airplane-mode", "enable")
        shell("svc", "wifi", "disable")
        shell("svc", "data", "disable")
        wait_network(False)
        yield
    finally:
        shell("cmd", "connectivity", "airplane-mode", "disable")
        shell("svc", "data", "enable")
        shell("svc", "wifi", "enable")


def start():
    status = shell("am", "start", "-W", "-a", "android.intent.action.MAIN",
                   "-c", "android.intent.category.LAUNCHER", "-n", PACKAGE + "/.MainActivity")
    ensure("Status: ok" in status, status)
    pid = shell("pidof", PACKAGE)
    ensure(pid, "App process missing after launch")
    print("PASS  MainActivity launched")
    return pid


def capture(pid, screen):
    ensure(shell("pidof", PACKAGE) == pid, "Application restarted before screenshot")
    # Only capture the fresh AVD with this package focused, never a system dialog.
    focused = [line for line in shell("dumpsys", "window").splitlines()
               if "mCurrentFocus=" in line]
    ensure(any(PACKAGE in line for line in focused), "Unexpected foreground window")
    raw = subprocess.check_output(["adb", "-s", SERIAL, "exec-out", "screencap", "-p"], timeout=35)
    ensure(raw.startswith(b"\x89PNG\r\n\x1a\n") and raw[-8:-4] == b"IEND", "Incomplete PNG")
    SCREENS.mkdir(parents=True, exist_ok=True)
    (SCREENS / (screen + ".png")).write_bytes(raw)
    print("PASS  Captured", screen)


def snapshot():
    # Each dump attaches UI Automation. The first query may only initialize Chromium's tree.
    status = shell("uiautomator", "dump", DUMP)
    if "dumped to" not in status.lower():
        return []
    root = ET.fromstring(adb("exec-out", "cat", DUMP))
    nodes = []
    for element in root.iter("node"):
        if element.get("package") != PACKAGE:
            continue
        rect = [int(v) for v in re.findall(r"-?\d+", element.get("bounds", ""))]
        if len(rect) != 4 or rect[0] >= rect[2] or rect[1] >= rect[3]:
            continue
        for prop in ("text", "content-desc"):
            label = " ".join(element.get(prop, "").split())
            if label:
                nodes.append((label, rect))
    return nodes


def find(nodes, label, bottom=False):
    matches = [(t, rect) for t, rect in nodes if label in t]
    if not matches:
        return None
    return min(matches, key=lambda m: (m[0] != label, len(m[0]), -m[1][1] if bottom else m[1][1]))


def wait(pid, *labels, tap=False, bottom=False, timeout=35, catalog=False):
    deadline = time.monotonic() + timeout
    nodes = []
    while time.monotonic() < deadline:
        ensure(shell("pidof", PACKAGE) == pid, "App process exited or restarted")
        try:
            nodes = snapshot()
        except (ET.ParseError, subprocess.TimeoutExpired) as error:
            print("Retrying UI lookup", type(error).__name__)
            continue
        for label in labels:
            hit = find(nodes, label, bottom)
            if hit:
                x1, y1, x2, y2 = hit[1]
                print("PASS ", label, "(tap)" if tap else "")
                if tap:
                    shell("input", "tap", str((x1+x2)//2), str((y1+y2)//2))
                    time.sleep(0.5)
                return label
        if catalog:
            failures = [t for t, _ in nodes if any(word in t for word in (
                "下载超时", "请检查网络", "不可用", "更新失败", "校验失败", "暂不支持",
                "无法打开线路包", "不完整", "请重新下载", "剩余空间不足"))]
            if failures:
                raise RuntimeError("Catalog download or query failed: " + failures[0][:240])
        time.sleep(1)
    visible = " | ".join(dict.fromkeys(t for t, _ in nodes))[:550]
    raise RuntimeError(f"Missing {labels} in ClimbingBoard. Visible app labels: {visible!r}")


def back():
    shell("input", "keyevent", "KEYCODE_BACK")
    time.sleep(0.6)



def exercise_filter(pid):
    # Pixel 6 viewport at density 432. Drag across the middle of the board diagram.
    wait(pid, "框选", tap=True)
    shell("input", "swipe", "260", "1160", "752", "1540", "450")
    wait(pid, "经过框内", "至少一点在框内")
    wait(pid, "应用筛选", tap=True)
    wait(pid, "已筛选")
    wait(pid, "已显示 30 条", timeout=75, catalog=True)
    wait(pid, "经过框内", tap=True)
    wait(pid, "岩点筛选")
    wait(pid, "已显示 30 条", timeout=75, catalog=True)
    print("PASS  Touch rectangle, query real SQLite pack and reset")


def exercise_training(pid, upgrade):
    # The disposable device holds one public climb in its queue. Persist a
    # real plan, kill the process and resume directly from the Training tab.
    wait(pid, "训练", tap=True, bottom=True)
    wait(pid, "计划", tap=True)
    wait(pid, "新建训练计划", tap=True)
    wait(pid, "循环当前待爬队列")
    wait(pid, "保存并开始", tap=True)
    wait(pid, "查看本次线路")
    capture(pid, "plan")
    shell("am", "force-stop", PACKAGE)
    if upgrade:
        print(adb("install", "-r", str(APK), timeout=180))
        ensure("versionName=0.4.1" in shell("dumpsys", "package", PACKAGE), "Failed to upgrade")
        print("PASS  Installed the original signed upgrade over 0.4.0 without deleting its data")
    pid = start()
    wait(pid, "扫描附近的板", timeout=60)
    wait(pid, "训练", tap=True, bottom=True)
    wait(pid, "计划", tap=True)
    wait(pid, "查看本次线路", tap=True)
    wait(pid, "连接灯控")
    shell("input", "swipe", "65", "1880", "65", "1010", "400")
    wait(pid, "尝试 +1", tap=True)
    wait(pid, "训练", tap=True, bottom=True)
    wait(pid, "进步", tap=True)
    wait(pid, "训练走势")
    capture(pid, "progress")
    back()
    wait(pid, "计划", tap=True)
    wait(pid, "第 2/4 次")
    wait(pid, "休息计时", tap=True)
    wait(pid, "1 分钟", tap=True)
    wait(pid, "暂停", tap=True)
    wait(pid, "已暂停")
    wait(pid, "回到训练", tap=True)
    wait(pid, "结束并保存训练", tap=True)
    wait(pid, "完成 1 / 16 次")
    wait(pid, "导出 TCX")
    back()
    print("PASS  Saved plan, direct cold-start queue resume, logged attempt, progress, timer, workout and TCX entry")
    return pid


def exercise_host(pid):
    # Use only the emulator's virtual LAN. Never store the invitation or take
    # a screenshot while the room is open.
    wait(pid, "多人", tap=True)
    wait(pid, "创建本地房间", tap=True)
    try:
        wait(pid, "等待伙伴加入", "扫码加入本地房间", "房间成员", timeout=22)
    except RuntimeError:
        raise RuntimeError("Failed to start the host on the virtual Wi-Fi network") from None
    back()
    shell("input", "keyevent", "KEYCODE_HOME")
    # A fast relaunch can cancel the Home animation before Android dispatches
    # onStop. Confirm the system actually stopped the activity under test.
    deadline = time.monotonic() + 25
    while True:
        activity = shell("dumpsys", "activity", PACKAGE)
        if "mStopped=true" in activity or re.search(r"\b(?:mState|state)=STOPPED\b", activity):
            break
        ensure(time.monotonic() < deadline, "Home never stopped the host activity")
        time.sleep(0.4)
    print("PASS  Android reports the host activity stopped")
    ensure(start() == pid, "Host process exited unexpectedly")
    wait(pid, "多人", tap=True)
    wait(pid, "创建本地房间")
    back()
    print("PASS  Created Android LAN room, backgrounding closed the room")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--update", "--download", action="store_true", help="Also check all 11 packages online")
    parser.add_argument("--upgrade", action="store_true", help="Exercise a signed update from 0.4.0")
    args = parser.parse_args()
    check_apk()
    prepare(args.upgrade)
    with offline():
        pid = start()
        wait(pid, "扫描附近的板", timeout=60)
        capture(pid, "home")
        wait(pid, "线路", tap=True, bottom=True)
        wait(pid, "已离线", timeout=210, catalog=True)
        # The sample data alone cannot fill an entire page.
        wait(pid, "已显示 30 条", timeout=75, catalog=True)
        wait_network(False)
        capture(pid, "list")
        wait(pid, "岩点筛选", tap=True)
        wait(pid, "必含")
        capture(pid, "filters")
        exercise_filter(pid)
        wait(pid, "多人", tap=True)
        wait(pid, "创建本地房间")
        capture(pid, "room")
        back()
        wait(pid, "Floats Your Boat", "人完攀", tap=True)
        wait(pid, "连接灯控", "点灯")
        capture(pid, "detail")
        if not find(snapshot(), "复制定线"):
            shell("input", "swipe", "20", "1810", "20", "1240", "320")
        wait(pid, "＋ 待爬", tap=True)
        wait(pid, "队列", tap=True)
        wait(pid, "开启锁屏切线")
        capture(pid, "queue")
        shell("pm", "grant", PACKAGE, "android.permission.POST_NOTIFICATIONS")
        wait(pid, "开启锁屏切线", tap=True)
        time.sleep(1)
        ensure("session.queue" in shell("dumpsys", "notification") and
               PACKAGE in shell("cmd", "notification", "list"), "Queue notification missing")
        wait(pid, "队列", tap=True)
        wait(pid, "关闭锁屏切线", tap=True)
        ensure(PACKAGE not in shell("cmd", "notification", "list"), "Notification was not cancelled")
        back()
        print("PASS  Posted and cancelled queue notification on Android 15")
        wait(pid, "复制定线", tap=True)
        wait(pid, "起点")
        capture(pid, "editor")
        back()
        wait(pid, "复制定线")
        back()
        wait(pid, "自定义", tap=True)
        wait(pid, "起点")
        # The save button can fall below the fold on a narrow phone.
        shell("input", "swipe", "20", "1810", "20", "1200", "350")
        wait(pid, "保存线路")
        back()
        wait(pid, "已显示 30 条")
        print("PASS  Fresh offline launch, SQLite query, details, copy and editor")
    if args.update:
        wait_network(True)
        wait(pid, "在线更新", tap=True)
        wait(pid, "一键更新全部")
        capture(pid, "update")
        wait(pid, "一键更新全部", tap=True)
        wait(pid, "全部检查完成", timeout=300, catalog=True)
        wait(pid, "已显示 30 条", timeout=75, catalog=True)
        print("PASS  All online updates checked and the catalog is still usable")
    wait_network(True)
    exercise_host(pid)
    pid = exercise_training(pid, args.upgrade)
    wait(pid, "岩馆", tap=True, bottom=True)
    wait(pid, "全球目录", tap=True)
    wait(pid, "搜索全球岩馆", "搜馆名、城市", "全部")
    capture(pid, "gyms")
    back()
    # Use the app's built-in demonstration only. Never pair to a live device.
    wait(pid, "找板", tap=True, bottom=True)
    wait(pid, "扫描附近的板")
    if not find(snapshot(), "体验模拟扫描"):
        shell("input", "swipe", "40", "1660", "40", "900", "350")
    wait(pid, "体验模拟扫描", tap=True)
    wait(pid, "发现 3 块板")
    capture(pid, "discovery")
    wait(pid, "Mini 2025", tap=True)
    wait(pid, "蓝牙名称匹配")
    capture(pid, "recognition")
    print("PASS  Demo identifies a specific MoonBoard model without sending")
    ensure(shell("pidof", PACKAGE) == pid, "App process exited or restarted")


if __name__ == "__main__":
    main()
