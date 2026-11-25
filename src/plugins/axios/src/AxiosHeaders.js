/**
 * AxiosHeaders：大小写不敏感的响应/请求头集合，行为对齐 axios v1。
 */
import utils from "./utils.js";

function normalizeHeader(header) {
  return header && String(header).trim().toLowerCase();
}

function normalizeValue(value) {
  if (value === false || utils.isUndefined(value)) {
    return value;
  }
  return utils.isArray(value) ? value.map(normalizeValue) : String(value).trim();
}

/** 还原为规范展示大小写：'content-type' -> 'Content-Type' */
function toCanonicalHeader(header) {
  return String(header)
    .trim()
    .toLowerCase()
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join("-");
}

/** 解析 XHR 的 getAllResponseHeaders() 原始字符串 */
export function parseHeaders(headers) {
  const parsed = {};
  if (!headers) {
    return parsed;
  }
  utils.forEach(String(headers).split("\n"), (line) => {
    const i = line.indexOf(":");
    if (i < 1) {
      return;
    }
    const key = normalizeHeader(line.slice(0, i));
    const val = utils.trim(line.slice(i + 1));
    if (key) {
      parsed[key] = parsed[key] ? parsed[key] + ", " + val : val;
    }
  });
  return parsed;
}

/** 判断头值（可能是逗号分隔列表或数组）中是否包含某个 token */
function includesToken(value, target) {
  target = String(target).trim().toLowerCase();
  const tokens = (utils.isArray(value) ? value : String(value).split(",")).map((t) =>
    t.trim().toLowerCase(),
  );
  return tokens.includes(target);
}

class AxiosHeaders {
  constructor(headers) {
    if (utils.isString(headers)) {
      headers = parseHeaders(headers);
    }
    headers && this.set(headers);
  }

  /**
   * set(name, value, rewrite?)        设置单个头
   * set(obj | AxiosHeaders | Headers, rewrite?)  批量设置
   * rewrite: true 强制覆盖；false 仅在不存在时设置；默认覆盖已有值（值为 false 的头除外）
   */
  set(header, valueOrRewrite, rewrite) {
    const self = this;
    if (header === null || typeof header === "undefined") {
      return self;
    }

    const setHeader = (_value, _header, _rewrite) => {
      const lHeader = normalizeHeader(_header);
      if (!lHeader) {
        throw new Error("header name must be a non-empty string");
      }
      const key = utils.findKey(self, lHeader);
      const value = normalizeValue(_value);
      if (
        !key ||
        self[key] === undefined ||
        _rewrite === true ||
        (_rewrite === undefined && self[key] !== false)
      ) {
        // 复用已存在键的写法，否则保留调用时的原始写法
        self[key || _header] = value;
      }
    };

    if (utils.isPlainObject(header) || typeof header !== "string") {
      // 对象 / AxiosHeaders / fetch Headers / Map 等可迭代形态
      const _rewrite = typeof valueOrRewrite === "boolean" ? valueOrRewrite : rewrite;
      if (typeof header[Symbol.iterator] === "function" && !utils.isPlainObject(header)) {
        for (const [key, value] of header) {
          setHeader(value, key, _rewrite);
        }
      } else if (typeof header.forEach === "function") {
        header.forEach((value, key) => setHeader(value, key, _rewrite));
      } else {
        utils.forEach(header, (value, key) => setHeader(value, key, _rewrite));
      }
      return self;
    }

    // (name, value, rewrite?)
    setHeader(valueOrRewrite, header, rewrite);
    return self;
  }

  /** 读取头；parser 为函数时以其返回值为准，为 true 时按逗号拆分为数组 */
  get(header, parser) {
    const key = utils.findKey(this, header);
    if (!key) {
      return;
    }
    const value = this[key];
    if (!parser) {
      return value;
    }
    if (parser === true) {
      return (utils.isArray(value) ? value : String(value).split(",")).map((t) => t.trim());
    }
    if (utils.isFunction(parser)) {
      return parser.call(this, value, header);
    }
    return value;
  }

  has(header, matcher) {
    const key = utils.findKey(this, header);
    if (!key) {
      return false;
    }
    const value = this[key];
    if (!matcher || matcher === true) {
      return true;
    }
    if (utils.isFunction(matcher)) {
      return matcher.call(this, value, header, this);
    }
    if (utils.isRegExp(matcher)) {
      return matcher.test(String(value));
    }
    return includesToken(value, matcher);
  }

  /** 删除头（支持逗号分隔或数组形式），返回是否有头被删除 */
  delete(header, matcher) {
    const self = this;
    let deleted = false;

    const matchHeaderValue = (value) => {
      if (!matcher || matcher === true) {
        return true;
      }
      if (utils.isFunction(matcher)) {
        return matcher.call(self, value, header, self);
      }
      if (utils.isRegExp(matcher)) {
        return matcher.test(String(value));
      }
      return includesToken(value, matcher);
    };

    const list = utils.isArray(header) ? header : String(header).split(",");
    utils.forEach(list, (_header) => {
      _header = normalizeHeader(_header);
      if (!_header) {
        return;
      }
      const key = utils.findKey(self, _header);
      if (key && matchHeaderValue(self[key])) {
        delete self[key];
        deleted = true;
      }
    });
    return deleted;
  }

  /** 删除全部（或匹配 matcher 的）头 */
  clear(matcher) {
    const keys = Object.keys(this);
    let count = 0;
    for (const key of keys) {
      if (!matcher || this.has(key, matcher)) {
        delete this[key];
        count++;
      }
    }
    return count;
  }

  /** 去重大小写变体；format 为 true 时同时还原为规范展示大小写 */
  normalize(format) {
    const self = this;
    const merged = {};
    utils.forEach(self, (value, header) => {
      const key = utils.findKey(merged, header) || (format ? toCanonicalHeader(header) : header);
      merged[key] = value;
    });
    self.clear();
    Object.assign(self, merged);
    return self;
  }

  concat(...targets) {
    for (const target of targets) {
      target && this.set(target);
    }
    return this;
  }

  toJSON(asStrings) {
    const obj = {};
    utils.forEach(this, (value, header) => {
      if (value === undefined || value === false) {
        return;
      }
      obj[header] = asStrings && utils.isArray(value) ? value.join(", ") : value;
    });
    return obj;
  }

  *[Symbol.iterator]() {
    for (const key of Object.keys(this)) {
      const value = this[key];
      if (value === undefined || value === false) {
        continue;
      }
      yield [key, value];
    }
  }

  toString() {
    const parts = [];
    for (const [key, value] of this) {
      parts.push(key + ": " + (utils.isArray(value) ? value.join(", ") : value));
    }
    return parts.join("\r\n");
  }

  get [Symbol.toStringTag]() {
    return "AxiosHeaders";
  }

  static from(thing) {
    return thing instanceof this || thing instanceof AxiosHeaders ? thing : new this(thing);
  }

  static concat(...targets) {
    const target = new this();
    for (const t of targets) {
      t && target.set(t);
    }
    return target;
  }

  /** 为常用头生成 get/set/has 访问器（如 getContentType / setAccept） */
  static accessor(header) {
    const headers = utils.isArray(header) ? header : [header];
    for (const h of headers) {
      const self = this;
      for (const method of ["get", "set", "has"]) {
        const prop = utils.toCamelCase(method + " " + h);
        if (typeof self.prototype[prop] === "undefined") {
          self.prototype[prop] = function (arg1, arg2) {
            return this[method](h, arg1, arg2);
          };
        }
      }
    }
  }
}

AxiosHeaders.accessor([
  "Accept",
  "Accept-Version",
  "Authorization",
  "Cache-Control",
  "Connection",
  "Content-Disposition",
  "Content-Encoding",
  "Content-Language",
  "Content-Length",
  "Content-Location",
  "Content-MD5",
  "Content-Range",
  "Content-Type",
  "Cookie",
  "Date",
  "ETag",
  "Expires",
  "If-Match",
  "If-Modified-Since",
  "If-None-Match",
  "If-Unmodified-Since",
  "Last-Modified",
  "Max-Forwards",
  "Proxy-Authorization",
  "Range",
  "Set-Cookie",
  "User-Agent",
]);

export default AxiosHeaders;
