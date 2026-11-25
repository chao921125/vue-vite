/**
 * CancelToken：Promise 风格的取消（兼容旧 API）；新代码建议使用 AbortSignal。
 */
import { CanceledError } from "./AxiosError.js";

class CancelToken {
  #listeners = null;
  reason = null;

  constructor(executor) {
    if (typeof executor !== "function") {
      throw new TypeError("executor must be a function.");
    }

    let resolvePromise;
    this.promise = new Promise(function promiseExecutor(resolve) {
      resolvePromise = resolve;
    });

    const token = this;

    this.promise.then((cancel) => {
      if (!token.#listeners) {
        return;
      }
      let i = token.#listeners.length;
      while (i-- > 0) {
        token.#listeners[i](cancel);
      }
      token.#listeners = null;
    });

    executor(function cancel(message, config, request) {
      if (token.reason) {
        // 已取消
        return;
      }
      token.reason = new CanceledError(message, config, request);
      resolvePromise(token.reason);
    });
  }

  throwIfRequested() {
    if (this.reason) {
      throw this.reason;
    }
  }

  subscribe(listener) {
    if (this.reason) {
      listener(this.reason);
      return;
    }
    if (this.#listeners) {
      this.#listeners.push(listener);
    } else {
      this.#listeners = [listener];
    }
  }

  unsubscribe(listener) {
    if (!this.#listeners) {
      return;
    }
    const index = this.#listeners.indexOf(listener);
    if (index !== -1) {
      this.#listeners.splice(index, 1);
    }
  }

  /**
   * @returns {object} 含 token 与 cancel 函数的对象
   */
  static source() {
    let cancel;
    const token = new CancelToken(function executor(c) {
      cancel = c;
    });
    return { token, cancel };
  }
}

export default CancelToken;
