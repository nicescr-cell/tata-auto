/**
 * 视觉识别模块（OpenCV 模板匹配）
 * - 支持按基准分辨率自动等比缩放模板（适配不同手机和模拟器）
 * - 支持归一化 ROI 搜索区域以提速并减少误触
 * - 统一缓存模板并在退出时安全 recycle
 */
var config = require("../config.js");
var templateDefs = require("../config/templates.js");
var logger = require("./logger.js");

var templateCache = {};
var currentScale = null;

function getAssetPath(filename) {
  return files.path("./assets/" + filename);
}

/**
 * 根据屏幕短边比例计算等比缩放系数，适配 16:9 模拟器与 20:9 全面屏手机
 */
function computeScale(screenW, screenH) {
  var refW = (config.referenceResolution && config.referenceResolution.width) || 720;
  var refH = (config.referenceResolution && config.referenceResolution.height) || 1280;
  var screenShort = Math.min(screenW, screenH);
  var refShort = Math.min(refW, refH);
  if (refShort <= 0) return 1.0;
  return screenShort / refShort;
}

function getOrLoadTemplate(key, screenW, screenH) {
  var def = templateDefs[key];
  if (!def) {
    logger.warn("未定义的模板键: " + key);
    return null;
  }

  var scale = computeScale(screenW, screenH);
  // 若屏幕分辨率发生变化（如横竖屏切换），清空旧缩放缓存
  if (currentScale !== null && Math.abs(currentScale - scale) > 0.01) {
    releaseAll();
  }
  currentScale = scale;

  if (templateCache.hasOwnProperty(key)) {
    return templateCache[key];
  }

  var fullPath = getAssetPath(def.file);
  if (!files.exists(fullPath)) {
    templateCache[key] = null;
    return null;
  }

  var raw = images.read(fullPath);
  if (!raw) {
    logger.error("无法读取模板文件: " + fullPath);
    templateCache[key] = null;
    return null;
  }

  if (Math.abs(scale - 1.0) > 0.01) {
    var scaled = images.scale(raw, scale, scale);
    raw.recycle();
    templateCache[key] = scaled;
  } else {
    templateCache[key] = raw;
  }

  return templateCache[key];
}

/**
 * 将归一化 ROI [rx, ry, rw, rh] 转换为 OpenCV 像素 region [x, y, w, h]
 */
function resolveRegion(regionDef, screenW, screenH) {
  if (!regionDef || regionDef.length !== 4) return null;
  var x = Math.max(0, Math.floor(regionDef[0] * screenW));
  var y = Math.max(0, Math.floor(regionDef[1] * screenH));
  var w = Math.min(screenW - x, Math.floor(regionDef[2] * screenW));
  var h = Math.min(screenH - y, Math.floor(regionDef[3] * screenH));
  if (w <= 0 || h <= 0) return null;
  return [x, y, w, h];
}

/**
 * 在当前截屏中匹配单个模板
 * 返回 { found, key, x, y, left, top, width, height, score }
 */
function findTemplate(screenImg, key, customOpts) {
  if (!screenImg) return { found: false, key: key };

  var def = templateDefs[key];
  if (!def) return { found: false, key: key };

  var screenW = screenImg.getWidth();
  var screenH = screenImg.getHeight();
  var tpl = getOrLoadTemplate(key, screenW, screenH);
  if (!tpl) return { found: false, key: key };

  var threshold =
    (customOpts && customOpts.threshold) ||
    def.threshold ||
    (config.vision && config.vision.defaultThreshold) ||
    0.8;

  var regionDef = (customOpts && customOpts.region) || def.region;
  var pixelRegion = resolveRegion(regionDef, screenW, screenH);

  // 确保模板尺寸不大于搜索区域
  var searchW = pixelRegion ? pixelRegion[2] : screenW;
  var searchH = pixelRegion ? pixelRegion[3] : screenH;
  if (tpl.getWidth() > searchW || tpl.getHeight() > searchH) {
    logger.warn("模板尺寸超出搜索区域: " + key);
    return { found: false, key: key };
  }

  var matchOpts = {
    threshold: threshold,
    max: 1
  };
  if (pixelRegion) {
    matchOpts.region = pixelRegion;
  }

  var t0 = Date.now();
  var matches = images.matchTemplate(screenImg, tpl, matchOpts);
  if (matches && matches.matches && matches.matches.length > 0) {
    var best = matches.best();
    var left = best.point.x;
    var top = best.point.y;
    var w = tpl.getWidth();
    var h = tpl.getHeight();
    var score = best.similarity;

    logger.debug(
      "命中模板 [" +
        key +
        "] score=" +
        score.toFixed(3) +
        " @(" +
        Math.round(left + w / 2) +
        "," +
        Math.round(top + h / 2) +
        ") " +
        (Date.now() - t0) +
        "ms"
    );

    return {
      found: true,
      key: key,
      x: Math.round(left + w / 2),
      y: Math.round(top + h / 2),
      left: left,
      top: top,
      width: w,
      height: h,
      score: score
    };
  }

  return { found: false, key: key };
}

/**
 * 按优先级依次匹配多个模板，返回第一个命中的结果
 */
function findFirstOf(screenImg, keys) {
  for (var i = 0; i < keys.length; i++) {
    var res = findTemplate(screenImg, keys[i]);
    if (res.found) return res;
  }
  return { found: false, key: null };
}

/**
 * 启动自检：列出缺失的必需模板与可选模板
 */
function inspectAssets() {
  var missingRequired = [];
  var missingOptional = [];
  var loadedCount = 0;

  for (var key in templateDefs) {
    if (!templateDefs.hasOwnProperty(key)) continue;
    var def = templateDefs[key];
    var exists = files.exists(getAssetPath(def.file));
    if (exists) {
      loadedCount += 1;
    } else if (def.required) {
      missingRequired.push({ key: key, file: def.file, desc: def.desc });
    } else {
      missingOptional.push({ key: key, file: def.file, desc: def.desc });
    }
  }

  return {
    loadedCount: loadedCount,
    missingRequired: missingRequired,
    missingOptional: missingOptional
  };
}

/**
 * 判断某个模板文件是否已存在
 */
function hasTemplate(key) {
  var def = templateDefs[key];
  if (!def) return false;
  return files.exists(getAssetPath(def.file));
}

/**
 * 释放所有缓存的模板 Bitmap
 */
function releaseAll() {
  for (var key in templateCache) {
    if (templateCache.hasOwnProperty(key) && templateCache[key]) {
      try {
        templateCache[key].recycle();
      } catch (e) {}
    }
  }
  templateCache = {};
  currentScale = null;
}

module.exports = {
  findTemplate: findTemplate,
  findFirstOf: findFirstOf,
  hasTemplate: hasTemplate,
  inspectAssets: inspectAssets,
  releaseAll: releaseAll
};
