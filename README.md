**简体中文** · [English](README.en.md)

![岩见 ClimbingBoard，离线选线、蓝牙点灯与自定义线路](https://zhangdiyu.github.io/ClimbingBoard/images/cover.jpg)

# 岩见 · ClimbingBoard

用一个 Android 应用在 **Kilter Board、Tension Board 和 MoonBoard** 上选线、点灯和记录训练。岩馆里没信号，也能搜索社区线路、查看岩点图和自定义线路。无需登录或安装品牌应用。

**0.3.0 测试版** · Android 8+ · 17 种墙面布局 · 11 个内置线路包

**[下载安卓 APK · 165.4 MB](https://github.com/zhangdiyu/ClimbingBoard/releases/download/v0.3.0/ClimbingBoard-0.3.0.apk)** · [版本说明](https://github.com/zhangdiyu/ClimbingBoard/releases/tag/v0.3.0) · [SHA-256 校验文件](https://github.com/zhangdiyu/ClimbingBoard/releases/download/v0.3.0/ClimbingBoard-0.3.0.apk.sha256)

在安卓手机上下载并打开 APK 即可安装。使用原签名的 0.1.0 和 0.2.0 可直接覆盖升级。保留旧版应用数据，避免因卸载丢失自定线路和训练记录。

**[打开图文指南 ↗](https://zhangdiyu.github.io/ClimbingBoard/)**　[找板与识别](https://zhangdiyu.github.io/ClimbingBoard/#scan) · [选线与点灯](https://zhangdiyu.github.io/ClimbingBoard/#climb) · [线路包更新](https://zhangdiyu.github.io/ClimbingBoard/#refresh) · [构建与安装](#构建与安装)

**手边没有训练板？** 在「找板」页点「体验模拟扫描」，就能试用识别和点灯流程。模拟模式不会操作真实设备。只想看线路，直接打开「线路」即可。

## 第一次到岩馆，怎么认板？

蓝牙名称里写了款式，岩见就能帮你缩小范围。下图中，MoonBoard 可以直接预选 Mini 2025，Tension 还需要确认 TB2 Mirror 的尺寸，Kilter 则需要对照墙上的岩点选款式。

| 扫描附近的板 | 查看三块板的识别结果 | 核对 Mini 2025 和角度 |
| :---: | :---: | :---: |
| [![找板首页，支持扫描或按岩点外观选板](https://zhangdiyu.github.io/ClimbingBoard/images/home.png)](https://zhangdiyu.github.io/ClimbingBoard/images/home.png) | [![模拟扫描，分别显示品牌、系列或具体款式](https://zhangdiyu.github.io/ClimbingBoard/images/discovery.png)](https://zhangdiyu.github.io/ClimbingBoard/images/discovery.png) | [![MoonBoard Mini 2025 已预选，可勾选启动时自动连接](https://zhangdiyu.github.io/ClimbingBoard/images/recognition.png)](https://zhangdiyu.github.io/ClimbingBoard/images/recognition.png) |

截图来自 [Android 15 模拟器](https://github.com/zhangdiyu/ClimbingBoard/actions/runs/51716923260)，点击可看原图。上图使用应用内的模拟设备，未连接实体岩板。

1. **找板**　靠近通电的训练板，点「扫描附近的板」。Android 12 及以上允许附近设备，较早的系统需开启定位和定位权限。前台扫描约 8 秒，信号强度只用于排序。
2. **记住这块板**　点选设备，核对尺寸、岩点组和实际角度。想让岩见下次自动连接，就先勾选「启动时找板，仅有这一块时自动连接」，再点「记住这块板」。下次冷启动时，只有在前台完整扫描且只发现这一台受支持的灯控时，才会自动连接。

## 选一条线，点灯或改成自己的线路

以 Kilter Original 12×12、40° 的 **Floats Your Boat · V3** 为例。前三张图在飞行模式下截取，恢复网络后可在「线路」页打开「在线更新」。

| 离线选线 | 查看岩点与连接灯控 | 复制定线 | 更新线路包 |
| :---: | :---: | :---: | :---: |
| [![Kilter 社区线路列表，按完攀人数排序](https://zhangdiyu.github.io/ClimbingBoard/images/list.png)](https://zhangdiyu.github.io/ClimbingBoard/images/list.png) | [![Floats Your Boat 的 15 个岩点和连接灯控按钮](https://zhangdiyu.github.io/ClimbingBoard/images/detail.png)](https://zhangdiyu.github.io/ClimbingBoard/images/detail.png) | [![选择岩点角色，保存修改后的独立线路](https://zhangdiyu.github.io/ClimbingBoard/images/editor.png)](https://zhangdiyu.github.io/ClimbingBoard/images/editor.png) | [![管理内置的 11 个线路包，可更新全部或当前包](https://zhangdiyu.github.io/ClimbingBoard/images/update.png)](https://zhangdiyu.github.io/ClimbingBoard/images/update.png) |

1. **离线选线**　进入「线路」，点顶部板型切换品牌、布局和角度。第一次打开某种布局时，岩见从安装包解压对应的数据。输入线路名或定线员，选 V 级，按完攀人数、评分或发布时间排序。
2. **点灯**　打开线路，点「连接灯控」并选中面前的设备。连接后点「点灯」，核对板型、设备和角度。确认墙面空闲且允许使用后，点「点亮这条线」。发送完成只表示指令已写入，首次请核对灯位和颜色。换线、收藏和重连都不会自动点灯。
3. **定线**　点「自定义」从零开始，或在详情页点「复制定线」。选好角色后点岩点，再用相同角色点一次可取消。至少选一个起点和一个终点，命名后点「保存线路」，即可在「我的线路」中查看。
4. **记录训练**　在详情页点「尝试 +1」或「完攀」，之后可以在「训练」里回看当时的岩点图。

## 蓝牙能认出哪一款板

| 设备提供的信息 | 应用如何处理 |
| --- | --- |
| 在这部手机上确认过的灯控 | 自动恢复具体布局和上次角度，今天的倾角仍需核对 |
| 名称明确标明款式，例如 MoonBoard Mini 2025 | 预选对应版本，供现场核对 |
| 名称只包含部分信息，例如 TB2 Mirror | 缩小到匹配尺寸，用墙面宽度进一步选择 |
| 只有品牌和编号，例如 Kilter Board#751737@3 | 按岩点与尺寸选一次。@3 代表协议版本，无法据此推断款式 |
| 通用 Aurora 控制盒、信号冲突或多台候选 | 不会自动连接。名称与所选布局冲突时暂停点灯 |

蓝牙识别来自广播名称与本机记录。建立连接会验证灯控接口，无法验证实际安装的岩点组。控制器地址变化时，即使品牌与编号相同也要重新确认。应用进入后台或蓝牙连接空闲两分钟后会断开。

测角时，把手机背面贴在与板面平行的平整位置。点「采用」才会改变筛选条件，应用不会调节墙体。

## 离线包和在线更新

0.3.0 测试包选用了 Boardsesh 在 2026 年 12 月 24 日（UTC）提供的 11 个公开快照，共 **905,578 条原始线路记录**。同一布局的不同尺寸共用线路包。实际可见数量取决于版本、尺寸、角度、岩点组和数据完整性。重新构建或在线更新后，数量会变化。

| 板型 | 线路包 | 原始记录 |
| --- | ---: | ---: |
| Kilter Board | 2 | 434,795 |
| Tension Board | 3 | 172,404 |
| MoonBoard | 6 | 298,379 |

- 压缩数据合计约 165 MB。首次使用只展开当前包，全部展开后另占约 441 MB。
- 在「线路」→「在线更新」中选择「一键更新全部」或「仅更新当前线路包」。每次先取公开目录，只有出现新版本的包才需要整包下载。更新中断时仍可使用通过校验的旧版。
- 「清除当前缓存」会移除该包已经解压或更新的副本，保留收藏、训练记录和自定线路。下次打开时可从 APK 恢复内置版本。

## 兼容范围

| 品牌 | 已配置的墙面 | 蓝牙实现 |
| --- | --- | --- |
| Kilter | Original 12×12、16×12、8×12、12×14，Homewall 10×12 Full Ride | Aurora v2 / v3 |
| Tension | TB1，TB2 Mirror 8×12、12×12、16×12，TB2 Spray 12×12、16×12 | Aurora v2 / v3 |
| MoonBoard | 2016、Masters 2017、Masters 2019、2024，Mini 2020、Mini 2025 | 标准板和 Mini，Nordic UART / RedBear |

蓝牙协议已经过自动化测试，尚未在实体训练板逐项验证。详见 [17 种布局与 6,251 条点位映射](HOLDS.md)。TB2 Spray 16×12 目前只支持中央岩点组。左右镜像只开放给 TB1 与 TB2 Mirror。MoonBoard 不支持单独的脚点角色，未实现 Pro 和要求 PIN 的灯控流程。若板面和图不符，请勿套用相近的布局。

## 线路和隐私

Climb data from Boardsesh. 数据取自 [Boardsesh 公开快照](https://github.com/boardsesh/boardsesh/blob/main/docs/data/board-snapshots-dataset.md)，在线更新时读取 [下载清单](https://snapshots.boardsesh.com/board-snapshots/v1-gzip/manifest.json) 及对应的 SQLite 文件。岩见只使用上表中三个品牌的 11 个线路包。新包通过长度、SQLite 完整性和字段检查后才切换，失败时保留原包。

线路库筛选已公开、可见、有对应角度统计、满足尺寸和岩点组的单帧线路。解析不完整或重复的点位会整条跳过。品牌官方应用内的私密、草稿、未同步或多帧线路不在本版范围内。解压后的文件比网络流量大，请留好存储空间。

线路查询在本机完成。收藏、自定线路、已记住的设备和训练记录只保存在本机，不回传给岩馆或第三方，不会自动发布到其他平台。卸载应用或清除应用数据会删除这些记录。应用接受分享文字，只有用户主动打开外部资料或手动录入的原链接才会跳出。使用线路库和蓝牙无需外跳。

## 构建与安装

以下步骤适合从源码自行构建。直接使用上方的 APK 可以跳过本节。

准备 JDK 17+、Android SDK Platform 36、Build Tools 36.1.0、Node.js 20+、Python 3.9+ 和 `zip`。设置 `ANDROID_HOME` 和 `JAVA_HOME`。其他兼容的 Build Tools 版本可通过 `BUILD_TOOLS` 指定。首次构建需联网获取线路包，完整缓存后可离线构建。

```sh
bash build.sh

# 可选，使用 Android SDK Platform-Tools 安装到已授权的测试设备
adb install -r out/ClimbingBoard-0.3.0.apk
```

- `out/ClimbingBoard-0.3.0.apk` 包含 11 个线路包，支持在线更新和真实蓝牙操作。
- `out/ClimbingBoard-0.3.0-Preview.html` 可直接在浏览器打开，含 55 条 40° 样本线路和模拟蓝牙。
- 脚本在 `.build/debug.jks` 生成本地测试签名。覆盖安装需要沿用原签名，更换电脑后新生成的签名不能覆盖旧版。请勿提交私钥。

## 验证

```sh
# 构建时刷新内置包
REFRESH_PACKS=1 bash build.sh
# 解压并深度校验本地缓存
python3 tools/catalog_bundle.py --deep
# 使用样本线路离线验证查询
python3 tests/catalog_integration.py --offline
# 联网下载并检查选定的 11 个线路包，结束后删除临时数据库
python3 tests/catalog_integration.py
```

- [Android 模拟器测试](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/android.yml) 在临时 API 35 设备上安装应用，检查无网首次启动、SQLite 查询、线路详情、编辑器和恢复联网后的更新。模拟器无法验证物理灯带。
- [公开线路测试](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/catalog.yml) 使用应用实际的查询生成器，对 11 份 SQLite 数据检查完整性、搜索、排序、角度、布局筛选及错误帧拒绝。该测试抽查点位解析，不代表全目录逐路验证。
- `tools/emulator.py` 是可选的旧版对照工具，只用于核对自行取得的特定厂商安装包。仓库不含厂商安装包，也不依赖它们。

## 第三方组件

[Boardsesh](https://github.com/boardsesh/boardsesh/tree/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751) 相关代码与表格遵循 [Apache License 2.0](licenses/Boardsesh-APACHE-2.0.txt)，改编内容见 [来源与变更](licenses/NOTICE.txt)。公开线路由各社区的定线员创建，显示时保留署名。代码许可不授予品牌商标或其他第三方内容的权利。
