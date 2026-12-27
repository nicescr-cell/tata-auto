/**
 * 阶段一业务模块：自动参加夺金总攻（国际服，默认编队直接确认）
 *
 * 采用优先级驱动的状态机（Priority FSM）：
 * 1. 已在编队确认页 -> 立即点默认编队确认出击
 * 2. 常见异常/提示弹窗 -> 自动关闭或重连
 * 3. 总攻列表出现高亮「加入」按钮 -> 点击加入并快速轮询等待确认页
 * 4. 夺金地图出现队友发起总攻提示 -> 点击打开总攻界面
 * 5. 可选：游戏主界面自动返回夺金入口
 */
var config = require("../config.js");
var logger = require("../core/logger.js");
var screen = require("../core/screen.js");
var touch = require("../core/touch.js");
var vision = require("../core/vision.js");
var recovery = require("../router/recovery.js");

function GoldRushRallyTask() {
  this.joinCount = 0;
  this.scanCount = 0;
  this.unknownStreak = 0;
  this.stateText = "待机";
  this.lastAlertPos = null;
  this.sameSpotCooldownUntil = 0;
}

/**
 * 点击「加入总攻」后的短周期高频轮询，快速确认默认编队，避免错过满员较快的总攻
 */
GoldRushRallyTask.prototype._waitAndConfirmDeploy = function (shouldStopFn) {
  var timeoutMs = (config.rally && config.rally.confirmTimeoutMs) || 5000;
  var deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (shouldStopFn && shouldStopFn()) {
      return { confirmed: false, aborted: true };
    }
    sleep(400);

    var stepRes = screen.withScreen(function (img) {
      // 安全红线：一旦出现消耗红宝石/弹珠等弹窗，立刻中止，绝不点击
      var guard = recovery.detectResourceSpendGuard(img);
      if (guard.blocked) {
        return { confirmed: false, blocked: true };
      }

      var confirmBtn = vision.findTemplate(img, "btn_confirm_deploy");
      if (confirmBtn.found) {
        touch.tapMatch(confirmBtn, "btn_confirm_deploy");
        return { confirmed: true, popup: false };
      }

      // 若中途弹出“队伍已满 / 总攻已出发”等提示，及时处理并结束等待
      var pop = recovery.handlePopups(img);
      if (pop.handled) {
        return { confirmed: false, popup: true, popupKey: pop.key };
      }
      return { confirmed: false, popup: false };
    });

    if (stepRes && stepRes.blocked) {
      return { confirmed: false, aborted: true, blocked: true };
    }
    if (stepRes && stepRes.confirmed) {
      return { confirmed: true, aborted: false };
    }
    if (stepRes && stepRes.popup) {
      logger.warn("加入过程中触发提示弹窗 (" + stepRes.popupKey + ")，放弃本次加入并返回巡检");
      return { confirmed: false, aborted: false };
    }
  }

  logger.warn("等待默认编队确认按钮超时，返回主循环重试");
  return { confirmed: false, aborted: false };
};

/**
 * 执行单次巡检周期，返回 { status, nextDelayMs, joinCount, pauseTask }
 */
GoldRushRallyTask.prototype.tick = function (shouldStopFn) {
  var self = this;
  this.scanCount += 1;

  // 0. 前台守护
  if (!recovery.ensureGameForeground()) {
    this.stateText = "拉起游戏中";
    return {
      status: this.stateText,
      nextDelayMs: (config.game && config.game.launchWaitMs) || 5000,
      joinCount: this.joinCount
    };
  }

  var outcome = screen.withScreen(function (img) {
    // 优先级 0（最高红线）：安全拦截涉及红宝石/弹珠等资源消耗弹窗
    var guard = recovery.detectResourceSpendGuard(img);
    if (guard.blocked) {
      self.stateText = "安全拦截暂停";
      return {
        status: self.stateText,
        pauseTask: true,
        nextDelayMs: 0
      };
    }

    // 优先级 1：当前已在默认编队确认页面 -> 直接点确认出击
    var confirmBtn = vision.findTemplate(img, "btn_confirm_deploy");
    if (confirmBtn.found) {
      touch.tapMatch(confirmBtn, "btn_confirm_deploy");
      self.joinCount += 1;
      self.unknownStreak = 0;
      self.stateText = "已加入(" + self.joinCount + ")";
      logger.info("已点击默认编队确认出击（累计参加 " + self.joinCount + " 次）");
      return {
        status: self.stateText,
        nextDelayMs: (config.rally && config.rally.postJoinCooldownMs) || 3500
      };
    }

    // 优先级 2：处理断线重连 / 满员提示 / 通用关闭弹窗
    var pop = recovery.handlePopups(img);
    if (pop.handled) {
      self.unknownStreak = 0;
      self.stateText = "处理弹窗";
      return {
        status: self.stateText,
        nextDelayMs: (config.rally && config.rally.actionDelayMs) || 900
      };
    }

    // 优先级 3：总攻列表 或 单条总攻详情页 中发现可点击的绿色「參與」按钮
    var joinBtn = vision.findFirstOf(img, ["btn_join_rally", "btn_join_rally_detail"]);
    if (joinBtn.found) {
      logger.info(
        "发现可加入总攻 [" + joinBtn.key + "] (匹配度 " + joinBtn.score.toFixed(2) + ")，点击參與"
      );
      touch.tapMatch(joinBtn, joinBtn.key);
      self.unknownStreak = 0;

      // 若配置了二次确认模板，进入高频等待确认页；否则为「点击參與直接申请」模式
      if (vision.hasTemplate("btn_confirm_deploy")) {
        self.stateText = "加入中...";
        return {
          status: self.stateText,
          needFastConfirm: true
        };
      }

      self.joinCount += 1;
      self.stateText = "已申请(" + self.joinCount + ")";
      logger.info("已点击「參與」申请加入总攻（累计 " + self.joinCount + " 次）");
      return {
        status: self.stateText,
        nextDelayMs: (config.rally && config.rally.postJoinCooldownMs) || 3500
      };
    }

    // 优先级 4：若正停留在总攻列表页或单条总攻详情页（已全部申请，无高亮參與按钮），
    // 放在 rally_alert 之前，避免误点背景/上半屏地图中露出的總攻气泡；
    // 开启 closeEmptyList 时自动关闭/返回地图，并对同一地块设置复查冷却避免死循环
    var inList = vision.findTemplate(img, "page_rally_list");
    if (inList.found) {
      self.unknownStreak = 0;
      if (config.rally && config.rally.closeEmptyList) {
        var closeBtn = vision.findTemplate(img, "btn_list_close");
        if (closeBtn.found) {
          logger.info("总攻列表已无未申请项，关闭列表返回夺金地图");
          touch.tapMatch(closeBtn, "btn_list_close");
          self.sameSpotCooldownUntil =
            Date.now() + ((config.rally && config.rally.sameSpotCooldownMs) || 15000);
          self.stateText = "返回地图";
          return {
            status: self.stateText,
            nextDelayMs: (config.rally && config.rally.actionDelayMs) || 900
          };
        }
      }
      self.stateText = "列表巡检中";
      return {
        status: self.stateText,
        nextDelayMs: (config.rally && config.rally.pollIntervalMs) || 3000
      };
    }

    var inDetail = vision.findTemplate(img, "page_rally_detail");
    if (inDetail.found) {
      self.unknownStreak = 0;
      if (config.rally && config.rally.closeEmptyList) {
        var backBtn = vision.findTemplate(img, "btn_detail_back");
        if (backBtn.found) {
          logger.info("单条总攻已申请完毕，点击左下角返回夺金地图");
          touch.tapMatch(backBtn, "btn_detail_back");
          self.sameSpotCooldownUntil =
            Date.now() + ((config.rally && config.rally.sameSpotCooldownMs) || 15000);
          self.stateText = "返回地图";
          return {
            status: self.stateText,
            nextDelayMs: (config.rally && config.rally.actionDelayMs) || 900
          };
        }
      }
      self.stateText = "详情待机中";
      return {
        status: self.stateText,
        nextDelayMs: (config.rally && config.rally.pollIntervalMs) || 3000
      };
    }

    // 优先级 5：夺金主界面出现队友发起的总攻提示图标
    var alertIcon = vision.findTemplate(img, "rally_alert");
    if (alertIcon.found) {
      var now = Date.now();
      var radius = (config.rally && config.rally.sameSpotRadiusPx) || 140;
      var isSameSpot =
        self.lastAlertPos &&
        Math.abs(alertIcon.x - self.lastAlertPos.x) <= radius &&
        Math.abs(alertIcon.y - self.lastAlertPos.y) <= radius;

      if (isSameSpot && now < self.sameSpotCooldownUntil) {
        var remainSec = Math.ceil((self.sameSpotCooldownUntil - now) / 1000);
        self.unknownStreak = 0;
        self.stateText = "已申待机(" + remainSec + "s)";
        return {
          status: self.stateText,
          nextDelayMs: Math.min(
            (config.rally && config.rally.pollIntervalMs) || 3000,
            Math.max(500, self.sameSpotCooldownUntil - now)
          )
        };
      }

      logger.info("检测到队友发起总攻提示 @(" + alertIcon.x + "," + alertIcon.y + ")，点击打开");
      self.lastAlertPos = { x: alertIcon.x, y: alertIcon.y };
      touch.tapMatch(alertIcon, "rally_alert");
      self.unknownStreak = 0;
      self.stateText = "打开总攻";
      return {
        status: self.stateText,
        nextDelayMs: (config.rally && config.rally.actionDelayMs) || 900
      };
    }

    // 优先级 6（可选）：如果在主界面，自动进入海岛夺金
    var entryBtn = vision.findTemplate(img, "btn_gold_rush_entry");
    if (entryBtn.found) {
      logger.info("检测到主城夺金入口，自动进入海岛夺金");
      touch.tapMatch(entryBtn, "btn_gold_rush_entry");
      self.unknownStreak = 0;
      self.stateText = "进入夺金";
      return {
        status: self.stateText,
        nextDelayMs: 2000
      };
    }

    // 未命中任何操作项：保持在当前页面巡检待机
    self.unknownStreak += 1;
    var maxUnknown = (config.rally && config.rally.maxUnknownStreak) || 20;
    if (self.unknownStreak === maxUnknown) {
      logger.warn(
        "已连续 " + maxUnknown + " 次巡检未命中任何按钮，请确认当前停留在海岛夺金界面且模板图已就绪"
      );
    }

    self.stateText = "巡检待机";
    return {
      status: self.stateText,
      nextDelayMs: (config.rally && config.rally.pollIntervalMs) || 3000
    };
  });

  if (!outcome) {
    this.stateText = "截屏重试";
    return {
      status: this.stateText,
      nextDelayMs: 2000,
      joinCount: this.joinCount
    };
  }

  if (outcome.pauseTask) {
    return {
      status: outcome.status,
      nextDelayMs: 0,
      joinCount: this.joinCount,
      pauseTask: true
    };
  }

  // 点击「加入」后立即进入高频确认默认编队流程
  if (outcome.needFastConfirm) {
    var confirmRes = this._waitAndConfirmDeploy(shouldStopFn);
    if (confirmRes.blocked) {
      this.stateText = "安全拦截暂停";
      return {
        status: this.stateText,
        nextDelayMs: 0,
        joinCount: this.joinCount,
        pauseTask: true
      };
    }
    if (confirmRes.confirmed) {
      this.joinCount += 1;
      this.stateText = "已加入(" + this.joinCount + ")";
      logger.info("默认编队加入总攻成功！（累计参加 " + this.joinCount + " 次）");
      return {
        status: this.stateText,
        nextDelayMs: (config.rally && config.rally.postJoinCooldownMs) || 3500,
        joinCount: this.joinCount
      };
    }
    this.stateText = "巡检待机";
    return {
      status: this.stateText,
      nextDelayMs: (config.rally && config.rally.actionDelayMs) || 900,
      joinCount: this.joinCount
    };
  }

  return {
    status: outcome.status,
    nextDelayMs: outcome.nextDelayMs,
    joinCount: this.joinCount
  };
};

GoldRushRallyTask.prototype.getStats = function () {
  return {
    joinCount: this.joinCount,
    scanCount: this.scanCount,
    stateText: this.stateText
  };
};

module.exports = GoldRushRallyTask;
