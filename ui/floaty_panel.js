/**
 * 迷你悬浮窗控制面板（免无障碍，仅需悬浮窗权限）
 * - 紧凑 1/4 面积设计，默认停靠顶部右侧空白栏，避免遮挡游戏画面与识图区域
 * - 支持一键折叠为超小状态胶囊（点击展开、拖拽移动）
 * - 提供：启动/暂停、截原图、实时日志展开/收起、退出脚本
 */
var logger = require("../core/logger.js");

function buildLayoutXml() {
  return [
    '<frame w="wrap_content" h="wrap_content">',
    '  <vertical id="fullBox" bg="#CC1E2430" padding="4" w="124">',
    '    <horizontal id="dragBar" gravity="center_vertical" padding="1">',
    '      <text id="tvTitle" text="塔塔" textColor="#FFFFFF" textSize="9sp" textStyle="bold" layout_weight="1" />',
    '      <text id="tvCount" text="0次" textColor="#5CE1E6" textSize="9sp" marginRight="4" />',
    '      <text id="btnFold" text="─" textColor="#D1D5DB" textSize="10sp" paddingLeft="3" paddingRight="3" />',
    '      <text id="btnClose" text="✕" textColor="#FF7B7B" textSize="10sp" paddingLeft="3" paddingRight="1" />',
    '    </horizontal>',
    '    <text id="tvStatus" text="已就绪" textColor="#FFD166" textSize="8sp" singleLine="true" ellipsize="end" marginTop="1" marginBottom="3" />',
    '    <horizontal gravity="center">',
    '      <text id="btnToggle" text="启动" gravity="center" textSize="9sp" textColor="#FFFFFF" bg="#2E9F65" h="20" layout_weight="1" marginRight="2" />',
    '      <text id="btnCapture" text="截" gravity="center" textSize="9sp" textColor="#FFFFFF" bg="#3B82F6" h="20" w="24" marginRight="2" />',
    '      <text id="btnLogToggle" text="志" gravity="center" textSize="9sp" textColor="#FFFFFF" bg="#4B5563" h="20" w="24" />',
    '    </horizontal>',
    '    <text id="tvLogs" text="" textColor="#D1D5DB" textSize="8sp" marginTop="3" visibility="gone" maxLines="10" />',
    '  </vertical>',
    '  <horizontal id="miniBox" bg="#CC1E2430" paddingLeft="6" paddingRight="6" paddingTop="3" paddingBottom="3" gravity="center_vertical" visibility="gone">',
    '    <text id="tvMiniDot" text="●" textColor="#9CA3AF" textSize="9sp" marginRight="3" />',
    '    <text id="tvMiniText" text="塔塔 0次" textColor="#FFFFFF" textSize="9sp" textStyle="bold" />',
    '  </horizontal>',
    '</frame>'
  ].join("\n");
}

function FloatyPanel(callbacks) {
  this._cb = callbacks || {};
  this._win = null;
  this._running = false;
  this._logVisible = false;
  this._folded = false;
  this._joinCount = 0;
}

FloatyPanel.prototype._bindDrag = function (view, onClickWhenNotDragged) {
  var self = this;
  var downX = 0;
  var downY = 0;
  var winX = 0;
  var winY = 0;
  var moved = false;

  view.setOnTouchListener(function (_v, event) {
    switch (event.getAction()) {
      case event.ACTION_DOWN:
        downX = event.getRawX();
        downY = event.getRawY();
        winX = self._win.getX();
        winY = self._win.getY();
        moved = false;
        return true;
      case event.ACTION_MOVE:
        var dx = event.getRawX() - downX;
        var dy = event.getRawY() - downY;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          moved = true;
        }
        self._win.setPosition(Math.round(winX + dx), Math.round(winY + dy));
        return true;
      case event.ACTION_UP:
        if (!moved && typeof onClickWhenNotDragged === "function") {
          onClickWhenNotDragged();
        }
        return true;
    }
    return false;
  });
};

FloatyPanel.prototype._setFolded = function (folded) {
  var self = this;
  this._folded = !!folded;
  ui.run(function () {
    if (!self._win) return;
    self._win.fullBox.setVisibility(self._folded ? 8 : 0);
    self._win.miniBox.setVisibility(self._folded ? 0 : 8);
  });
};

FloatyPanel.prototype.show = function () {
  var self = this;
  this._win = floaty.rawWindow(buildLayoutXml());

  // 默认停靠右上角顶部空白区域（不遮挡游戏内容和识图 ROI）
  var initX = Math.max(20, (device.width || 1080) - 400);
  this._win.setPosition(initX, 12);

  // 拖拽完整面板标题栏移动
  this._bindDrag(this._win.dragBar, null);

  // 折叠后的迷你胶囊：拖拽移动，轻点展开
  this._bindDrag(this._win.miniBox, function () {
    self._setFolded(false);
  });

  // 折叠按钮
  this._win.btnFold.click(function () {
    self._setFolded(true);
  });

  // 启动 / 暂停按钮
  this._win.btnToggle.click(function () {
    if (self._running) {
      if (self._cb.onStop) self._cb.onStop();
    } else {
      if (self._cb.onStart) self._cb.onStart();
    }
  });

  // 一键采集当前屏幕无压缩原图（放到工作线程执行，避免阻塞 UI）
  this._win.btnCapture.click(function () {
    if (self._cb.onCapture) {
      threads.start(function () {
        self._cb.onCapture();
      });
    }
  });

  // 展开 / 收起日志面板
  this._win.btnLogToggle.click(function () {
    self._logVisible = !self._logVisible;
    ui.run(function () {
      if (!self._win) return;
      self._win.tvLogs.setVisibility(self._logVisible ? 0 : 8);
      if (self._logVisible) {
        self._win.tvLogs.setText(logger.getRecentLines().join("\n"));
      }
    });
  });

  // 关闭退出
  this._win.btnClose.click(function () {
    if (self._cb.onExit) {
      self._cb.onExit();
    } else {
      self.close();
      exit();
    }
  });

  // 订阅实时日志
  logger.subscribe(function (_line, recentLines) {
    if (!self._logVisible || !self._win) return;
    var text = recentLines.join("\n");
    ui.run(function () {
      if (self._win) {
        self._win.tvLogs.setText(text);
      }
    });
  });
};

FloatyPanel.prototype.setRunning = function (running) {
  var self = this;
  this._running = !!running;
  ui.run(function () {
    if (!self._win) return;
    self._win.btnToggle.setText(self._running ? "暂停" : "启动");
    try {
      self._win.btnToggle.setBackgroundColor(
        colors.parseColor(self._running ? "#D97706" : "#2E9F65")
      );
      self._win.tvMiniDot.setTextColor(
        colors.parseColor(self._running ? "#34D399" : "#9CA3AF")
      );
    } catch (e) {}
  });
};

FloatyPanel.prototype.setStatus = function (statusText, joinCount) {
  var self = this;
  if (typeof joinCount === "number") {
    this._joinCount = joinCount;
  }
  ui.run(function () {
    if (!self._win) return;
    self._win.tvStatus.setText(statusText);
    self._win.tvCount.setText(self._joinCount + "次");
    self._win.tvMiniText.setText("塔塔 " + self._joinCount + "次");
  });
};

FloatyPanel.prototype.close = function () {
  logger.clearListeners();
  if (this._win) {
    try {
      this._win.close();
    } catch (e) {}
    this._win = null;
  }
};

module.exports = FloatyPanel;
