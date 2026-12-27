/**
 * 《塔塔冒险队》自动化工具入口（国际服 · AutoX.js Root 模式）
 * 第一阶段功能：自动参加夺金总攻（默认编队直接确认）
 *
 * 运行特点：
 * - 不需要无障碍权限
 * - 不需要 MediaProjection 录屏弹窗授权
 * - 复用单个持久 su 进程完成截屏、触控与前台守护
 */
var config = require("./config.js");
var logger = require("./core/logger.js");
var rootShell = require("./core/root_shell.js");
var screen = require("./core/screen.js");
var vision = require("./core/vision.js");
var GoldRushRallyTask = require("./tasks/gold_rush_rally.js");
var FloatyPanel = require("./ui/floaty_panel.js");

var workerThread = null;
var stopRequested = false;
var rallyTask = new GoldRushRallyTask();
var panel = null;

function sleepInterruptible(ms) {
  var end = Date.now() + ms;
  while (!stopRequested && Date.now() < end) {
    var remain = end - Date.now();
    sleep(remain > 250 ? 250 : Math.max(10, remain));
  }
}

function startTask() {
  if (workerThread && workerThread.isAlive()) {
    return;
  }

  // 启动前自检必需模板是否已放入 assets/
  var check = vision.inspectAssets();
  if (check.missingRequired.length > 0) {
    var missingNames = [];
    for (var i = 0; i < check.missingRequired.length; i++) {
      missingNames.push(check.missingRequired[i].file);
    }
    var msg = "缺少必需模板: " + missingNames.join(", ");
    logger.warn(msg);
    logger.info("请先点击悬浮窗「截原图」采集游戏界面截图，再裁剪模板放入 assets/");
    toast(msg);
    if (panel) panel.setStatus("缺少模板图");
    return;
  }

  stopRequested = false;
  if (panel) {
    panel.setRunning(true);
    panel.setStatus("巡检启动中");
  }
  logger.info("开始运行【自动参加夺金总攻】（国际服默认编队模式）");

  workerThread = threads.start(function () {
    try {
      while (!stopRequested) {
        var res = rallyTask.tick(function () {
          return stopRequested;
        });

        if (panel && res) {
          panel.setStatus(res.status, res.joinCount);
        }

        if (res && res.pauseTask) {
          stopRequested = true;
          toast("安全拦截：检测到疑似资源消耗弹窗，已自动暂停！");
          break;
        }

        if (stopRequested) break;
        sleepInterruptible((res && res.nextDelayMs) || 3000);
      }
    } catch (e) {
      logger.error("任务循环异常: " + e);
      if (panel) panel.setStatus("运行异常");
    } finally {
      if (panel) {
        panel.setRunning(false);
        if (stopRequested) {
          panel.setStatus("已暂停");
        }
      }
      logger.info("自动参加夺金总攻已停止");
    }
  });
}

function stopTask() {
  stopRequested = true;
  if (panel) {
    panel.setRunning(false);
    panel.setStatus("正在停止...");
  }
}

function captureForAssets() {
  if (panel) panel.setStatus("正在截原图...");
  // 短暂延迟 300ms 避开按钮点击高亮
  sleep(300);
  var saved = screen.saveSnapshot("raw");
  if (saved) {
    toast("原图已保存:\n" + saved);
    if (panel) panel.setStatus("截原图成功");
  } else {
    toast("截屏失败，请检查 Root 与存储权限");
    if (panel) panel.setStatus("截原图失败");
  }
}

function cleanupAndExit() {
  stopRequested = true;
  if (workerThread && workerThread.isAlive()) {
    try {
      workerThread.interrupt();
    } catch (e) {}
  }
  vision.releaseAll();
  if (panel) panel.close();
  rootShell.close();
  exit();
}

function bootstrap() {
  logger.info("========== 塔塔冒险队自动化 v0.1.0 ==========");

  // 1. 校验 Root 权限（只申请一次持久 su）
  if (!rootShell.verifyRoot()) {
    toast("未获取到 Root 权限，请在 Magisk/模拟器中允许 AutoX.js 获取 Root");
    exit();
    return;
  }

  // 2. 通过 Root 自动尝试授予悬浮窗权限（减少手动设置）
  rootShell.grantOverlayPermission();

  var size = screen.getScreenSize();
  logger.info(
    "当前设备分辨率: " +
      size.width +
      "x" +
      size.height +
      " | 模板基准: " +
      config.referenceResolution.width +
      "x" +
      config.referenceResolution.height
  );

  // 3. 检查模板资源状态
  var check = vision.inspectAssets();
  logger.info(
    "模板扫描完成：已就绪 " +
      check.loadedCount +
      " 个，缺失必需 " +
      check.missingRequired.length +
      " 个"
  );
  if (check.missingRequired.length > 0) {
    logger.warn("当前尚缺少必需模板图，请先用悬浮窗「截原图」按钮采集界面截图。");
  }

  // 4. 显示悬浮窗控制台
  panel = new FloatyPanel({
    onStart: startTask,
    onStop: stopTask,
    onCapture: captureForAssets,
    onExit: cleanupAndExit
  });
  panel.show();

  if (check.missingRequired.length > 0) {
    panel.setStatus("待采集模板图");
  } else {
    panel.setStatus("已就绪，点启动运行");
  }

  events.on("exit", function () {
    stopRequested = true;
    vision.releaseAll();
    if (panel) panel.close();
    rootShell.close();
  });

  // 保持主线程存活以响应悬浮窗事件
  setInterval(function () {}, 60000);
}

bootstrap();
