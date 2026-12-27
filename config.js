/**
 * 全局配置文件（国际服 Root 模式）
 * 可按你的设备分辨率与习惯随时调整
 */
module.exports = {
  // 游戏信息（国际服 Google Play 包名）
  game: {
    packageName: "com.farlightgames.pgame.gp",
    // 若游戏未在前台，是否自动拉起
    autoLaunch: true,
    // 拉起游戏后的等待时间（毫秒）
    launchWaitMs: 6000
  },

  // 基准分辨率：制作 assets/ 模板图时所用截图的宽与高
  // 脚本运行时会自动按当前设备分辨率等比缩放模板图
  referenceResolution: {
    width: 1080,
    height: 1920
  },

  // 夺金总攻任务参数
  rally: {
    // 巡检周期（毫秒）：未发现总攻时的休眠间隔
    pollIntervalMs: 3000,
    // 执行点击后的短等待（等待界面动画切换）
    actionDelayMs: 900,
    // 成功点击參與/确认出击后的冷却时间，避免动画期间重复点击
    postJoinCooldownMs: 1400,
    // 默认编队页面等待按钮出现的超时时间（毫秒）
    confirmTimeoutMs: 5000,
    // 列表/详情页无剩余可加入总攻时，是否自动点返回/关闭回到地图继续巡检
    closeEmptyList: true,
    // 关闭已申请总攻后，同一坐标「總攻!」气泡的复查冷却时间（毫秒），防反复开关弹窗
    sameSpotCooldownMs: 15000,
    // 判定为「同一地块气泡」的像素距离阈值
    sameSpotRadiusPx: 140,
    // 连续未知界面达到该次数后，尝试一次安全返回或提示
    maxUnknownStreak: 20
  },

  // 图像匹配默认参数
  vision: {
    // OpenCV 模板匹配默认置信度阈值（0 ~ 1，建议 0.78 ~ 0.88）
    defaultThreshold: 0.80,
    // 是否在匹配时优先使用灰度以外的彩色通道（默认 false 即标准彩色匹配，可区分灰掉的不可点按钮）
    grayscale: false
  },

  // 触控参数
  touch: {
    // 点击坐标随机偏移范围（像素），避免每次精确落在同一个像素点
    jitterPx: 6,
    // 两次点击最小间隔（毫秒）
    minTapIntervalMs: 350
  },

  // 调试与素材采集配置
  debug: {
    // 悬浮窗一键“截屏采集”的保存目录
    captureDir: "/sdcard/Download/tata_captures",
    // 日志文件保存路径
    logFile: "/sdcard/Download/tata_captures/tata_auto.log",
    // 悬浮窗最多显示的日志行数
    uiMaxLogLines: 12,
    // 是否打印详细识图耗时日志
    verbose: false
  }
};
