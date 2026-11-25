/**
 * 辅助函数：URL 构建、params 序列化、FormData <-> JSON、进度事件、settle 等。
 */
import utils from "./utils.js";
import AxiosError from "./AxiosError.js";

/* ------------------------------------------------------------------ *
 * params 序列化
 * ------------------------------------------------------------------ */

/** 与 axios 相同的编码规则：空格 -> +，[] : $ , 还原 */
export function encode(val) {
  return encodeURIComponent(val)
    .replace(/%3A/gi, ":")
    .replace(/%24/g, "$")
    .replace(/%2C/gi, ",")
    .replace(/%20/g, "+")
    .replace(/%5B/gi, "[")
    .replace(/%5D/gi, "]");
}

/**
 * 序列化参数对集合，兼容 FormData 形态的 append 协议。
 * 通过 toFormData 支持嵌套对象、数组（indexes: false -> a[]、true -> a[0]、null -> a）等。
 */
export class AxiosURLSearchParams {
  constructor(params, options = {}) {
    this._pairs = [];
    this._options = options;
    if (params) {
      toFormData(params, this, options);
    }
  }

  append(key, value) {
    this._pairs.push([key, value]);
  }

  toString(_encode = encode) {
    const fn = this._options.encode === false ? (v) => v : _encode;
    return this._pairs.map(([k, v]) => fn(k) + "=" + fn(v)).join("&");
  }
}

/**
 * 递归地把对象转为 FormData / 参数对集合。
 * options: { indexes, dots, metaTokens, nullsAsUndefineds, noFileLists, encode }
 */
export function toFormData(obj, formData = new FormData(), options = {}) {
  const {
    indexes = false,
    dots = false,
    metaTokens = true,
    nullsAsUndefineds = false,
    noFileLists = false,
  } = options;

  if (!formData || !utils.isFunction(formData.append)) {
    throw new TypeError("`formData` must be an object with an append() method");
  }

  const build = (value, key) => {
    if (value === undefined) {
      return;
    }
    if (value === null) {
      if (!nullsAsUndefineds) {
        formData.append(key, "null");
      }
      return;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      formData.append(key, value);
      return;
    }
    if (utils.isDate(value)) {
      formData.append(key, value.toISOString());
      return;
    }
    if (utils.isFileList(value)) {
      if (noFileLists) {
        formData.append(key, value);
      } else {
        for (const file of value) {
          formData.append(key, file);
        }
      }
      return;
    }
    if (utils.isBlob(value) || utils.isFile(value)) {
      formData.append(key, value, value.name || (metaTokens ? "blob" : undefined));
      return;
    }
    if (utils.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (value[i] === undefined) {
          continue;
        }
        const k = indexes === null ? key : indexes === true ? `${key}[${i}]` : `${key}[]`;
        build(value[i], k);
      }
      return;
    }
    if (utils.isPlainObject(value)) {
      for (const [k, v] of Object.entries(value)) {
        if (v === undefined) {
          continue;
        }
        build(v, dots ? (key ? `${key}.${k}` : k) : key ? `${key}[${k}]` : k);
      }
      return;
    }
    formData.append(key, value); // BigInt 等由 WebIDL 规则自行字符串化
  };

  build(obj, "");
  return formData;
}

/** 对象 -> urlencoded 字符串（Content-Type 为 x-www-form-urlencoded 时的默认转换） */
export function toURLEncodedForm(data, options) {
  const params = new AxiosURLSearchParams();
  toFormData(data, params, { indexes: false, ...options });
  return params.toString(encode);
}

/* ------------------------------------------------------------------ *
 * FormData -> JSON
 * ------------------------------------------------------------------ */

const propPathRegex = /\w+|\[(\w*)]/g;

/** 'a[b][]' -> ['a', 'b', ''] */
export function parsePropPath(name) {
  return utils
    .matchAll(propPathRegex, name)
    .map((match) => (match[0] === "[]" ? "" : (match[1] ?? match[0])));
}

/** FormData('a[b]=1', 'c[]=2', 'c[]=3') -> {a:{b:'1'}, c:['2','3']} */
export function formDataToJSON(form) {
  const obj = {};

  const assign = (target, path, value) => {
    const [key, ...rest] = path;
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      return; // 防原型污染
    }
    if (key === "") {
      if (utils.isArray(target)) {
        target.push(value);
      }
      return;
    }
    if (rest.length === 0) {
      if (Object.hasOwn(target, key)) {
        target[key] = utils.isArray(target[key]) ? [...target[key], value] : [target[key], value];
      } else {
        target[key] = value;
      }
      return;
    }
    const next = rest[0];
    if (target[key] == null || typeof target[key] !== "object") {
      target[key] = next === "" || /^\d+$/.test(next) ? [] : {};
    }
    assign(target[key], rest, value);
  };

  const entries = typeof form?.entries === "function" ? [...form.entries()] : [];
  for (const [name, value] of entries) {
    const path = parsePropPath(name);
    if (path.length === 0 || path[0] === "") {
      continue;
    }
    assign(obj, path, value);
  }
  return obj;
}

/** 对外别名，对齐 axios.formToJSON */
export const formToJSON = formDataToJSON;

/* ------------------------------------------------------------------ *
 * URL 构建
 * ------------------------------------------------------------------ */

export function buildURL(url, params, options) {
  if (!params) {
    return url;
  }
  const _encode = (options && options.encode) || encode;
  const serializeFn = options && options.serialize;
  let serializedParams;
  if (serializeFn) {
    serializedParams = serializeFn(params, options);
  } else {
    serializedParams = utils.isURLSearchParams(params)
      ? params.toString()
      : new AxiosURLSearchParams(params, options).toString(_encode);
  }
  if (!serializedParams) {
    return url;
  }
  const hashIndex = url.indexOf("#");
  if (hashIndex !== -1) {
    url = url.slice(0, hashIndex);
  }
  return url + (url.indexOf("?") === -1 ? "?" : "&") + serializedParams;
}

export function buildFullPath(baseURL, requestedURL) {
  if (baseURL && !utils.isAbsoluteURL(requestedURL)) {
    return baseURL.replace(/\/?\/$/, "") + "/" + requestedURL.replace(/^\/+/, "");
  }
  return requestedURL;
}

/* ------------------------------------------------------------------ *
 * 浏览器环境辅助
 * ------------------------------------------------------------------ */

export const cookies = {
  read(name) {
    const doc = globalThis.document;
    if (!doc?.cookie) {
      return null;
    }
    const match = doc.cookie.match(new RegExp("(^|;\\s*)(" + name + ")=([^;]*)"));
    return match ? decodeURIComponent(match[3]) : null;
  },
  write(name, value, attributes = {}) {
    const doc = globalThis.document;
    if (!doc?.cookie) {
      return;
    }
    const attrs = Object.entries(attributes)
      .map(([k, v]) => (v === true ? k : `${k}=${v}`))
      .join("; ");
    doc.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}${attrs ? "; " + attrs : ""}`;
  },
};

export function isURLSameOrigin(fullPath) {
  if (!utils.isStandardBrowserEnv()) {
    return false;
  }
  try {
    const url = new URL(fullPath, window.location.href);
    return url.protocol === window.location.protocol && url.host === window.location.host;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * 进度事件（为 XHR/fetch 提供统一的 progress/bytes/rate/estimated）
 * ------------------------------------------------------------------ */

function speedometer(sampleSize = 10) {
  const samples = [];
  return (bytes) => {
    if (!bytes) {
      return 0;
    }
    const now = Date.now();
    samples.push([now, bytes]);
    while (samples.length > sampleSize) {
      samples.shift();
    }
    if (samples.length < 2) {
      return 0;
    }
    const [t0] = samples[0];
    const total = samples.reduce((sum, [, b]) => sum + b, 0);
    const seconds = (now - t0) / 1000;
    return seconds > 0 ? total / seconds : 0;
  };
}

/** 包装进度回调，补充计算 progress / bytes / rate / estimated */
export function progressEventReducer(listener, isDownloadStream) {
  let bytesNotified = 0;
  const _speedometer = speedometer(50);

  return (event) => {
    const loaded = event.loaded;
    const total = event.lengthComputable ? event.total : undefined;
    const progressBytes = loaded - bytesNotified;
    const rate = _speedometer(progressBytes);
    if (rate > 0) {
      bytesNotified = loaded;
    }
    const data = {
      lengthComputable: !!event.lengthComputable,
      loaded,
      total,
      progress: total !== undefined && total > 0 ? Math.min(loaded / total, 1) : undefined,
      bytes: progressBytes,
      rate: rate > 0 ? rate : undefined,
      estimated: rate > 0 && total ? (total - loaded) / rate : undefined,
      event,
      download: !!isDownloadStream,
      upload: !isDownloadStream,
    };
    listener(data);
  };
}

/* ------------------------------------------------------------------ *
 * settle：根据 validateStatus 决定 resolve / reject
 * ------------------------------------------------------------------ */

export function settle(resolve, reject, response) {
  const validateStatus = response.config.validateStatus;
  if (!response.status || !validateStatus || validateStatus(response.status)) {
    resolve(response);
  } else {
    reject(
      new AxiosError(
        "Request failed with status code " + response.status,
        [AxiosError.ERR_BAD_REQUEST, AxiosError.ERR_BAD_RESPONSE][
          Math.floor(response.status / 100) - 4
        ],
        response.config,
        response.request,
        response,
      ),
    );
  }
}
