**简体中文** · [English](README.en.md)

![岩见 ClimbingBoard，离线选线、蓝牙点灯与自定义线路](https://zhangdiyu.github.io/ClimbingBoard/images/cover.jpg)

# 岩见 · ClimbingBoard

用一个 Android 应用在 **Kilter Board、Tension Board 和 MoonBoard** 上选线、点灯和记录训练。岩馆里没信号，也能搜索社区线路、查看岩点图和自定义线路。无需登录或安装品牌应用。

**0.4.2 测试版** · Android 8+ · 17 种墙面布局 · 11 个内置线路包

**[下载安卓 APK · 165.8 MB](https://github.com/zhangdiyu/ClimbingBoard/releases/download/v0.4.2/ClimbingBoard-0.4.2.apk)** · [版本说明](https://github.com/zhangdiyu/ClimbingBoard/releases/tag/v0.4.2) · [SHA-256 校验文件](https://github.com/zhangdiyu/ClimbingBoard/releases/download/v0.4.2/ClimbingBoard-0.4.2.apk.sha256)

在安卓手机上下载并打开 APK 即可安装。使用原签名的 0.1.0、0.2.0、0.3.0、0.4.0 和 0.4.1 可直接覆盖升级。保留旧版应用数据，避免因卸载丢失自定线路和训练记录。

**[打开图文指南 ↗](https://zhangdiyu.github.io/ClimbingBoard/)**　[找板与识别](https://zhangdiyu.github.io/ClimbingBoard/#scan) · [选线与点灯](https://zhangdiyu.github.io/ClimbingBoard/#climb) · [筛选与组队](https://zhangdiyu.github.io/ClimbingBoard/#crew) · [线路包更新](https://zhangdiyu.github.io/ClimbingBoard/#refresh) · [构建与安装](#构建与安装)

**手边没有训练板？** 在「找板」页点「体验模拟扫描」，就能试用识别和点灯流程。模拟模式不会操作真实设备。只想看线路，直接打开「线路」即可。

**[查看 25 项功能验收表](VERIFICATION.md)** · [模拟器检查](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/android.yml)

## 0.4.2 更新

- 补齐 Kilter Original 和 Homewall 的六组角色编号。相同数据比 0.4.1 多解析 **4,504 条线路**，其中 Homewall 多 4,211 条。自定义线路仍按原本的板型编码保存。
- 对 11 个内置包逐条检查。657,186 条符合条件的线路中，657,116 条能完整解析且有起终点。66 条重复岩点记录跳过，另 4 条缺起点或终点的线路无法点灯。[验收方法和结果](VERIFICATION.md)

### 0.4.1 修复

- 导入历史后，再记录同一条线路时，符合条件的记录会合并。重启后可直接从训练计划打开队列。撤销刚刚推进计划的尝试时，会同步回退进度。
- 从旧训练记录打开已修改的自定义线路，会提示并展示当前版本。历史快照保留，已删除的线路不会重新加入队列。
- 访客断线时隐藏旧队列，90 秒后仍未恢复则退出。两人同时修改队列时，没生效的一方会收到重试提示。

## 新功能与用法

| 想做什么 | 从哪里开始 |
| --- | --- |
| 找板或给自己的墙定线 | 「岩馆 → 全球目录」可离线搜索、收藏 **2,351 条训练板记录**，其中有地区标记的记录覆盖 **88 个国家和地区**。同一馆可能有多块板，馆名、城市和配置请现场核对。在「找板 → 拍照创建自己的岩墙」拍照或导入照片，手动标记岩点并保存多条线路。照片墙不连接灯控。 |
| 按岩点筛线 | 「线路 → 岩点筛选」里点选必含、避开的岩点，或框选区域，要求至少一点或所有岩点落在框内。可叠加「排除已完攀」「尝试未完攀」等本机记录条件。 |
| 整理线路或锁屏切换 | 在线路详情点「收进合集」或「＋ 待爬」。待爬队列按布局和角度保存，最多 120 条。点「开启锁屏切线」后，系统通知可显示线路名、难度和切线按钮，具体取决于通知设置。**锁屏只切换队列，点灯需解锁后在应用前台确认。** |
| 查看完攀视频 | 详情页「Beta 视频」可在应用内打开 Boardsesh 公开线路网页，也可搜索哔哩哔哩、YouTube 或在本机保存链接。查看网页需联网，搜索会向所选平台发送品牌、线路名和角度。视频覆盖和播放权限取决于来源。 |
| 跟着计划训练 | 「训练 → 计划」设置组数、每组次数、次间和组间休息，可循环当前待爬队列。记录对应线路的尝试或完攀后自动前进。倒计时可跨页面继续，结束提醒在前台显示。「进步」按品牌、难度、角度和时间查看完攀率及近六周走势。 |

| 指定点与框选 | 待爬与锁屏 | 本地组队 | 全球目录 |
| :---: | :---: | :---: | :---: |
| [![指定点与框选](https://zhangdiyu.github.io/ClimbingBoard/images/filters.png)](https://zhangdiyu.github.io/ClimbingBoard/images/filters.png) | [![待爬与锁屏](https://zhangdiyu.github.io/ClimbingBoard/images/queue.png)](https://zhangdiyu.github.io/ClimbingBoard/images/queue.png) | [![本地组队](https://zhangdiyu.github.io/ClimbingBoard/images/room.png)](https://zhangdiyu.github.io/ClimbingBoard/images/room.png) | [![全球目录](https://zhangdiyu.github.io/ClimbingBoard/images/gyms.png)](https://zhangdiyu.github.io/ClimbingBoard/images/gyms.png) |

### 和伙伴共享待爬队列

1. 两部手机连同一个可信 Wi-Fi 或热点。房主在 Android 版「线路 → 多人」里点「创建本地房间」，保持应用在前台。
2. 伙伴用系统相机扫码，或用浏览器打开房间地址并输入 8 位房间码。房主逐人确认，最多接纳 8 位访客。访客无需安装应用。
3. 访客能看到板型、角度及候选和队列中的线路名与难度，可增删、排序和推荐线路。只有房主能确认点灯。房间数据在局域网内明文传输，Android 停止房主页面或开房满 3 小时即关闭。短暂切到后台再返回时，页面可能还没停止。想立即结束共享，请点「结束房间」。若岩馆 Wi-Fi 隔离客户端，可改用手机热点。

### 迁移历史和导出训练

- 「训练 → 数据」支持导入兼容的 CSV、JSON 本机文件，包括含 `climb_uuid`、`climbed_at` 等字段的 Kilter、Tension 历史。每条记录需有线路名或 UUID、角度、日期。核对缺省品牌、结果和预览后再合并，单文件限 4 MB。
- 同一入口可导出或恢复 JSON 训练备份，包含训练日志、尝试、训练计划和已结束的计时训练。不包含照片墙、设备、线路库里的自定线路、收藏、合集或队列。
- 结束并保存计时训练后，可导出或分享 TCX 文件，再点「打开 Strava 上传页」手动上传并选择攀岩。岩见不绑定品牌账号或 Strava，也不做跨设备云同步。

## 第一次到岩馆，怎么认板？

蓝牙名称里写了款式，岩见就能帮你缩小范围。下图中，MoonBoard 可以直接预选 Mini 2025，Tension 还需要确认 TB2 Mirror 的尺寸，Kilter 则需要对照墙上的岩点选款式。

| 扫描附近的板 | 查看三块板的识别结果 | 核对 Mini 2025 和角度 |
| :---: | :---: | :---: |
| [![找板首页，支持扫描或按岩点外观选板](https://zhangdiyu.github.io/ClimbingBoard/images/home.png)](https://zhangdiyu.github.io/ClimbingBoard/images/home.png) | [![模拟扫描，分别显示品牌、系列或具体款式](https://zhangdiyu.github.io/ClimbingBoard/images/discovery.png)](https://zhangdiyu.github.io/ClimbingBoard/images/discovery.png) | [![MoonBoard Mini 2025 已预选，可勾选启动时自动连接](https://zhangdiyu.github.io/ClimbingBoard/images/recognition.png)](https://zhangdiyu.github.io/ClimbingBoard/images/recognition.png) |

本页找板、选线和更新配图均为 **0.4.0**，来自 [Android 15 模拟器](https://github.com/zhangdiyu/ClimbingBoard/actions/runs/51743265807)，点击可看原图。上图使用应用内的模拟设备，未连接实体岩板。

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

蓝牙识别来自广播名称与本机记录。0.4.2 可识别尺寸写在款式前或后的名称。同一设备在本轮扫描中给出互相冲突的身份或款式时，会隐藏该设备并暂停自动连接。建立连接会验证灯控接口，无法验证实际安装的岩点组。控制器地址变化时，即使品牌与编号相同也要重新确认。应用进入后台或蓝牙连接空闲两分钟后会断开。

测角时，把手机背面贴在与板面平行的平整位置。点「采用」才会改变筛选条件，应用不会调节墙体。

## 离线包和在线更新

0.4.2 测试包内置了 2026 年 12 月 24 日（UTC）从 Boardsesh 获取的 11 个公开快照，共 **905,578 条原始线路记录**。同一布局的不同尺寸共用线路包。实际可见数量取决于版本、尺寸、角度、岩点组和数据完整性。重新构建或在线更新后，数量会变化。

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

[17 种布局的 6,251 个点位](HOLDS.md)中，6,200 个有[岩点轮廓和安装朝向](licenses/WALLART.txt)。Kilter Original 12×14 缺少轮廓的 51 个点以圆环示意。TB2 Spray 16×12 仅覆盖中央岩点组。TB1 与 TB2 Mirror 在线路具有完整对称点位时可镜像点灯。其余情况仅支持镜像预览，恢复原图后才能点灯。

蓝牙协议已做自动化测试，尚未在实体训练板逐项验证。MoonBoard 不支持单独的脚点角色，未实现 Pro 和要求 PIN 的灯控流程。若板面和图不符，请勿套用相近的布局。

## 线路和隐私

Climb data from Boardsesh. 数据取自 [Boardsesh 公开快照](https://github.com/boardsesh/boardsesh/blob/main/docs/data/board-snapshots-dataset.md)，在线更新时读取 [下载清单](https://snapshots.boardsesh.com/board-snapshots/v1-gzip/manifest.json) 及对应的 SQLite 文件。岩见只使用上表中三个品牌的 11 个线路包。新包通过长度、SQLite 完整性和字段检查后才切换，失败时保留原包。

线路库筛选已公开、可见、有对应角度统计、满足尺寸和岩点组的单帧线路。解析不完整或重复的点位会整条跳过。品牌官方应用内的私密、草稿、未同步或多帧线路不在本版范围内。解压后的文件比网络流量大，请留好存储空间。

线路查询和蓝牙操作在本机完成。收藏、照片墙、自定线路、已记住的设备和训练历史保存在本机。开房会共享上述队列和候选信息，导出、分享文件或打开第三方网页由用户发起。卸载应用或清除应用数据会删除本机记录。[全球目录来源和授权](licenses/GYMS.txt)列出了 hangtime-climbing-boards 与 GeoNames 的数据范围，部分城市按附近地名推算，MoonBoard 目录自 2026 年 5 月停更。

## 构建与安装

以下步骤适合从源码自行构建。直接使用上方的 APK 可以跳过本节。

准备 JDK 17+、Android SDK Platform 36、Build Tools 36.1.0、Node.js 20+、Python 3.9+ 和 `zip`。设置 `ANDROID_HOME` 和 `JAVA_HOME`。其他兼容的 Build Tools 版本可通过 `BUILD_TOOLS` 指定。首次构建需联网获取线路包，完整缓存后可离线构建。

```sh
bash build.sh

# 可选，使用 Android SDK Platform-Tools 安装到已授权的测试设备
adb install -r out/ClimbingBoard-0.4.2.apk
```

- `out/ClimbingBoard-0.4.2.apk` 包含 11 个线路包。脚本检查签名、对齐和打包后每个线路包的 SHA-256。
- `out/ClimbingBoard-0.4.2-Preview.html` 可直接在浏览器打开，含 55 条 40° 样本线路和模拟蓝牙。真实蓝牙、在线更新、创建本地房间和锁屏切线需使用 Android 版。
- 脚本在 `.build/debug.jks` 生成本地测试签名。覆盖安装需要沿用原签名，更换电脑后新生成的签名不能覆盖旧版。请勿提交私钥。

## 验证

```sh
# 构建时刷新内置包
REFRESH_PACKS=1 bash build.sh
# 解压并深度校验本地缓存
python3 tools/catalog_bundle.py --deep
# 用本次构建的 APK 检查各布局下所有符合条件的线路
python3 tools/verify_pack_frames.py out/ClimbingBoard-0.4.2.apk
# 使用样本线路离线验证查询
python3 tests/catalog_integration.py --offline
# 联网下载并检查选定的 11 个线路包，结束后删除临时数据库
python3 tests/catalog_integration.py
```

- `build.sh` 运行 Java 测试，覆盖蓝牙匹配、点灯编码、测角和本地房间。CI 另测回环连接。安装 Node.js 后还会运行 `tests/*Test.js` 和 `tests/ui.js`，覆盖岩点图、目录、筛线与队列、训练、文件导入、照片墙等。回环和模拟测试不能代替多人真机、实体灯带或第三方平台的端到端验证。
- [Android 模拟器测试](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/android.yml) 在临时 API 35 设备上安装应用，检查无网首次启动、SQLite 查询、线路详情、编辑器和恢复联网后的更新。
- [公开线路测试](https://github.com/zhangdiyu/ClimbingBoard/actions/workflows/catalog.yml) 使用应用实际的查询生成器，对 11 份 SQLite 数据检查完整性、搜索、排序、角度、布局筛选及错误帧拒绝。该测试抽查点位解析，不代表全目录逐路验证。
- `tools/emulator.py` 是可选的旧版对照工具，只用于核对自行取得的特定厂商安装包。仓库不含厂商安装包，也不依赖它们。

## 第三方组件

[Boardsesh](https://github.com/boardsesh/boardsesh/tree/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751) 相关代码与表格遵循 [Apache License 2.0](licenses/Boardsesh-APACHE-2.0.txt)，改编内容见 [来源与变更](licenses/NOTICE.txt)。公开线路由各社区的定线员创建，显示时保留署名。代码许可不授予品牌商标或其他第三方内容的权利。
