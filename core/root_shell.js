/**
 * 持久 Root Shell 管理器
 * 只申请一次 su 权限，复用单个持久进程执行所有系统命令，
 * 避免 Magisk/KernelSU 反复弹授权提示，同时大幅降低命令延迟。
 */
var logger = require("./logger.js");

var ProcessBuilder = java.lang.ProcessBuilder;
var BufferedReader = java.io.BufferedReader;
var BufferedWriter = java.io.BufferedWriter;
var InputStreamReader = java.io.InputStreamReader;
var OutputStreamWriter = java.io.OutputStreamWriter;
var ReentrantLock = java.util.concurrent.locks.ReentrantLock;

function RootShell() {
  this._process = null;
  this._writer = null;
  this._reader = null;
  this._lock = new ReentrantLock();
  this._seq = 0;
}

RootShell.prototype._start = function () {
  this._closeInternal();
  var pb = new ProcessBuilder(["su"]);
  pb.redirectErrorStream(true);
  this._process = pb.start();
  this._writer = new BufferedWriter(
    new OutputStreamWriter(this._process.getOutputStream(), "UTF-8")
  );
  this._reader = new BufferedReader(
    new InputStreamReader(this._process.getInputStream(), "UTF-8")
  );
};

RootShell.prototype._isAliveInternal = function () {
  if (!this._process) return false;
  try {
    this._process.exitValue();
    return false;
  } catch (e) {
    // IllegalThreadStateException 表示进程仍在运行
    return true;
  }
};

RootShell.prototype._closeInternal = function () {
  try {
    if (this._writer) {
      this._writer.write("exit\n");
      this._writer.flush();
      this._writer.close();
    }
  } catch (e) {}
  try {
    if (this._reader) this._reader.close();
  } catch (e) {}
  try {
    if (this._process) this._process.destroy();
  } catch (e) {}
  this._process = null;
  this._writer = null;
  this._reader = null;
};

/**
 * 同步执行一条 Root 命令并返回 { code, output }
 */
RootShell.prototype.exec = function (cmd) {
  this._lock.lock();
  try {
    if (!this._isAliveInternal()) {
      this._start();
    }

    this._seq += 1;
    var marker = "__TATA_CMD_END_" + this._seq + "__";
    var wrapped = cmd + "\necho " + marker + ":$?\n";

    this._writer.write(wrapped);
    this._writer.flush();

    var lines = [];
    var exitCode = -1;
    var line = null;
    while ((line = this._reader.readLine()) !== null) {
      var idx = line.indexOf(marker + ":");
      if (idx === 0) {
        var codeStr = line.substring(marker.length + 1).trim();
        exitCode = parseInt(codeStr, 10);
        if (isNaN(exitCode)) exitCode = 0;
        break;
      }
      lines.push(line);
    }

    return {
      code: exitCode,
      output: lines.join("\n")
    };
  } catch (e) {
    logger.error("Root 命令执行异常: " + e);
    this._closeInternal();
    return {
      code: -1,
      output: String(e)
    };
  } finally {
    this._lock.unlock();
  }
};

/**
 * 校验当前是否已成功获得 Root 权限
 */
RootShell.prototype.verifyRoot = function () {
  var res = this.exec("id");
  var ok = res.code === 0 && res.output.indexOf("uid=0") !== -1;
  if (ok) {
    logger.info("Root 通道初始化成功 (" + res.output.trim().split(" ")[0] + ")");
  } else {
    logger.error("未能获取 Root 权限，请检查设备 su 授权: " + res.output);
  }
  return ok;
};

/**
 * 尝试通过 Root 自动授予当前宿主 App 悬浮窗权限
 */
RootShell.prototype.grantOverlayPermission = function () {
  try {
    var pkg = context.getPackageName();
    this.exec("appops set " + pkg + " SYSTEM_ALERT_WINDOW allow");
  } catch (e) {
    // 非致命，忽略
  }
};

RootShell.prototype.close = function () {
  this._lock.lock();
  try {
    this._closeInternal();
  } finally {
    this._lock.unlock();
  }
};

module.exports = new RootShell();
