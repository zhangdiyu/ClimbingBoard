![岩见 ClimbingBoard，离线选线、蓝牙点灯与自定义线路](docs/images/cover.jpg)

# 岩见 · ClimbingBoard

一个中文 Android 爬板应用。选 Kilter Board、Tension Board 或 MoonBoard，在同一个应用里找线、看岩点、定线、连接灯控和记录训练。无需登录，也无需安装三款品牌应用。

**0.2.0 测试版**。支持 Android 8 及以上，请保持 Android System WebView 更新。蓝牙协议有自动化测试，实际控制器、灯带方向及颜色仍需在岩馆逐项核对。所有名称仅用于说明兼容性，本项目独立于各品牌和 Boardsesh。

## 第一次使用

1. 在家先点底部「线路」，点顶部板型条切换品牌、布局和角度。应用内置 55 条带定线员署名的 40° 社区线路。若未选板，初始显示 Kilter Original 12×12、40°。
2. 用 Wi-Fi 点「下载线路包」。同一布局的不同尺寸可以共用一份。下载后按线路名、定线员、V 级和角度筛选，可按完攀人数、评分、发布时间排序。用「更新线路包」手动检查更新。清除下载包后，收藏的岩点图、自定线路和训练记录仍然保留。
3. 到馆点「找板」→「扫描附近的板」。Android 12 及以上允许附近设备，较早的系统需要定位权限和定位开关。前台扫描约 8 秒。多块板时核对盒子编号，信号强度只用于排序。没有广播时可以按外观或岩馆资料选板。
4. 首次核对墙面版本、尺寸、岩点组和实际角度。可将手机背面贴在与板面平行的平整部位测角。只有手动采用才会修改筛选条件，应用不会调节墙体。勾选自动连接并记住设备，以后冷启动扫描只在唯一设备匹配时自动连接。共用的 Aurora 广播名不能确定品牌，不能自动连接或点灯。
5. 进入线路详情，选「连接灯控」。核对板型、实际布局和设备，征得现场使用许可并确认墙面空闲，再按「点灯」并确认。首次建议用容易辨认的起终点测试。自动连接、收藏和切换线路都不会自动换灯。发送完成表示指令已写入，仍要核对实际亮灯位置。后台或连接闲置约两分钟会断开。
6. 点「自定义」或从现有线路「复制定线」。先选角色再点岩点，可放大、撤销和擦除，至少选一个起点与一个终点。保存后可直接点灯。点「尝试 +1」或「完攀」记录一次，在「训练」里可回看当时的岩点图。

## 兼容范围

| 品牌 | 已配置的墙面 | 蓝牙实现 |
| --- | --- | --- |
| Kilter | Original 12×12、16×12、8×12、12×14，Homewall 10×12 Full Ride | Aurora v2 / v3 |
| Tension | TB1，TB2 Mirror 8×12、12×12、16×12，Spray 12×12、16×12 | Aurora v2 / v3 |
| MoonBoard | 2016、2017、2019、2024，Mini 2020、2025 | 标准板和 Mini，Nordic UART / RedBear |

详见 [17 种布局与 6,251 条点位映射](HOLDS.md)。TB2 Spray 16×12 目前只支持中央岩点组。左右镜像只开放给 TB1 与 TB2 Mirror。MoonBoard 不支持单独的脚点角色，未实现 Pro 和要求 PIN 的灯控流程。若板面和图不符，请勿套用相近的布局。

## 线路和隐私

Climb data from Boardsesh. 数据取自 [Boardsesh 公开快照](https://github.com/boardsesh/boardsesh/blob/main/docs/data/board-snapshots-dataset.md)，按需读取 [下载清单](https://snapshots.boardsesh.com/board-snapshots/v1-gzip/manifest.json) 及对应的 SQLite 文件。按品牌与布局分成 11 个下载包。新包通过长度、SQLite 完整性和字段检查后才切换，失败时保留原包。

线路库筛选已公开、可见、有对应角度统计、满足尺寸和岩点组的单帧线路。解析不完整或重复的点位会整条跳过。品牌官方应用内的私密、草稿、未同步或多帧线路不在本版范围内。解压后的文件比网络流量大，请留好存储空间。

线路查询在本机完成。收藏、自定线路、已配对设备和训练记录只保存在本机，不回传给岩馆或第三方，不会自动发布到其他平台。卸载应用或清除应用数据会删除这些记录。应用接受分享文字，只有用户主动打开外部资料或手动录入的原链接才会跳出。使用线路库和蓝牙无需外跳。

## 构建和验证

需要 JDK 17 或更新版本、Android SDK Platform 36、Build Tools 36.1.0、Node.js 20+、Python 3.9+ 以及 zip。设置 ANDROID_HOME 和 JAVA_HOME。若本机使用其他兼容的 Build Tools 版本，可以通过 BUILD_TOOLS 指定。

```sh
bash build.sh
python3 tests/catalog_integration.py --offline
# 以下命令会下载并检查全部 11 个公开线路包，测试结束后删除临时数据库
python3 tests/catalog_integration.py
```

- 构建产物为 `out/ClimbingBoard-0.2.0.apk` 和 `out/ClimbingBoard-0.2.0-Preview.html`。HTML 预览使用模拟蓝牙和内置样本。真实下载和 BLE 操作在安卓端完成。
- 本地测试签名保存在 `.build/debug.jks`。请勿提交私钥。覆盖安装需要沿用原有签名。
- [Android 模拟器测试](../../actions/workflows/android.yml) 在临时 API 35 设备上安装应用，检查导航、线路详情、编辑器和下载。模拟器无法验证物理灯带。
- [公开线路测试](../../actions/workflows/catalog.yml) 使用应用实际的查询生成器，对 11 份 SQLite 数据检查完整性、搜索、排序、角度、布局筛选及错误帧拒绝。该测试抽查点位解析，不代表全目录逐路验证。
- `tools/emulator.py` 是可选的旧版对照工具，只用于核对自行取得的特定厂商安装包。仓库不含厂商安装包，也不依赖它们。

## 第三方组件

[Boardsesh](https://github.com/boardsesh/boardsesh/tree/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751) 相关代码与表格遵循 [Apache License 2.0](licenses/Boardsesh-APACHE-2.0.txt)，改编内容见 [来源与变更](licenses/NOTICE.txt)。公开线路由各社区的定线员创建，显示时保留署名。代码许可不授予品牌商标或其他第三方内容的权利。
