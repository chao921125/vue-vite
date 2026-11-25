/**
 * mergeConfig：对齐 axios 的配置合并策略。
 */
import utils from "./utils.js";
import AxiosHeaders from "./AxiosHeaders.js";

const headersToObject = (thing) => {
  if (thing instanceof AxiosHeaders) {
    return thing.toJSON();
  }
  if (utils.isFunction(thing?.forEach)) {
    // fetch Headers 等
    const obj = Object.create(null);
    thing.forEach((value, key) => {
      obj[key] = value;
    });
    return obj;
  }
  return thing;
};

// 仅取 config2 的值：url / method / data（严格覆盖，不回退 config1）
const valueFromConfig2 = (a, b) => b;
// config2 优先，否则回退 config1
const defaultToConfig2 = (a, b) => (b !== undefined ? b : a);
// 深合并（对象/数组克隆，避免污染 defaults）
const mergeDeepProperties = (a, b) => {
  if (utils.isUndefined(b)) {
    if (utils.isPlainObject(a)) {
      return utils.deepMerge(a, {});
    }
    if (utils.isArray(a)) {
      return a.slice();
    }
    return a;
  }
  if (utils.isPlainObject(a) && utils.isPlainObject(b)) {
    return utils.deepMerge(a, b);
  }
  if (utils.isArray(a) && utils.isArray(b)) {
    return a.concat(b);
  }
  return b;
};

const mergeMap = {
  url: valueFromConfig2,
  method: valueFromConfig2,
  data: valueFromConfig2,
  baseURL: defaultToConfig2,
  transformRequest: defaultToConfig2,
  transformResponse: defaultToConfig2,
  paramsSerializer: defaultToConfig2,
  timeout: defaultToConfig2,
  timeoutMessage: defaultToConfig2,
  withCredentials: defaultToConfig2,
  adapter: defaultToConfig2,
  responseType: defaultToConfig2,
  xsrfCookieName: defaultToConfig2,
  xsrfHeaderName: defaultToConfig2,
  onUploadProgress: defaultToConfig2,
  onDownloadProgress: defaultToConfig2,
  decompress: defaultToConfig2,
  maxContentLength: defaultToConfig2,
  maxBodyLength: defaultToConfig2,
  beforeRedirect: defaultToConfig2,
  transport: defaultToConfig2,
  httpAgent: defaultToConfig2,
  httpsAgent: defaultToConfig2,
  cancelToken: defaultToConfig2,
  socketPath: defaultToConfig2,
  responseEncoding: defaultToConfig2,
  validateStatus: defaultToConfig2,
  headers: (a, b) => mergeDeepProperties(headersToObject(a), headersToObject(b)),
};

export default function mergeConfig(config1 = {}, config2 = {}) {
  const config = {};
  const props = new Set([...Object.keys(config2), ...Object.keys(config1)]);

  for (const prop of props) {
    const mergeFn = mergeMap[prop] || mergeDeepProperties;
    const mergedValue = mergeFn(config1[prop], config2[prop]);
    if (mergedValue !== undefined) {
      config[prop] = mergedValue;
    }
  }

  return config;
}
