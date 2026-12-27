/**
 * 图像模板清单（阶段一：自动参加夺金总攻）
 *
 * 字段说明：
 * - file: 模板文件名，位于 assets/ 目录下
 * - required: 是否为阶段一运行必需模板（启动时会检查并提示缺失项）
 * - threshold: 匹配阈值（不填则使用 config.vision.defaultThreshold）
 * - region: 可选，归一化搜索区域 [rx, ry, rw, rh]，范围 0~1，缩小区域可提速并降低误识别
 * - desc: 模板截图指引
 */
module.exports = {
  // ===== 最高优先级：安全防误触拦截模板（严禁消耗红宝石/弹珠等资源） =====

  guard_spend_resource: {
    file: "guard_spend_resource.png",
    required: false,
    threshold: 0.78,
    region: null,
    desc: "【安全拦截】涉及红宝石/弹珠消费、购买补充饮料等弹窗特征，一旦命中立刻暂停脚本，绝不点击确认"
  },

  // ===== 核心必需模板（夺金总攻最小闭环） =====

  rally_alert: {
    file: "rally_alert.png",
    required: true,
    threshold: 0.78,
    region: [0.0, 0.14, 1.0, 0.68],
    desc: "夺金界面中，队友发起总攻后出现的可点击「總攻!」提示气泡"
  },

  btn_join_rally: {
    file: "btn_join_rally.png",
    required: true,
    threshold: 0.84,
    region: [0.55, 0.20, 0.45, 0.72],
    desc: "总攻列表中，高亮绿色的「參與」按钮（彩色匹配，不会误点灰掉的「已申請」）"
  },

  btn_join_rally_detail: {
    file: "btn_join_rally_detail.png",
    required: false,
    threshold: 0.84,
    region: [0.15, 0.88, 0.85, 0.12],
    desc: "单条总攻详情页（无列表时直达）底部的大绿色「參與」按钮（彩色匹配，不误点已申请状态）"
  },

  page_rally_detail: {
    file: "page_rally_detail.png",
    required: false,
    threshold: 0.80,
    region: [0.0, 0.48, 0.50, 0.10],
    desc: "单条总攻详情页中的「已確認戰鬥成員」标题（防止已加入后误点上半屏地图残留的總攻气泡）"
  },

  btn_detail_back: {
    file: "btn_detail_back.png",
    required: false,
    threshold: 0.82,
    region: [0.0, 0.88, 0.22, 0.12],
    desc: "单条总攻详情页左下角的紫色返回箭头（↩），申请完毕后自动返回夺金地图"
  },

  btn_confirm_deploy: {
    file: "btn_confirm_deploy.png",
    required: false,
    threshold: 0.82,
    region: [0.0, 0.55, 1.0, 0.45],
    desc: "可选：若点击參與后弹出默认编队确认页，则点击此确认出击按钮（直申模式无需此图）"
  },

  // ===== 推荐补充模板（提升稳定性与防卡死） =====

  page_rally_list: {
    file: "page_rally_list.png",
    required: false,
    threshold: 0.80,
    region: [0.0, 0.10, 0.45, 0.12],
    desc: "总攻列表弹窗左上角「喇叭 + 總攻」标题栏特征"
  },

  btn_list_close: {
    file: "btn_list_close.png",
    required: false,
    threshold: 0.82,
    region: [0.38, 0.90, 0.24, 0.10],
    desc: "总攻列表弹窗底部的关闭（X）按钮（仅在识别到 page_rally_list 且开启 closeEmptyList 时使用）"
  },

  page_rally_finished: {
    file: "page_rally_finished.png",
    required: false,
    threshold: 0.80,
    region: [0.15, 0.08, 0.75, 0.12],
    desc: "「總攻完成！」结算弹窗顶部标题（与 btn_rally_finished_ok 双重校验，防止误点其他弹窗的確定）"
  },

  btn_rally_finished_ok: {
    file: "btn_rally_finished_ok.png",
    required: false,
    threshold: 0.82,
    region: [0.25, 0.75, 0.50, 0.15],
    desc: "「總攻完成！」结算弹窗底部的绿色「確定」按钮（仅在命中 page_rally_finished 时点击）"
  },

  popup_reconnect: {
    file: "popup_reconnect.png",
    required: false,
    threshold: 0.82,
    region: null,
    desc: "断线重连弹窗中的「重新連線 / 確認」按钮"
  },

  popup_confirm: {
    file: "popup_confirm.png",
    required: false,
    threshold: 0.82,
    region: [0.1, 0.4, 0.8, 0.45],
    desc: "通用提示弹窗（如队伍已满、总攻已出发等）的「確認 / 確定」按钮"
  },

  popup_close: {
    file: "popup_close.png",
    required: false,
    threshold: 0.82,
    region: null,
    desc: "通用遮罩或活动弹窗的关闭（X）按钮"
  },

  // ===== 可选导航模板（游戏重启后自动回到夺金页） =====

  btn_gold_rush_entry: {
    file: "btn_gold_rush_entry.png",
    required: false,
    threshold: 0.80,
    region: [0.35, 0.85, 0.30, 0.15],
    desc: "游戏主界面进入「海島奪金」活动的入口图标"
  }
};
