[中文使用指南](https://zhangdiyu.github.io/ClimbingBoard/) · [English](https://github.com/zhangdiyu/ClimbingBoard/blob/main/README.en.md) · [功能验收表](https://github.com/zhangdiyu/ClimbingBoard/blob/main/VERIFICATION.md)

### 岩见 0.4.1 · Android 8+

下载 **ClimbingBoard-0.4.1.apk**，直接覆盖安装原签名的 0.4.0。不要先卸载，以免丢失本机数据。11 个离线包和 17 种布局保持不变。

- 训练计划可以在重启后直接回到待爬线路，撤销刚刚推进计划的尝试时同步回退。修复同一条导入历史再次记录时重复计数，以及补全岩点图后恢复备份的冲突。
- 从旧日志打开已改过的自定义线路，会提示并使用当前岩点，避免把旧灯位重新加入合集和队列。
- 访客断网时隐藏旧队列，90 秒内可自动恢复。对同一版本的并发修改发生冲突时，未生效的一方会看到重试提示。

蓝牙实板点灯、不同手机联机和相机仍待现场验证。非对称布局仅镜像预览。历史通过文件导入，Strava 通过 TCX 手动上传，不包含云同步。

### Android beta

Install **ClimbingBoard-0.4.1.apk** over the original 0.4.0 to keep your local data. This update restores queued plans after a restart, corrects attempt undo and imported history, and prevents stale hold data from returning through old log entries. Disconnected guests cannot edit stale queues. Conflicting edits prompt a retry.

Physical boards, separate phones and cameras still need field checks. Import compatible history files locally and upload exported TCX files manually. No cloud sync.
