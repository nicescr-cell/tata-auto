/**
 * 安全只读全链路自检脚本（零点击、零资源消耗）
 * 验证：持久 Root Shell + 前台守护 + Root 截屏 + AutoJs6 OpenCV 插件全模板离线正/负样本匹配
 */
var logger = require("./core/logger.js");
var rootShell = require("./core/root_shell.js");
var screen = require("./core/screen.js");
var vision = require("./core/vision.js");
var recovery = require("./router/recovery.js");

function testSample(label, filePath, keys) {
  if (!files.exists(filePath)) {
    logger.warn("[跳过] 样本不存在: " + filePath);
    return;
  }
  var img = images.read(filePath);
  if (!img) {
    logger.error("[失败] 无法读取样本: " + filePath);
    return;
  }
  try {
    var parts = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var m = vision.findTemplate(img, k);
      if (m.found) {
        parts.push(k + "=HIT(" + m.score.toFixed(3) + " @" + m.x + "," + m.y + ")");
      } else {
        parts.push(k + "=miss");
      }
    }
    logger.info("[样本:" + label + "] " + parts.join(" | "));
  } finally {
    img.recycle();
  }
}

function runSelfTest() {
  logger.info("===== 开始安全只读全链路自检（零点击） =====");

  if (!rootShell.verifyRoot()) {
    toast("自检失败：未获得 Root 权限");
    return;
  }

  var size = screen.getScreenSize();
  logger.info("自检-分辨率: " + size.width + "x" + size.height);
  logger.info("自检-前台包名: " + (recovery.getForegroundPackage() || "未知"));

  var check = vision.inspectAssets();
  logger.info(
    "自检-模板就绪: " +
      check.loadedCount +
      " 个，缺失必需: " +
      check.missingRequired.length +
      " 个"
  );

  // 1. 实时 Root 截屏验证
  var liveOk = screen.withScreen(function (img) {
    logger.info("自检-Root实时截屏成功: " + img.getWidth() + "x" + img.getHeight());
    return true;
  });

  // 2. 离线真实截图 OpenCV 矩阵测试（正样本 + 负样本）
  var dir = "/sdcard/Download/tata_captures/";
  var allKeys = [
    "rally_alert",
    "btn_join_rally",
    "page_rally_list",
    "btn_list_close",
    "btn_gold_rush_entry"
  ];
  testSample("主城页", dir + "_test_00_home.png", allKeys);
  testSample("无总攻夺金页", dir + "_test_01_empty_map.png", allKeys);
  testSample("有总攻地图1", dir + "_test_10_rally_map1.png", allKeys);
  testSample("总攻列表(双參與)", dir + "_test_11_rally_list.png", allKeys);
  testSample("总攻列表(1已申請+1參與)", dir + "_test_12_half_joined.png", allKeys);
  testSample("有总攻地图2(换头像)", dir + "_test_13_rally_map2.png", allKeys);

  logger.info("===== 安全只读自检完成 (liveOk=" + liveOk + ") =====");
  toast(liveOk ? "全链路只读自检完成！请查看日志结果" : "自检异常，请查看日志");

  vision.releaseAll();
  rootShell.close();
}

try {
  runSelfTest();
} catch (e) {
  logger.error("自检抛出异常: " + e + (e && e.stack ? "\n" + e.stack : ""));
  toast("自检异常: " + e);
}
