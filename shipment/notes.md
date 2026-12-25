[图文说明](https://zhangdiyu.github.io/ClimbingBoard/) · [English](https://github.com/zhangdiyu/ClimbingBoard/blob/main/README.en.md) · [25 项功能验收表](https://github.com/zhangdiyu/ClimbingBoard/blob/main/VERIFICATION.md)

### 岩见 0.4.2 · Android 8+

下载 **ClimbingBoard-0.4.2.apk**，可直接覆盖安装同签名的旧版。请勿先卸载，以免丢失自定线路和训练数据。内置 11 个离线包、17 种布局。

- 兼容六组 Kilter 历史岩点角色编号。与 0.4.1 相同的数据库中，现可多解析 4,504 条线路，其中 Homewall 4,211 条。
- 训练计划支持重启后直接回到线路。已修复导入后重复计数、撤销进度、旧岩点重新加入队列、访客断网和多人编辑冲突等问题。
- 全量校验覆盖符合布局、角度和公开状态条件的 657,186 条候选线路。657,116 条可完整解析且具备起终点。66 条重复岩点记录被跳过，另 4 条缺起点或终点的线路不能点灯。

蓝牙实板、不同手机联机与真机相机仍待现场验证。非对称布局只预览镜像。历史通过文件导入，Strava 通过 TCX 手动上传，不包含云同步。

### Android beta

Install **ClimbingBoard-0.4.2.apk** directly over an earlier release signed with the same key. This build supports six sets of Kilter role codes and decodes 4,504 additional problems from the same offline data. A scan of 657,186 eligible climbs found 66 duplicate placements and four incomplete problems that cannot be lit.

Includes fixes for queue recovery, history imports, undo, custom climb edits, disconnected guests and conflicting edits. Physical boards, separate phones and camera capture still need field checks. Export TCX files for manual Strava upload. No cloud sync.
