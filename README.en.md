[简体中文](README.md) · **English**

![ClimbingBoard for Android. Browse climbs offline, light up a board and set your own problems.](https://zhangdiyu.github.io/ClimbingBoard/images/cover.jpg)

# ClimbingBoard · 岩见

Find climbs, light up holds and log your sessions on **Kilter Board, Tension Board and MoonBoard** from one Android app. Even without a signal at the gym, you can search community problems, view hold diagrams and set your own climbs. No account or manufacturer app required.

**0.3.0 beta** · Android 8+ · 17 board configurations · 11 built-in climb packs

**[Download Android APK · 165.4 MB](https://github.com/zhangdiyu/ClimbingBoard/releases/download/v0.3.0/ClimbingBoard-0.3.0.apk)** · [Release notes](https://github.com/zhangdiyu/ClimbingBoard/releases/tag/v0.3.0) · [SHA-256 checksum](https://github.com/zhangdiyu/ClimbingBoard/releases/download/v0.3.0/ClimbingBoard-0.3.0.apk.sha256)

Download and open the APK on your Android phone. If you have an original 0.1.0 or 0.2.0 build with the same signature, install this update over it. Uninstalling first erases your custom climbs and training log.

**[Open the illustrated guide ↗](https://zhangdiyu.github.io/ClimbingBoard/)** · [Identify a board](https://zhangdiyu.github.io/ClimbingBoard/#scan) · [Choose and light a climb](https://zhangdiyu.github.io/ClimbingBoard/#climb) · [Update packs](https://zhangdiyu.github.io/ClimbingBoard/#refresh) · [Build and install](#build-and-install)

The app and illustrated guide are in Simplified Chinese. The instructions below include the Chinese labels you'll see on screen.

**No board nearby?** Open Find a board (找板) and tap Try a simulated scan (体验模拟扫描) to try identification and lighting without sending commands to a physical board. To browse problems, go straight to Climbs (线路).

## Which board is in front of you?

ClimbingBoard uses the controller's Bluetooth name to narrow down the options. In this example, it identifies a MoonBoard Mini 2025 and narrows the Tension choices to TB2 Mirror sizes. For the Kilter, compare the holds on the wall with the diagrams to pick the right layout.

| Scan for boards | Compare scan results | Check the model and angle |
| :---: | :---: | :---: |
| [![Scan for nearby boards or identify a brand by its holds](https://zhangdiyu.github.io/ClimbingBoard/images/home.png)](https://zhangdiyu.github.io/ClimbingBoard/images/home.png) | [![Three simulated controllers with different levels of detail in their Bluetooth names](https://zhangdiyu.github.io/ClimbingBoard/images/discovery.png)](https://zhangdiyu.github.io/ClimbingBoard/images/discovery.png) | [![MoonBoard Mini 2025 selected, with an option to reconnect on startup](https://zhangdiyu.github.io/ClimbingBoard/images/recognition.png)](https://zhangdiyu.github.io/ClimbingBoard/images/recognition.png) |

Select any screenshot to see it at full size. These screenshots come from an [Android 15 emulator run](https://github.com/zhangdiyu/ClimbingBoard/actions/runs/51716923260). The scan used simulated devices. No physical board was connected.

1. **Scan.** Stand near the powered board and tap Scan nearby (扫描附近的板). On Android 12 or later, allow Nearby devices. On earlier versions, turn on Location and grant location permission. Keep the app open for the eight-second scan. Signal strength only affects the order of results.
2. **Remember the board.** Select the controller and check the size, hold sets and current angle. For automatic reconnection, check 启动时找板，仅有这一块时自动连接 before tapping Remember this board (记住这块板). On the next cold start, the app connects only if a full foreground scan finds this saved controller as the sole supported device.

## Choose a climb, light it up or make a variation

Try **Floats Your Boat · V3** on a Kilter Original 12×12 at 40°. The first three screenshots were taken in airplane mode. Once you're back online, open Updates (在线更新) in the Climbs tab.

| Browse offline | Check holds and connect | Edit a copy | Update packs |
| :---: | :---: | :---: | :---: |
| [![Kilter community problems sorted by number of climbers who sent them](https://zhangdiyu.github.io/ClimbingBoard/images/list.png)](https://zhangdiyu.github.io/ClimbingBoard/images/list.png) | [![The 15 holds on Floats Your Boat and the controller connection button](https://zhangdiyu.github.io/ClimbingBoard/images/detail.png)](https://zhangdiyu.github.io/ClimbingBoard/images/detail.png) | [![Assign hold roles and save your variation as a separate climb](https://zhangdiyu.github.io/ClimbingBoard/images/editor.png)](https://zhangdiyu.github.io/ClimbingBoard/images/editor.png) | [![Update one climb pack or check all 11](https://zhangdiyu.github.io/ClimbingBoard/images/update.png)](https://zhangdiyu.github.io/ClimbingBoard/images/update.png) |

1. **Find a climb.** In Climbs (线路), tap the board at the top to change the brand, layout or angle. The app unpacks the relevant data from the APK on first use. Search by climb name or setter, filter by V grade and sort by popularity, rating or date.
2. **Light the holds.** Open a climb, tap Connect controller (连接灯控) and select the device in front of you. Tap Light up (点灯) and check the layout, controller and angle. Once you have permission and the wall is clear, tap Light this climb (点亮这条线). A successful write confirms the command was sent. Check the LED positions and colors on first use. Switching climbs, saving a favorite and reconnecting never trigger the lights automatically.
3. **Set a problem.** Tap Custom (自定义) to start from scratch or Copy climb (复制定线) on a climb's detail page. Select a role, then tap a hold. Tap again with the same role to clear it. Choose at least one start and one finish, name the climb and tap Save (保存线路). Find it under My climbs (我的线路).
4. **Log a session.** On the detail page, tap Add attempt (尝试 +1) or Send (完攀). The Training tab (训练) keeps the hold diagram from each logged climb.

## What Bluetooth can identify

| What the app finds | What happens |
| --- | --- |
| A controller you confirmed on this phone | The app restores the layout and last angle. Check today's angle before climbing. |
| A specific model such as MoonBoard Mini 2025 | The app preselects that version for you to confirm. |
| A series such as TB2 Mirror | The app lists matching sizes. Use the wall width to choose one. |
| A brand and serial number such as `Kilter Board#751737@3` | Check the holds and dimensions once. `@3` identifies the protocol version and gives no model information. |
| A generic Aurora controller, conflicting details or multiple candidates | Automatic connection stays off. A name that conflicts with the selected layout also blocks lighting. |

Identification relies on the advertised Bluetooth name and records on this phone. Connecting checks the controller interface. You still need to confirm which hold sets are physically installed. If the controller address changes, confirm the board again even if the brand and serial number match. The app disconnects when it goes into the background or after two minutes of Bluetooth inactivity.

To measure the angle, place the back of the phone against a flat surface parallel to the wall. Tap Apply (采用) to change the angle filter. The app cannot move the wall.

## Offline packs and updates

The 0.3.0 beta APK includes 11 public Boardsesh snapshots from December 24, 2026 (UTC), with **905,578 raw climb records**. Different sizes of the same layout share a pack. The number of available climbs depends on the board version, size, angle, hold sets and data quality. Counts can change after a rebuild or an update.

| Board | Packs | Raw records |
| --- | ---: | ---: |
| Kilter Board | 2 | 434,795 |
| Tension Board | 3 | 172,404 |
| MoonBoard | 6 | 298,379 |

- The compressed packs total about 165 MB. The app unpacks each pack as needed. Unpacking all 11 takes about 441 MB of additional storage.
- Go to Climbs (线路) → Updates (在线更新). Choose Update all (一键更新全部) or Update current pack (仅更新当前线路包). The app checks the public manifest first and downloads a full pack only when a newer version is available. If an update stops midway, the last verified copy remains usable.
- Clear current cache (清除当前缓存) removes the unpacked or updated copy of that pack. Your favorites, training log and custom climbs stay on the phone. Reopening the layout restores its built-in pack from the APK.

## Board compatibility

| Brand | Supported configurations | Bluetooth |
| --- | --- | --- |
| Kilter | Original 12×12, 16×12, 8×12, 12×14 and Homewall 10×12 Full Ride | Aurora v2 / v3 |
| Tension | TB1, TB2 Mirror 8×12, 12×12, 16×12 and TB2 Spray 12×12, 16×12 | Aurora v2 / v3 |
| MoonBoard | 2016, Masters 2017, Masters 2019, 2024, Mini 2020 and Mini 2025 | Standard and Mini via Nordic UART / RedBear |

Automated tests cover the Bluetooth protocols. Verification on physical boards is still pending. See the [17 configurations and 6,251 hold-to-LED mappings](HOLDS.md) for details.

TB2 Spray 16×12 supports only the central hold sets. Mirroring is available on TB1 and TB2 Mirror. MoonBoard has no separate foot-only role in this app. MoonBoard Pro and controllers that require a PIN are unsupported. Only send a climb to the LEDs if the diagram matches the wall.

## Climb data and privacy

Climb data from Boardsesh. The app uses 11 packs for the three brands above from the [public Boardsesh snapshots](https://github.com/boardsesh/boardsesh/blob/main/docs/data/board-snapshots-dataset.md). For updates, it reads the [download manifest](https://snapshots.boardsesh.com/board-snapshots/v1-gzip/manifest.json) and retrieves the corresponding SQLite files. It checks the file size, SQLite integrity and required fields before replacing a pack. A failed check leaves the previous pack in place.

The catalog shows listed, public, single-frame climbs with statistics for the selected angle and compatible dimensions and hold sets. The app skips an entire climb if its hold data is incomplete or contains duplicates. Private climbs, drafts, unsynced climbs and multi-frame problems in the manufacturer apps are outside this version's scope.

Searches run on your device. Favorites, custom climbs, saved controllers and training history stay on your phone. The app never uploads them to a gym or third party. Uninstalling the app or clearing app data erases these records. You can share text into the app and explicitly open external references or a source URL you entered. Browsing climbs and using Bluetooth work entirely within the app.

## Build and install

These steps are for building from source. Skip this section if you installed the APK above.

Install JDK 17+, Android SDK Platform 36, Build Tools 36.1.0, Node.js 20+, Python 3.9+ and `zip`. Set `ANDROID_HOME` and `JAVA_HOME`. To select another compatible Build Tools version, set `BUILD_TOOLS`. The first build downloads the packs. Subsequent builds work offline with a complete cache.

```sh
bash build.sh

# Optionally install on an authorized test device using Android SDK Platform-Tools
adb install -r out/ClimbingBoard-0.3.0.apk
```

- `out/ClimbingBoard-0.3.0.apk` includes all 11 selected packs, online updates and Bluetooth control.
- Open `out/ClimbingBoard-0.3.0-Preview.html` in a browser to try 55 sample climbs at 40° and simulated Bluetooth.
- The build creates a local test signing key in `.build/debug.jks`. An in-place upgrade requires the same signing key. A fresh key from a different machine cannot update an existing installation. Keep the private key out of version control.

## Verification

```sh
# Refresh the bundled packs during the build
REFRESH_PACKS=1 bash build.sh
# Unpack and validate the local cache
python3 tools/catalog_bundle.py --deep
# Test queries offline with sample climbs
python3 tests/catalog_integration.py --offline
# Download and check all 11 selected packs, then remove the temporary databases
python3 tests/catalog_integration.py
```

- The [Android emulator test](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/android.yml) installs the app on a temporary API 35 device. It checks first launch offline, SQLite queries, climb details, editing and updates after reconnecting. An emulator cannot verify physical LEDs.
- The [public catalog test](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/catalog.yml) uses the app's query generator to check database integrity, search, sorting, angle and layout filters, and rejection of malformed frames across 11 SQLite databases. It samples hold data for parsing checks.
- `tools/emulator.py` is an optional legacy comparison tool for specific manufacturer APKs you supply yourself. The repository neither includes nor requires those APKs.

## Third-party components

Code and tables adapted from [Boardsesh](https://github.com/boardsesh/boardsesh/tree/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751) are covered by the [Apache License 2.0](licenses/Boardsesh-APACHE-2.0.txt). See the [attribution and changes](licenses/NOTICE.txt). Community setters created the public climbs and retain credit in the catalog. The code license grants no rights to manufacturers' trademarks or other third-party content.
