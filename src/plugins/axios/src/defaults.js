/**
 * 默认配置与默认的请求/响应数据转换器（浏览器语义，Node 下同样适用）。
 */
import utils from "./utils.js";
import AxiosError from "./AxiosError.js";
import { toFormData, toURLEncodedForm, formDataToJSON } from "./helpers.js";

export const transitionalDefaults = {
  silentJSONParsing: true,
  forcedJSONParsing: true,
  clarifyTimeoutError: false,
};

function stringifySafely(rawValue) {
  try {
    return JSON.stringify(rawValue);
  } catch (err) {
    if (err.name === "TypeError") {
      throw new AxiosError("JSON.stringify failed: " + err.message, AxiosError.ERR_BAD_REQUEST);
    }
    throw err;
  }
}

const defaults = {
  transitional: transitionalDefaults,

  // 浏览器环境优先 xhr（支持上传/下载进度），否则 fetch
  adapter:
    typeof XMLHttpRequest !== "undefined" &&
    typeof window !== "undefined" &&
    typeof document !== "undefined"
      ? ["xhr", "fetch"]
      : ["fetch"],

  transformRequest: [
    function transformRequest(data, headers) {
      const contentType = headers.getContentType() || "";
      const hasJSONContentType = contentType.indexOf("application/json") > -1;
      const isObjectPayload = utils.isObject(data);

      if (isObjectPayload && utils.isHTMLForm(data)) {
        data = new FormData(data);
      }

      if (utils.isFormData(data)) {
        if (hasJSONContentType) {
          return JSON.stringify(formDataToJSON(data));
        }
        // 其余交给浏览器/undici 设置带 boundary 的 Content-Type
        return data;
      }

      if (utils.isArrayBufferView(data) || utils.isArrayBuffer(data)) {
        return data;
      }

      if (utils.isURLSearchParams(data)) {
        headers.setContentType("application/x-www-form-urlencoded;charset=utf-8", false);
        return data.toString();
      }

      let isFileList;
      if (isObjectPayload) {
        if (contentType.indexOf("application/x-www-form-urlencoded") > -1) {
          return toURLEncodedForm(data, this.formSerializer).toString();
        }
        if (
          (isFileList = utils.isFileList(data)) ||
          contentType.indexOf("multipart/form-data") > -1
        ) {
          return toFormData(
            isFileList ? { "files[]": data } : data,
            new FormData(),
            this.formSerializer,
          );
        }
      }

      if (isObjectPayload || hasJSONContentType || headers.getContentType() === undefined) {
        headers.setContentType("application/json", false);
        return stringifySafely(data);
      }

      return data;
    },
  ],

  transformResponse: [
    function transformResponse(data) {
      const transitional = this.transitional || transitionalDefaults;
      const forcedJSONParsing = transitional && transitional.forcedJSONParsing;
      const JSONRequested = this.responseType === "json";

      if (
        data &&
        utils.isString(data) &&
        ((forcedJSONParsing && !this.responseType) || JSONRequested)
      ) {
        const silentJSONParsing = transitional && transitional.silentJSONParsing;
        const strictJSONParsing = !silentJSONParsing && JSONRequested;
        try {
          return JSON.parse(data);
        } catch (e) {
          if (strictJSONParsing) {
            if (e.name === "SyntaxError") {
              throw AxiosError.from(e, AxiosError.ERR_BAD_RESPONSE, this, null, this.response);
            }
            throw e;
          }
        }
      }
      return data;
    },
  ],

  /**
   * 请求头默认值；method 级配置在 request 时扁平化合并。
   */
  headers: {
    common: {
      Accept: "application/json, text/plain, */*",
    },
    delete: {},
    get: {},
    head: {},
    options: {},
    post: {},
    put: {},
    patch: {},
  },

  timeout: 0,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  maxContentLength: -1,
  maxBodyLength: -1,
  method: "get",
  env: {
    FormData: typeof FormData !== "undefined" ? FormData : undefined,
  },

  validateStatus: function validateStatus(status) {
    return status >= 200 && status < 300;
  },
};

export default defaults;
