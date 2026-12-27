/**
 * Root 触控输入模块
 * 通过持久 su 进程调用系统 input tap / swipe / keyevent，
 * 附带微小随机偏移与最小点击间隔保护。
 */
var config = require("../config.js");
var logger = require("./logger.js");
var rootShell = require("./root_shell.js");
var screen = require("./screen.js");

var lastTapTime = 0;

function clamp(val, min, max) {
  if (val < min) return min;
  if (val > max) return max;
  return val;
}

function randomOffset(maxJitter) {
  if (!maxJitter || maxJitter <= 0) return 0;
  return Math.floor(Math.random() * (maxJitter * 2 + 1)) - maxJitter;
}

function waitMinInterval() {
  var minGap = (config.touch && config.touch.minTapIntervalMs) || 300;
  var elapsed = Date.now() - lastTapTime;
  if (elapsed < minGap) {
    sleep(minGap - elapsed);
  }
}

/**
 * 点击屏幕绝对坐标（像素）
 */
function tap(x, y, label) {
  waitMinInterval();

  var size = screen.getScreenSize();
  var jitter = (config.touch && config.touch.jitterPx) || 0;
  var tx = clamp(Math.round(x + randomOffset(jitter)), 1, size.width - 1);
  var ty = clamp(Math.round(y + randomOffset(jitter)), 1, size.height - 1);

  var res = rootShell.exec("input tap " + tx + " " + ty);
  lastTapTime = Date.now();

  if (res.code !== 0) {
    logger.error("点击失败 (" + tx + "," + ty + "): " + res.output);
    return false;
  }
  logger.debug("点击 " + (label || "") + " @(" + tx + ", " + ty + ")");
  return true;
}

/**
 * 点击视觉识别结果中心点
 */
function tapMatch(matchResult, label) {
  if (!matchResult || !matchResult.found) return false;
  return tap(matchResult.x, matchResult.y, label || matchResult.key);
}

/**
 * 按归一化比例点击屏幕（例如 rx=0.5, ry=0.9 表示底部居中）
 */
function tapRatio(rx, ry, label) {
  var size = screen.getScreenSize();
  return tap(size.width * rx, size.height * ry, label);
}

/**
 * 滑动屏幕
 */
function swipe(x1, y1, x2, y2, durationMs) {
  waitMinInterval();
  var dur = durationMs || 350;
  var cmd =
    "input swipe " +
    Math.round(x1) +
    " " +
    Math.round(y1) +
    " " +
    Math.round(x2) +
    " " +
    Math.round(y2) +
    " " +
    Math.round(dur);
  var res = rootShell.exec(cmd);
  lastTapTime = Date.now();
  return res.code === 0;
}

/**
 * 发送系统返回键
 */
function pressBack() {
  waitMinInterval();
  var res = rootShell.exec("input keyevent 4");
  lastTapTime = Date.now();
  return res.code === 0;
}

module.exports = {
  tap: tap,
  tapMatch: tapMatch,
  tapRatio: tapRatio,
  swipe: swipe,
  pressBack: pressBack
};
