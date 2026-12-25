#!/usr/bin/env python3
"""Exercise the local WebView on the workflow's newly created, disposable AVD only."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET


PACKAGE = "cn.climbingboard"
SERIAL = "emulator-5554"
APK = Path("out/ClimbingBoard-0.2.0.apk")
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


def start():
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
    shell("wm", "density", "360")
    shell("settings", "put", "secure", "accessibility_enabled", "1")
    for key in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"):
        shell("settings", "put", "global", key, "0")
    print(adb("install", "-R", str(APK), timeout=90))
    status = shell("am", "start", "-W", "-a", "android.intent.action.MAIN",
                   "-c", "android.intent.category.LAUNCHER", "-n", PACKAGE + "/.MainActivity")
    ensure("Status: ok" in status, status)
    pid = shell("pidof", PACKAGE)
    ensure(pid, "App process missing after launch")
    print("PASS  MainActivity launched")
    return pid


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


def wait(pid, *labels, tap=False, bottom=False, timeout=35, download=False):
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
        if download:
            failures = [t for t, _ in nodes if any(word in t for word in (
                "下载超时", "请检查网络", "不可用", "失败", "暂不支持", "不完整", "请重新下载", "剩余空间不足"))]
            if failures:
                raise RuntimeError("Catalog download or query failed: " + failures[0][:240])
        time.sleep(1)
    visible = " | ".join(dict.fromkeys(t for t, _ in nodes))[:550]
    raise RuntimeError(f"Missing {labels} in ClimbingBoard. Visible app labels: {visible!r}")


def back():
    shell("input", "keyevent", "KEYCODE_BACK")
    time.sleep(0.6)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="Also download the public Kilter catalog")
    args = parser.parse_args()
    pid = start()
    wait(pid, "扫描附近的板", timeout=60)
    wait(pid, "线路", tap=True, bottom=True)
    wait(pid, "Floats Your Boat", tap=True)
    wait(pid, "连接灯控", "点灯")
    back()
    wait(pid, "Floats Your Boat")
    wait(pid, "自定义", tap=True)
    wait(pid, "起点")
    wait(pid, "保存线路")
    back()
    wait(pid, "Floats Your Boat")
    if args.download:
        wait(pid, "下载线路包", tap=True)
        wait(pid, "已离线", "取消下载", "更新线路包", timeout=45, download=True)
        wait(pid, "已离线", timeout=210, download=True)
        wait(pid, "更新线路包")
        wait(pid, "已显示 30 条", timeout=75, download=True)
        print("PASS  Kilter package stored and queried in Android SQLite")
    ensure(shell("pidof", PACKAGE) == pid, "App process exited or restarted")
    print("PASS  Home, route details, return navigation and custom editor")


if __name__ == "__main__":
    main()
