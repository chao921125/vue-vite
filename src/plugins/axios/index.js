/**
 * axios —— 零依赖、功能对齐 axios v1 的 HTTP 客户端（ESM）。
 *
 * 默认导出 axios 实例；具名导出全部公开 API：
 * Axios, AxiosError, CanceledError, CancelToken, Cancel, isCancel, isAxiosError,
 * AxiosHeaders, HttpStatusCode, toFormData, formToJSON, getAdapter, mergeConfig,
 * all, spread, VERSION, knownAdapters
 */
import utils from "./src/utils.js";
import Axios from "./src/Axios.js";
import defaults from "./src/defaults.js";
import AxiosError, { CanceledError, isCancel, isAxiosError } from "./src/AxiosError.js";
import AxiosHeaders from "./src/AxiosHeaders.js";
import CancelToken from "./src/Cancel.js";
import HttpStatusCode from "./src/HttpStatusCode.js";
import { toFormData, formDataToJSON } from "./src/helpers.js";
import { getAdapter, knownAdapters } from "./src/adapters/index.js";
import mergeConfig from "./src/mergeConfig.js";

const VERSION = "1.7.9";

function spread(callback) {
  return function wrap(arr) {
    return callback.apply(null, arr);
  };
}

function createInstance(defaultConfig) {
  const context = new Axios(defaultConfig);

  // 保持 request(url, config) 双签名
  const instance = Axios.prototype.request.bind(context);

  // 复制 Axios.prototype 上的方法（绑定 context）
  utils.extend(instance, Axios.prototype, context, { allOwnKeys: true });

  // 复制实例属性（defaults / interceptors）
  utils.extend(instance, context, null, { allOwnKeys: true });

  instance.create = function create(instanceConfig) {
    return createInstance(mergeConfig(defaultConfig, instanceConfig));
  };

  // 公开 API
  instance.Axios = Axios;
  instance.AxiosError = AxiosError;
  instance.CanceledError = CanceledError;
  instance.Cancel = CanceledError; // 兼容旧 API
  instance.CancelToken = CancelToken;
  instance.isCancel = isCancel;
  instance.VERSION = VERSION;
  instance.all = function all(promises) {
    return Promise.all(promises);
  };
  instance.spread = spread;
  instance.isAxiosError = isAxiosError;
  instance.AxiosHeaders = AxiosHeaders;
  instance.HttpStatusCode = HttpStatusCode;
  instance.toFormData = toFormData;
  instance.formToJSON = formDataToJSON;
  instance.getAdapter = getAdapter;
  instance.mergeConfig = mergeConfig;
  instance.defaults = context.defaults;

  return instance;
}

const axios = createInstance(defaults);

export {
  axios,
  Axios,
  AxiosError,
  AxiosHeaders,
  CancelToken,
  CanceledError,
  CanceledError as Cancel,
  HttpStatusCode,
  formDataToJSON as formToJSON,
  getAdapter,
  isAxiosError,
  isCancel,
  knownAdapters,
  mergeConfig,
  spread,
  toFormData,
  VERSION,
};

export default axios;
