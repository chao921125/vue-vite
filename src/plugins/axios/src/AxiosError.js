/**
 * AxiosError：错误对象，包含 config / code / request / response，
 * 静态成员 ERR_* 为全部错误码；CanceledError 对应取消场景。
 */
import utils from "./utils.js";

class AxiosError extends Error {
  constructor(message, code, config, request, response) {
    super(message);
    this.name = "AxiosError";
    this.message = message;
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    if (code !== undefined && code !== null) {
      this.code = code;
    }
    if (config !== undefined) {
      this.config = config;
    }
    if (request !== undefined) {
      this.request = request;
    }
    if (response !== undefined) {
      this.response = response;
    }
  }

  toJSON() {
    return {
      // 标准 Error 字段
      message: this.message,
      name: this.name,
      description: this.description,
      number: this.number,
      fileName: this.fileName,
      lineNumber: this.lineNumber,
      columnNumber: this.columnNumber,
      stack: this.stack,
      // axios 扩展字段
      config: this.config,
      code: this.code,
      status: this.response && this.response.status,
    };
  }

  static from(error, code, config, request, response, customProps) {
    const axiosError = new AxiosError(
      (error && error.message) || String(error),
      code,
      config,
      request,
      response,
    );
    if (error) {
      if (error.stack) {
        axiosError.stack = error.stack;
      }
      if (error.cause !== undefined) {
        axiosError.cause = error.cause;
      }
      for (const key of Object.keys(error)) {
        if (!(key in axiosError)) {
          axiosError[key] = error[key];
        }
      }
    }
    if (customProps) {
      Object.assign(axiosError, customProps);
    }
    return axiosError;
  }
}

Object.defineProperty(AxiosError.prototype, "isAxiosError", { value: true, writable: true });

const errorCodes = [
  "ERR_BAD_OPTION_VALUE",
  "ERR_BAD_OPTION",
  "ERR_NETWORK",
  "ERR_BAD_RESPONSE",
  "ERR_BAD_REQUEST",
  "ERR_CANCELED",
  "ECONNABORTED",
  "ETIMEDOUT",
  "ERR_NOT_SUPPORT",
  "ERR_INVALID_URL",
  "ERR_ADAPTER_NOT_SUPPORTED",
];
for (const code of errorCodes) {
  Object.defineProperty(AxiosError, code, { value: code });
}

/** 请求被取消时抛出的错误 */
class CanceledError extends AxiosError {
  constructor(message, config, request) {
    super(message || "canceled", AxiosError.ERR_CANCELED, config, request);
    this.name = "CanceledError";
  }
}

Object.defineProperty(CanceledError.prototype, "__CANCEL__", { value: true });

const isCancel = (value) => !!(value && value.__CANCEL__);

const isAxiosError = (payload) => utils.isObject(payload) && payload.isAxiosError === true;

export { CanceledError, isCancel, isAxiosError };
export default AxiosError;
