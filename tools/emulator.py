#!/usr/bin/env python3
"""Python 3.9+。默认离线验证三个指定版本的 XAPK 和可选的本地助手。

python3 tools/emulator.py /path/to/packages
python3 tools/emulator.py /path/to/packages --install emulator-5554
需要 Android SDK Build Tools 和 JDK。安装还需要 Platform Tools 和已启动的 ARM64 AVD。
verified.json 记录下载样本的哈希和签名指纹，仅用于复核这些特定版本。
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZipFile, BadZipFile


def require(ok, message):
    if not ok:
        raise ValueError(message)


def run(*args):
    p = subprocess.run(args, capture_output=True, text=True, timeout=180)
    require(p.returncode == 0, f"{Path(args[0]).name} 失败\n{p.stderr or p.stdout}")
    return p.stdout.strip()


def check_apk(tools, apk, spec, split):
    report = run(tools / "apksigner", "verify", "--print-certs", apk)
    certs = re.findall(r"^Signer #\d+ certificate SHA-256 digest: (\w+)", report, re.M)
    require(len(certs) == 1 and ("certSHA256" not in spec or certs[0] == spec["certSHA256"]),
            f"{apk.name} 签名证书不匹配")
    header = run(tools / "aapt", "dump", "badging", apk).splitlines()[0]
    fields = dict(re.findall(r"(\w+)='([^']*)'", header))
    require(fields.get("name") == spec["package"] and fields.get("versionCode") == spec["versionCode"]
            and fields.get("split", "base") == split
            and (split != "base" or fields.get("versionName") == spec["version"]),
            f"{apk.name} 包名、版本或拆分名不匹配")


def prepare(tools, folder, temp):
    specs = json.loads(Path(__file__).with_name("verified.json").read_text(encoding="utf-8"))
    apps = {}
    for name, spec in specs.items():
        src = folder / name
        require(src.stat().st_size == spec["bytes"], f"{name} 文件大小不匹配")
        with src.open("rb") as stream:
            digest = hashlib.sha256()
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
            require(digest.hexdigest() == spec["bundleSHA256"], f"{name} SHA-256 不匹配")
            stream.seek(0)
            with ZipFile(stream) as z:
                expected = spec["splits"]
                members = [n for n in z.namelist() if n.lower().endswith(".apk")]
                require(sorted(members) == sorted(expected), f"{name} 拆分文件清单不匹配")
                paths = []
                for member, split in expected.items():
                    apk = temp / f"app{len(apps)}-part{len(paths)}.apk"
                    with z.open(member) as part, apk.open("xb") as dest:
                        shutil.copyfileobj(part, dest)
                    check_apk(tools, apk, spec, split)
                    paths.append(apk)
                apps[spec["package"]] = paths
                print(f"通过  {name}  共 {len(paths)} 个 APK")
    local = folder / "ClimbingBoard-0.3.0.apk"
    if local.is_file():
        # 本地编译的助手可能由不同的开发密钥签名，只验证签名有效性和应用标识。
        apk = temp / local.name
        shutil.copyfile(local, apk)
        spec = dict(package="cn.climbingboard", versionCode="3", version="0.3.0")
        check_apk(tools, apk, spec, "base")
        apps[spec["package"]] = [apk]
        print(f"通过  {local.name}  本地构建，未固定证书")
    else:
        print(f"跳过  未提供 {local.name}")
    return apps


def install(adb, serial, apps):
    def target(*args):
        return run(adb, "-s", serial, *args)

    def prop(name):
        return target("shell", "getprop", name)

    avd = target("emu", "avd", "name")
    require(avd and not avd.startswith("KO"), "未找到指定的 Android 模拟器")
    require(prop("ro.kernel.qemu") == "1" or prop("ro.boot.qemu") == "1", "仅支持 Android 模拟器")
    require(prop("ro.product.cpu.abi") == "arm64-v8a", "请选择 ARM64 模拟器")
    require(prop("sys.boot_completed") == "1", "请等待模拟器启动完成")
    for package, paths in apps.items():
        records = target("shell", "pm", "list", "packages", "-u", package).splitlines()
        if f"package:{package}" in records:
            print(f"跳过  {package} 已安装或有保留记录")
            continue
        # -R 明确拒绝替换，避免在检查与安装之间覆盖同名包。
        result = target("install-multiple" if len(paths) > 1 else "install", "-R", *paths)
        require("Success" in result, f"{package} 安装未成功\n{result}")
        print(f"已安装  {package}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter,
                                     allow_abbrev=False)
    parser.add_argument("folder", type=Path, help="包含三个 XAPK 的目录")
    parser.add_argument("--install", metavar="emulator-5554", help="仅向指定的已启动模拟器安装")
    args = parser.parse_args()
    if args.install is not None and not re.fullmatch(r"emulator-[0-9]{4,5}", args.install):
        parser.error("仅支持 emulator-端口号 格式的模拟器序列号")
    sdk = Path(os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT")
               or "~/Library/Android/sdk").expanduser()
    jdk = Path("/Applications/Android Studio.app/Contents/jbr/Contents/Home")
    if jdk.is_dir():
        os.environ.setdefault("JAVA_HOME", str(jdk))
    versions = [d for d in (sdk / "build-tools").glob("*") if re.fullmatch(r"\d+\.\d+\.\d+", d.name)
                and all((d / t).is_file() for t in ("apksigner", "aapt"))]
    require(versions, "找不到 Android SDK Build Tools，请设置 ANDROID_HOME 并安装 aapt 和 apksigner")
    tools = max(versions, key=lambda d: tuple(map(int, d.name.split("."))))
    with tempfile.TemporaryDirectory(prefix="climbingboard-") as tmp:
        apps = prepare(tools, args.folder.expanduser(), Path(tmp))
        if args.install:
            install(sdk / "platform-tools/adb", args.install, apps)
        else:
            print("离线检查完成，未连接设备。")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, BadZipFile, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error))
