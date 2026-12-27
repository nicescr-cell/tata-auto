/**
 * 前台守护与异常弹窗恢复模块
 */
var config = require("../config.js");
var logger = require("../core/logger.js");
var rootShell = require("../core/root_shell.js");
var touch = require("../core/touch.js");
var vision = require("../core/vision.js");

/**
 * 通过 Root dumpsys 获取当前前台应用包名（兼容 Android 9 ~ 15）
 */
function getForegroundPackage() {
  var res = rootShell.exec(
    "dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp'"
  );
  if (res.code === 0 && res.output) {
    var m = res.output.match(/([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)\//);
    if (m && m[1]) {
      return m[1];
    }
  }

  // 兜底查询 resumed activity
  var res2 = rootShell.exec(
    "dumpsys activity activities 2>/dev/null | grep -E 'topResumedActivity|mResumedActivity'"
  );
  if (res2.code === 0 && res2.output) {
    var m2 = res2.output.match(/([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)\//);
    if (m2 && m2[1]) {
      return m2[1];
    }
  }
  return "";
}

/**
 * 确保《塔塔冒险队》国际服处于前台
 * 返回 true 表示已在前台，false 表示刚刚触发了拉起操作（调用方应等待加载）
 */
function ensureGameForeground() {
  var targetPkg = config.game && config.game.packageName;
  if (!targetPkg) return true;

  var currentPkg = getForegroundPackage();
  if (currentPkg === targetPkg) {
    return true;
  }

  logger.warn("游戏未在前台 (当前: " + (currentPkg || "未知") + ")");
  if (!config.game.autoLaunch) {
    return false;
  }

  logger.info("正在拉起国际服客户端: " + targetPkg);
  rootShell.exec(
    "monkey -p " + targetPkg + " -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1"
  );
  return false;
}

/**
 * 检测并处理总攻结算、断线重连、提示确认、遮罩关闭等常见弹窗
 */
function handlePopups(screenImg) {
  // 优先安全处理「總攻完成！」结算弹窗：必须先命中标题才点「確定」，杜绝误点消费类弹窗的確定按钮
  var rallyDone = vision.findTemplate(screenImg, "page_rally_finished");
  if (rallyDone.found) {
    var okBtn = vision.findTemplate(screenImg, "btn_rally_finished_ok");
    if (okBtn.found) {
      logger.info(
        "检测到「總攻完成！」结算弹窗 (score=" +
          rallyDone.score.toFixed(2) +
          ")，点击「確定」关闭"
      );
      touch.tapMatch(okBtn, "btn_rally_finished_ok");
      return { handled: true, key: "rally_finished_ok" };
    }
  }

  var hit = vision.findFirstOf(screenImg, [
    "popup_reconnect",
    "popup_confirm",
    "popup_close"
  ]);

  if (!hit.found) {
    return { handled: false, key: null };
  }

  logger.info("检测到弹窗 [" + hit.key + "]，执行自动处理");
  touch.tapMatch(hit, hit.key);
  return { handled: true, key: hit.key };
}

/**
 * 安全防线：检测是否弹出涉及消耗红宝石/弹珠/购买补充资源的界面
 * 命中后调用方必须立刻暂停任务，绝不点击确认
 */
function detectResourceSpendGuard(screenImg) {
  var hit = vision.findTemplate(screenImg, "guard_spend_resource");
  if (hit.found) {
    logger.error(
      "【安全拦截】检测到疑似消耗红宝石/弹珠等游戏资源的弹窗 (score=" +
        hit.score.toFixed(2) +
        ")，已禁止操作并暂停任务！"
    );
    return { blocked: true, match: hit };
  }
  return { blocked: false, match: null };
}

module.exports = {
  getForegroundPackage: getForegroundPackage,
  ensureGameForeground: ensureGameForeground,
  handlePopups: handlePopups,
  detectResourceSpendGuard: detectResourceSpendGuard
};
