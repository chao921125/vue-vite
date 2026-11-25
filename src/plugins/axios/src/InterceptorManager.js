/**
 * InterceptorManager：请求/响应拦截器管理。
 */
import utils from "./utils.js";

class InterceptorManager {
  constructor() {
    this.handlers = [];
  }

  /**
   * use(onFulfilled, onRejected?, {synchronous?, runWhen?})
   * 返回拦截器 id（用于 eject）。
   */
  use(fulfilled, rejected, options) {
    this.handlers.push({
      fulfilled,
      rejected,
      synchronous: options ? !!options.synchronous : false,
      runWhen: options ? options.runWhen : null,
    });
    return this.handlers.length - 1;
  }

  eject(id) {
    if (this.handlers[id]) {
      this.handlers[id] = null;
    }
  }

  clear() {
    if (this.handlers) {
      this.handlers = [];
    }
  }

  forEach(fn) {
    utils.forEach(this.handlers, (handler) => {
      if (handler !== null) {
        fn(handler);
      }
    });
  }
}

export default InterceptorManager;
