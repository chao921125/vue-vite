/**
 * 通用工具函数 —— 零依赖，仅使用最新标准 JS API。
 */

const { toString } = Object.prototype;
const { getPrototypeOf } = Object;

// 通过缓存的 toString 标签判断具体类型
const kindOf = ((cache) => (thing) => {
  const str = toString.call(thing);
  return cache[str] || (cache[str] = str.slice(8, -1).toLowerCase());
})(Object.create(null));

const kindOfTest = (type) => {
  type = type.toLowerCase();
  return (thing) => kindOf(thing) === type;
};

const isArray = Array.isArray;
const isUndefined = (val) => typeof val === "undefined";
const isString = kindOfTest("String");
const isNumber = kindOfTest("Number");
const isDate = kindOfTest("Date");
const isFile = kindOfTest("File");
const isBlob = kindOfTest("Blob");
const isFileList = kindOfTest("FileList");
const isArrayBuffer = kindOfTest("ArrayBuffer");
const isArrayBufferView = ArrayBuffer.isView;
const isHTMLForm = kindOfTest("HTMLFormElement");
const isURLSearchParams = kindOfTest("URLSearchParams");
const isRegExp = kindOfTest("RegExp");
const isFunction = (val) => typeof val === "function";
const isObject = (val) => val !== null && typeof val === "object";

const isPlainObject = (val) => {
  if (kindOf(val) !== "object") {
    return false;
  }
  const prototype = getPrototypeOf(val);
  return prototype === null || prototype === Object.prototype;
};

const isFormData = (thing) => {
  if (!thing) {
    return false;
  }
  if (typeof FormData !== "undefined" && thing instanceof FormData) {
    return true;
  }
  return (
    kindOfTest("FormData")(thing) || (isFunction(thing.append) && kindOf(thing) === "formdata")
  );
};

// 符合规范的 FormData（拥有 entries 与正确的 toStringTag），区别于鸭子形态的伪 FormData
const isSpecCompliantForm = (thing) =>
  !!(
    thing &&
    isFunction(thing.append) &&
    thing[Symbol.toStringTag] === "FormData" &&
    isFunction(thing.entries)
  );

const isStandardBrowserEnv = () => typeof window !== "undefined" && typeof document !== "undefined";

const isAbsoluteURL = (url) => /^([a-z][a-z\d+\-.]*:)?\/\//i.test(url);

const combineURLs = (baseURL, relativeURL) =>
  relativeURL ? baseURL.replace(/\/+$/, "") + "/" + relativeURL.replace(/^\/+/, "") : baseURL;

/**
 * 遍历数组 / 对象；allOwnKeys 为 true 时包含不可枚举自有属性（类原型方法）。
 */
function forEach(obj, fn, { allOwnKeys = false } = {}) {
  if (obj === null || typeof obj === "undefined") {
    return;
  }
  const objType = typeof obj;
  if (objType !== "object" && objType !== "function" && !isArray(obj)) {
    obj = [obj];
  }
  if (isArray(obj)) {
    for (let i = 0, l = obj.length; i < l; i++) {
      fn.call(null, obj[i], i, obj);
    }
  } else {
    const keys = allOwnKeys ? Object.getOwnPropertyNames(obj) : Object.keys(obj);
    for (const key of keys) {
      fn.call(null, obj[key], key, obj);
    }
  }
}

/** 大小写不敏感地查找对象中的键 */
function findKey(obj, key) {
  key = key.toLowerCase();
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    if (key === keys[i].toLowerCase()) {
      return keys[i];
    }
  }
  return null;
}

/** 深合并两个普通对象 / 数组，返回全新对象（不会修改入参） */
function deepMerge(a, b) {
  const result = isArray(a) && isArray(b) ? a.concat(b) : {};
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const key of keys) {
    const va = a?.[key];
    const vb = b?.[key];
    if (vb === undefined) {
      result[key] = isPlainObject(va) ? deepMerge(va, {}) : va;
    } else if (isPlainObject(va) && isPlainObject(vb)) {
      result[key] = deepMerge(va, vb);
    } else if (isArray(va) && isArray(vb)) {
      result[key] = va.concat(vb);
    } else {
      result[key] = vb;
    }
  }
  return result;
}

const merge = (a, b) => deepMerge(a, b);

/** 复制属性到目标对象，函数自动绑定 thisArg */
const extend = (a, b, thisArg, { allOwnKeys = false } = {}) => {
  forEach(
    b,
    (val, key) => {
      if (thisArg && isFunction(val)) {
        a[key] = val.bind(thisArg);
      } else {
        a[key] = val;
      }
    },
    { allOwnKeys },
  );
  return a;
};

const trim = (str) => (isString(str) ? str.trim() : str);

const matchAll = (regexp, str) => (isString(str) ? [...str.matchAll(regexp)] : []);

function toCamelCase(str) {
  return String(str)
    .replace(/[-_\s]+(.)?/g, (match, chr) => (chr ? chr.toUpperCase() : ""))
    .replace(/^(.)/, (match, chr) => chr.toLowerCase());
}

/** Unicode 安全的 base64 编码（用于 Basic Auth） */
function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export default {
  isArray,
  isArrayBuffer,
  isArrayBufferView,
  isBlob,
  isBuffer: () => false, // 浏览器语义下无 Buffer；Node 中 Buffer 会被 ArrayBufferView 覆盖
  isDate,
  isFile,
  isFileList,
  isFormData,
  isFunction,
  isHTMLForm,
  isNumber,
  isObject,
  isPlainObject,
  isRegExp,
  isSpecCompliantForm,
  isStandardBrowserEnv,
  isString,
  isURLSearchParams,
  isUndefined,
  kindOf,
  kindOfTest,
  combineURLs,
  deepMerge,
  extend,
  findKey,
  forEach,
  isAbsoluteURL,
  matchAll,
  merge,
  toBase64,
  toCamelCase,
  trim,
};
