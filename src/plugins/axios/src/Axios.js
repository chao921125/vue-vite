/**
 * Axios 核心类：实例默认值、拦截器链、请求方法别名。
 */
import utils from "./utils.js";
import { buildURL, buildFullPath } from "./helpers.js";
import dispatchRequest from "./core.js";
import mergeConfig from "./mergeConfig.js";
import InterceptorManager from "./InterceptorManager.js";
import AxiosHeaders from "./AxiosHeaders.js";
import defaults from "./defaults.js";

class Axios {
  constructor(instanceConfig) {
    this.defaults = mergeConfig(defaults, instanceConfig);
    this.interceptors = {
      request: new InterceptorManager(),
      response: new InterceptorManager(),
    };
  }

  /**
   * request(config) 或 request(url, config)
   */
  request(configOrUrl, config) {
    if (typeof configOrUrl === "string") {
      config = config || {};
      config.url = configOrUrl;
    } else {
      config = configOrUrl || {};
    }

    config = mergeConfig(this.defaults, config);

    // method 回退：config -> 实例默认 -> 'get'，并统一小写
    config.method = (config.method || this.defaults.method || "get").toLowerCase();

    const { paramsSerializer, headers } = config;

    // 函数形式的 paramsSerializer 包装为 {serialize: fn}
    if (utils.isFunction(paramsSerializer)) {
      config.paramsSerializer = { serialize: paramsSerializer };
    }

    // 扁平化 headers：common + method 级 + 调用级
    let contextHeaders = headers && utils.merge(headers.common, headers[config.method]);

    headers &&
      utils.forEach(
        ["delete", "get", "head", "post", "put", "patch", "options", "common"],
        (method) => {
          delete headers[method];
        },
      );

    config.headers = AxiosHeaders.concat(contextHeaders, headers);

    // 请求拦截器链（unshift，后注册的先执行）
    const requestInterceptorChain = [];
    let synchronousRequestInterceptors = true;
    this.interceptors.request.forEach(function unshiftRequestInterceptors(interceptor) {
      if (typeof interceptor.runWhen === "function" && interceptor.runWhen(config) === false) {
        return;
      }
      synchronousRequestInterceptors = synchronousRequestInterceptors && interceptor.synchronous;
      requestInterceptorChain.unshift(interceptor.fulfilled, interceptor.rejected);
    });

    // 响应拦截器链（push，先注册的先执行）
    const responseInterceptorChain = [];
    this.interceptors.response.forEach(function pushResponseInterceptors(interceptor) {
      responseInterceptorChain.push(interceptor.fulfilled, interceptor.rejected);
    });

    let promise;

    if (!synchronousRequestInterceptors) {
      // 异步路径：全部串联进 Promise 链
      let chain = [dispatchRequest, undefined];
      chain.unshift(...requestInterceptorChain);
      chain = chain.concat(responseInterceptorChain);
      promise = Promise.resolve(config);
      while (chain.length) {
        promise = promise.then(chain.shift(), chain.shift());
      }
      return promise;
    }

    // 同步路径：请求拦截器同步执行，失败时短路
    let newConfig = config;
    while (requestInterceptorChain.length) {
      const onFulfilled = requestInterceptorChain.shift();
      const onRejected = requestInterceptorChain.shift();
      try {
        newConfig = onFulfilled(newConfig);
      } catch (err) {
        onRejected?.(err);
        return Promise.reject(err);
      }
    }

    try {
      promise = dispatchRequest(newConfig);
    } catch (err) {
      return Promise.reject(err);
    }

    while (responseInterceptorChain.length) {
      promise = promise.then(responseInterceptorChain.shift(), responseInterceptorChain.shift());
    }

    return promise;
  }

  getUri(config = {}) {
    config = mergeConfig(this.defaults, config);
    const fullPath = buildFullPath(config.baseURL, config.url);
    return buildURL(fullPath, config.params, config.paramsSerializer);
  }
}

// 无请求体的方法别名
utils.forEach(["delete", "get", "head", "options"], (method) => {
  Axios.prototype[method] = function (url, config) {
    return this.request(
      mergeConfig(config || {}, {
        method,
        url,
        data: (config || {}).data,
      }),
    );
  };
});

// 有请求体的方法别名及 Form 变体
utils.forEach(["post", "put", "patch"], (method) => {
  function generateHTTPMethod(isForm) {
    return function http(url, data, config) {
      return this.request(
        mergeConfig(config || {}, {
          method,
          headers: isForm ? { "Content-Type": "multipart/form-data" } : {},
          url,
          data,
        }),
      );
    };
  }

  Axios.prototype[method] = generateHTTPMethod(false);
  Axios.prototype[method + "Form"] = generateHTTPMethod(true);
});

export default Axios;
