/**
 * 日志模块：同时输出到控制台、本地文件与悬浮窗回调
 */
var config = require("../config.js");

var logBuffer = [];
var listeners = [];
var fileReady = false;

function pad2(n) {
  return n < 10 ? "0" + n : "" + n;
}

function formatTime(date) {
  return (
    pad2(date.getHours()) +
    ":" +
    pad2(date.getMinutes()) +
    ":" +
    pad2(date.getSeconds())
  );
}

function ensureLogFile() {
  if (fileReady) return;
  try {
    if (config.debug && config.debug.logFile) {
      files.ensureDir(config.debug.logFile);
      fileReady = true;
    }
  } catch (e) {
    // 忽略文件权限初始化异常，保证内存日志可用
  }
}

function emit(level, message) {
  var line = "[" + formatTime(new Date()) + "][" + level + "] " + message;
  console.log(line);

  var maxLines = (config.debug && config.debug.uiMaxLogLines) || 12;
  logBuffer.push(line);
  if (logBuffer.length > maxLines * 3) {
    logBuffer.splice(0, logBuffer.length - maxLines);
  }

  ensureLogFile();
  if (fileReady) {
    try {
      files.append(config.debug.logFile, line + "\n");
    } catch (e) {
      // 忽略写入异常
    }
  }

  for (var i = 0; i < listeners.length; i++) {
    try {
      listeners[i](line, getRecentLines(maxLines));
    } catch (err) {
      // 避免单个 UI 回调异常影响主流程
    }
  }
}

function getRecentLines(limit) {
  var n = limit || ((config.debug && config.debug.uiMaxLogLines) || 12);
  if (logBuffer.length <= n) {
    return logBuffer.slice(0);
  }
  return logBuffer.slice(logBuffer.length - n);
}

function subscribe(fn) {
  if (typeof fn === "function") {
    listeners.push(fn);
  }
}

function clearListeners() {
  listeners = [];
}

module.exports = {
  info: function (msg) {
    emit("INFO", msg);
  },
  warn: function (msg) {
    emit("WARN", msg);
  },
  error: function (msg) {
    emit("ERR", msg);
  },
  debug: function (msg) {
    if (config.debug && config.debug.verbose) {
      emit("DBG", msg);
    }
  },
  getRecentLines: getRecentLines,
  subscribe: subscribe,
  clearListeners: clearListeners
};
