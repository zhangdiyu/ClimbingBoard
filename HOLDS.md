# 岩点坐标与灯位

`assets/holds.js` 离线保存 17 个布局的 6,251 条岩点到灯位的对应关系。同一个岩点在不同尺寸上的灯号可能不同，因此按布局分别计数。表内数量来自上游公开数据，尚未逐一上墙验证。

| 键 | 板型 | 布局 ID / 尺寸 ID | 岩点组 ID | 可选位置 |
|---|---|---|---|---:|
| ko | Kilter Original 12×12，带踢脚板 | 1 / 10 | 1, 20 | 476 |
| k16 | Kilter Original 16×12 | 1 / 28 | 1, 20 | 641 |
| k8 | Kilter Original 8×12 | 1 / 8 | 1, 20 | 311 |
| k14 | Kilter Original 12×14 | 1 / 7 | 1, 20 | 527 |
| kh | Kilter Homewall 10×12 Full Ride | 8 / 25 | 26, 27, 28, 29 | 499 |
| tm | TB2 Mirror 12×12 | 10 / 6 | 12, 13 | 498 |
| ts | TB2 Spray 12×12 | 11 / 6 | 12, 13 | 498 |
| t1 | TB1 全板 | 9 / 1 | 8, 9, 10, 11 | 303 |
| tm8 | TB2 Mirror 8×12 | 10 / 8 | 12, 13 | 328 |
| tm16 | TB2 Mirror 16×12 | 10 / 10 | 12, 13, 14, 15 | 690 |
| ts16 | TB2 Spray 16×12，限中间两套岩点 | 11 / 10 | 12, 13 | 498 |
| m16 | MoonBoard 2016 | 2 / 1 | 2, 3, 4 | 140 |
| m17 | MoonBoard Masters 2017 | 4 / 1 | 11, 12, 13, 14, 15, 16 | 198 |
| m19 | MoonBoard Masters 2019 | 5 / 1 | 17, 18, 19, 20, 21, 22, 23 | 198 |
| m24 | MoonBoard 2024 | 3 / 1 | 5, 6, 7, 8, 9, 10 | 198 |
| mm20 | Mini MoonBoard 2020 | 6 / 1 | 24, 25, 26, 27 | 120 |
| mm25 | Mini MoonBoard 2025 | 7 / 1 | 28, 29, 30, 31 | 128 |

## 怎样使用

用 `window.WALLS[布局键]` 读取墙。每个 `hold` 包含字符串 `id`、岩点组编号 `set`、坐标 `x`、`y`、从零开始的物理灯位 `led`，以及镜像岩点 ID `mirror`。没有对应镜像时该值为 `null`。屏幕坐标原点在左上角，向右、向下为正，按 `x / width` 和 `y / height` 等比渲染。画面只展示位置，岩点外形和旋转方向不在表中。

```js
const wall = window.WALLS.ko;
const holds = wall.parse('p1447r12p1073r13p1395r14');
if (holds) console.log(holds.map(h => [h.id, h.led, h.role]));
```

调用 `wall.parse(frames)` 时只传一条静态线路的单帧，格式为连续的 `p{岩点ID}r{角色编号}`。返回带有 `role` 的位置数组，角色为 `start`、`hand`、`finish` 或 `foot`。遇到空值、重复岩点、未知位置、非法角色或多帧分隔符，整帧返回 `null`。该函数仅负责解析和查表，界面应另行确认起点、终点和现场板型，在用户要求时才发送。

## 映射依据与限制

- Kilter 和 Tension 使用上游尺寸边界内、属于已选岩点组且存在 LED 映射的 placement ID。坐标单位沿用原表的英寸，横坐标减去左边界，纵坐标用上边界减去原值。灯位原样保留，允许编号不连续。
- Kilter Original 与 Homewall 均可读取 12–15、20–23、24–27、28–31、32–35 和 42–45 六组角色编号。每组依次表示起点、手点、终点、脚点，同一帧可以混用不同组的编号。36–41 属于颜色模式，没有起终点语义，不能用在这里。新建或重新保存线路时，Original 写入 12–15，Homewall 写入 42–45。Tension 可读取 1–4 和 5–8，写入 1–4。`wall.roles` 用于读取，`wall.roleCodes` 指定写入编号。别名不会改变任何灯位，也不会放宽重复岩点或跨布局点位的检查。
- TB2 Mirror 12×12 和 8×12 仅取木点与塑料点两组。上游 LED 表另有 22 个和 8 个扩展组条目，未并入普通尺寸。TB2 Spray 16×12 只提供中央的 498 个点位，使用该尺寸自身的 LED 表。外侧扩展区缺少公开映射，不能选取。Spray 只有部分点有几何对应位置，整线镜像只适用于 TB1 和 TB2 Mirror。
- MoonBoard 只列出上游岩点组表中有岩点的格子。2017 与 2019 的附加螺丝脚点组保留在 `sets` 中，没有独立灯号。可点亮角色为 42、43、44，依次为起点、手点、终点。格子名为 `coord`，如 G2。面板上每格宽高为 1。标准板 11×18，Mini 11×12，目录中 Mini 也使用尺寸 ID 1。
- MoonBoard 从左下 A1 起按行编号，岩点 ID 为 `1 + 11 × 行号 + 列号`，其中行号与列号从零开始。灯带从 A 列向上，B 列向下，逐列交替。灯号为 `列号 × rows + 列内偏移`，偶数列偏移为行号，奇数列偏移为 `rows - 1 - 行号`。例如标准板 B1 的灯号是 35，Mini B1 是 23。不同控制器的协议、额外灯带与灯位安装方向仍需现场核对。

## 来源与许可

数据取自 [Boardsesh 开源仓库](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/README.md) 的提交 `b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751`。保留上游贡献者署名，采用 [Apache License 2.0](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/LICENSE)。完整许可证随 `assets/holds.js` 一同打包。本地改动包括筛选布局和点组、换算屏幕坐标、压缩为 36 进制字段、合并位置与灯位表，并添加单帧解析器。此静态地图不依赖上游托管服务，也不包含上游岩点插画或用户线路。品牌名仅说明硬件兼容性。

- [Kilter 坐标](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/board-constants/src/generated/hole-placements/kilter.cjs)、[Tension 坐标](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/board-constants/src/generated/hole-placements/tension.cjs)、[尺寸与点组](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/board-constants/src/generated/product-sizes-data.ts)、[LED 映射](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/board-constants/src/generated/led-placements-data.ts)、[岩点角色](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/board-constants/src/hold-states.ts)
- [MoonBoard 各代格点表](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/shared/board-config/src/generated/moonboard-cell-sets.ts)、[坐标和帧格式](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/shared/board-config/src/moonboard-config.ts)、[布局与尺寸](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/shared/board-config/src/moonboard-metadata.ts)、[公开灯位规范第 5.3 节](https://github.com/boardsesh/boardsesh/blob/b06da3ebbd3ab5b7ca2259a87ad2106b6f7e2751/packages/shared/moonboard-ble-protocol/docs/MOONBOARD_BLUETOOTH_PROTOCOL_SPEC.md)

在项目根目录运行 `node tests/HoldsTest.js`。测试会核对每个布局压缩前的坐标与灯位摘要、逐点唯一性、镜像关系、标准板和 Mini 的蛇形灯位，以及非法帧整段拒绝的行为。
