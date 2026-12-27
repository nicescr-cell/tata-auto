/**
 * Root 截屏模块
 * 免 MediaProjection 弹窗授权，复用持久 su 管道执行 screencap，
 * 并提供 withScreen() 自动释放 Bitmap 防止长时挂机内存溢出。
 */
var config = require("../config.js");
var logger = require("./logger.js");
var rootShell = require("./root_shell.js");

var cachedFramePath = null;
var lastWidth = 0;
var lastHeight = 0;

function pad2(n) {
  return n < 10 ? "0" + n : "" + n;
}

function getFramePath() {
  if (cachedFramePath) return cachedFramePath;
  try {
    var cacheDir = context.getCacheDir().getAbsolutePath();
    cachedFramePath = cacheDir + "/tata_frame.png";
  } catch (e) {
    cachedFramePath = "/data/local/tmp/tata_frame.png";
  }
  return cachedFramePath;
}

/**
 * 抓取当前屏幕并返回 AutoX.js ImageWrapper（调用方必须负责 recycle！）
 */
function captureImage() {
  var t0 = Date.now();
  var framePath = getFramePath();
  var res = rootShell.exec(
    'screencap -p "' + framePath + '" && chmod 644 "' + framePath + '"'
  );
  if (res.code !== 0) {
    logger.error("Root 截屏失败 (code=" + res.code + "): " + res.output);
    return null;
  }

  var img = images.read(framePath);
  if (!img) {
    logger.error("读取截屏缓存失败: " + framePath);
    return null;
  }

  lastWidth = img.getWidth();
  lastHeight = img.getHeight();
  logger.debug(
    "截屏完成 " + lastWidth + "x" + lastHeight + " (" + (Date.now() - t0) + "ms)"
  );
  return img;
}

/**
 * 安全执行一帧识别逻辑，无论是否抛异常都会回收截屏 ImageWrapper
 */
function withScreen(callback) {
  var img = captureImage();
  if (!img) return null;
  try {
    return callback(img);
  } finally {
    try {
      img.recycle();
    } catch (e) {}
  }
}

/**
 * 采集一张无压缩原图到 captureDir，供制作模板图使用
 */
function saveSnapshot(tag) {
  var dir = (config.debug && config.debug.captureDir) || "/sdcard/Download/tata_captures";
  files.ensureDir(dir + "/.keep");

  var now = new Date();
  var stamp =
    now.getFullYear() +
    pad2(now.getMonth() + 1) +
    pad2(now.getDate()) +
    "_" +
    pad2(now.getHours()) +
    pad2(now.getMinutes()) +
    pad2(now.getSeconds());

  var suffix = tag ? "_" + tag : "";
  var targetPath = dir + "/tata_" + stamp + suffix + ".png";

  var res = rootShell.exec(
    'screencap -p "' + targetPath + '" && chmod 644 "' + targetPath + '"'
  );
  if (res.code !== 0) {
    logger.error("保存原图截图失败: " + res.output);
    return null;
  }

  // 读取一次尺寸以方便确认分辨率
  var sizeInfo = "";
  var tmp = images.read(targetPath);
  if (tmp) {
    lastWidth = tmp.getWidth();
    lastHeight = tmp.getHeight();
    sizeInfo = " (" + lastWidth + "x" + lastHeight + ")";
    tmp.recycle();
  }

  logger.info("已采集原图" + sizeInfo + ": " + targetPath);
  return targetPath;
}

/**
 * 获取最近一次截屏得到的屏幕尺寸，若尚未截屏则通过 wm size 查询
 */
function getScreenSize() {
  if (lastWidth > 0 && lastHeight > 0) {
    return { width: lastWidth, height: lastHeight };
  }
  var res = rootShell.exec("wm size");
  if (res.code === 0 && res.output) {
    var match = res.output.match(/(\d+)x(\d+)/g);
    if (match && match.length > 0) {
      // 取最后一行（若存在 Override size 会排在 Physical size 后面）
      var parts = match[match.length - 1].split("x");
      lastWidth = parseInt(parts[0], 10);
      lastHeight = parseInt(parts[1], 10);
      return { width: lastWidth, height: lastHeight };
    }
  }
  return { width: device.width || 720, height: device.height || 1280 };
}

module.exports = {
  captureImage: captureImage,
  withScreen: withScreen,
  saveSnapshot: saveSnapshot,
  getScreenSize: getScreenSize
};
