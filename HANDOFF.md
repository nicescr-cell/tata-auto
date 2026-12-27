# 《塔塔冒险队》自动化工具 — 本地会话跟进交接包

> 本资料包用于无缝切换到**本机桌面端新会话**。请直接复制下方「一、一键接管提示词」发给新的本地会话（同时可附上配套的 [tata_auto_source_bundle.md](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/fbbea77f-1336-46e3-84ce-6ace4a21c4d3/tata_auto_source_bundle.md) 源码包，让本地 Agent 直接落地并立即对接你本机打开的模拟器）。

---

## 一、一键接管提示词（直接复制发给新本地会话）

```text
请接管我之前规划并已搭建好骨架的《塔塔冒险队》安卓自动化工具项目，并在当前本地环境继续推进落地。

【一、已确认的核心需求】
1. 目标游戏：《塔塔冒险队》国际服（Google Play 包名：com.farlightgames.pgame.gp）。
2. 运行环境：直接运行在已 Root 的安卓手机或本机安卓模拟器内（我本机现在已经打开了模拟器和游戏）。
3. 技术方案：AutoX.js（Root 模式），严禁依赖无障碍服务（AccessibilityService），也不使用 MediaProjection 录屏弹窗；全部通过单个持久 su 进程完成 screencap 截屏、input tap 触控和 dumpsys 前台守护。
4. 第一阶段功能：自动参加「海岛夺金 - 总攻」。规则为：检测到队友发起总攻就自动加入，加入时直接使用默认编队点确认出击，不需要判断饮料/疲劳或切换编队。

【二、最高优先级安全红线（严格遵守）】
- 你在通过 ADB 操控我的模拟器或调试脚本时，**严格禁止消耗任何游戏资源**，包括但不限于：红宝石、弹珠、道具、付费/货币购买、补充体力/饮料等！
- 采集「默认编队确认页」截图时，只允许停留在确认页截屏，截图完成后必须点返回/关闭，除非我明确同意，否则不要在调试阶段点击任何会消耗资源的最终确认按钮。
- 脚本已设计 Priority 0 级别的资源消耗安全拦截（guard_spend_resource.png），检测到疑似消费红宝石/弹珠/购买补充等弹窗时必须直接暂停，绝不点击确认。

【三、你需要立刻执行的下一步】
1. 在本机检测已打开的安卓模拟器端口并通过 `adb devices` 连接（检查设备是否已 Root、获取屏幕分辨率，确认游戏 com.farlightgames.pgame.gp 在前台）。
2. 在我本地工作目录恢复已设计好的 `tata-auto` 项目骨架代码（我已附带完整源码包，或者你按下方架构落地）。
3. 按需在模拟器中检查/安装 AutoX.js（如未安装则协助安装并授予 Root 权限）。
4. 在**严格不消耗任何游戏资源**的前提下，通过 `adb exec-out screencap -p` 采集海岛夺金总攻流程所需原图：
   - 夺金界面队友发起总攻提示（生成 `assets/rally_alert.png`）
   - 总攻列表高亮可加入按钮（生成 `assets/btn_join_rally.png`）
   - 默认编队确认出击页面（生成 `assets/btn_confirm_deploy.png`）
   - （可选）列表标题/关闭按钮、断线重连、队伍已满提示、资源消费拦截弹窗（`guard_spend_resource.png`）
5. 按实际模拟器分辨率更新 `config.js` 的 `referenceResolution`，精准裁剪模板图到 `assets/`，校准 `config/templates.js` 的 ROI 区域，并在模拟器内推送部署到 AutoX.js 完成安全模式验证与联调。

请先检测本机 ADB 连接状态与模拟器分辨率，向我汇报后再动手操作游戏界面。
```

---

## 二、已确认技术规格与决策摘要

| 项目 | 已确认决策 |
| :--- | :--- |
| **游戏客户端** | 《塔塔冒险队》国际服（`com.farlightgames.pgame.gp`） |
| **目标设备** | 已 Root 的安卓手机或本机安卓模拟器 |
| **技术栈** | AutoX.js（Rhino ES5 兼容 JS），支持直接运行或打包为独立 APK |
| **权限策略** | **免无障碍、免 MediaProjection**；复用单个持久 `su` 进程执行 `screencap` / `input tap` / `dumpsys`（避免 Magisk 反复弹窗） |
| **第一阶段目标** | 自动参加夺金总攻：巡检队友发起总攻 → 点击加入 → 400ms 高频轮询默认编队确认页 → 点击确认出击 |
| **安全红线** | 严格禁止消耗任何游戏资源（红宝石、弹珠等）；脚本内置 Priority 0 `guard_spend_resource` 拦截机制，命中立即暂停 |
| **边界原则** | 纯 UI 视觉识别与模拟点击，不读写内存、不抓包、不绕过验证码/安全校验 |

---

## 三、已完成代码架构（14 个文件均已通过语法校验）

当前骨架已全部编写完成（详见配套源码包 `tata_auto_source_bundle.md`）：

```text
tata-auto/
├── project.json              # AutoX.js 项目清单（支持一键打包 APK）
├── main.js                   # 启动入口：Root 校验、悬浮窗自授权、模板自检、主循环与安全暂停
├── config.js                 # 全局配置（包名、基准分辨率、轮询间隔、匹配阈值、截图目录）
├── config/
│   └── templates.js          # 模板清单（含 Priority 0 资源消费拦截模板 + 3 张必需 + 6 张可选）
├── core/
│   ├── logger.js             # 控制台 + 本地文件 + 悬浮窗实时回显日志
│   ├── root_shell.js         # 单个持久且线程安全的 Java ProcessBuilder("su") 封装
│   ├── screen.js             # Root screencap 截屏、withScreen() 自动回收 Bitmap、原图采集
│   ├── touch.js              # Root input tap/swipe（带随机小偏移与防连点冷却）
│   └── vision.js             # OpenCV 模板匹配 + 跨分辨率短边等比缩放 + 归一化 ROI
├── router/
│   └── recovery.js           # 前台守护（dumpsys）、弹窗处理、detectResourceSpendGuard()
├── tasks/
│   └── gold_rush_rally.js    # 优先级状态机：拦截(P0) > 编队确认(P1) > 弹窗(P2) > 加入(P3+高频确认) > 提醒(P4) > 列表(P5) > 主城入口(P6)
├── ui/
│   └── floaty_panel.js       # 悬浮窗控制条（启动/暂停、一键截原图、实时日志、参加次数）
├── assets/
│   └── README.md             # 模板裁剪清单与注意事项
└── README.md                 # 部署与使用指南
```

---

## 四、本地会话实操检查清单（给本地 Agent 参考）

1. **ADB 连接常见模拟器默认端口**（若 `adb devices` 为空可按本机模拟器探测）：
   - MuMu 模拟器 12：`127.0.0.1:16384`（多开递增 32）
   - 雷电模拟器：`127.0.0.1:5555` / `emulator-5554`
   - BlueStacks / 夜神：`127.0.0.1:5555` / `127.0.0.1:62001`
2. **确认 Root 可用性**：`adb shell su -c id` 应返回 `uid=0(root)`。
3. **采集原图命令**：`adb exec-out screencap -p > captures/01_gold_rush.png`（无损原图，零操作风险）。
4. **模板裁剪与验证**：
   - 使用 Python OpenCV (`cv2.matchTemplate`) 在本地原图上做离屏匹配测试并绘制匹配红框确认无误触，再推入模拟器。
   - **特别注意**：`btn_join_rally.png` 需采用彩色模板匹配，确保不会误点灰掉的“已满/已加入”按钮；若遇到饮料不足弹出红宝石购买提示，务必将该弹窗特征裁为 `assets/guard_spend_resource.png`。
5. **推送到模拟器 AutoX.js**：`adb push tata-auto /sdcard/脚本/tata-auto`（或用户指定的 AutoX.js 工作目录）。
