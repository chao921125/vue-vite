/**
 * XHR 适配器（浏览器）：支持上传/下载进度、XSRF、auth、超时、abort、取消等。
 */
import utils from "../utils.js";
import AxiosHeaders from "../AxiosHeaders.js";
import AxiosError, { CanceledError } from "../AxiosError.js";
import defaults from "../defaults.js";
import {
  buildFullPath,
  buildURL,
  settle,
  cookies,
  isURLSameOrigin,
  progressEventReducer,
} from "../helpers.js";

const isXHRAdapterSupported = typeof XMLHttpRequest !== "undefined";

export const xhrAdapter = isXHRAdapterSupported
  ? function xhrAdapter(config) {
      return new Promise(function dispatchXhrRequest(resolve, reject) {
        let requestData = config.data;
        const requestHeaders = AxiosHeaders.from(config.headers).normalize();
        const responseType = config.responseType;
        let request = new XMLHttpRequest();
        let onCanceled = null;
        let onSignalAbort = null;

        function done() {
          if (config.cancelToken) {
            config.cancelToken.unsubscribe(onCanceled);
          }
          if (config.signal) {
            config.signal.removeEventListener("abort", onSignalAbort);
          }
        }

        // FormData 交给浏览器设置带 boundary 的 Content-Type
        if (utils.isFormData(requestData) && utils.isStandardBrowserEnv()) {
          requestHeaders.setContentType(false);
        }

        // HTTP Basic Auth
        if (config.auth) {
          const username = config.auth.username || "";
          const password = config.auth.password || "";
          requestHeaders.set("Authorization", "Basic " + utils.toBase64(username + ":" + password));
        }

        const fullPath = buildFullPath(config.baseURL, config.url);
        request.open(
          config.method.toUpperCase(),
          buildURL(fullPath, config.params, config.paramsSerializer),
          true,
        );
        request.withCredentials = !!config.withCredentials;
        request.timeout = config.timeout || 0;

        function onloadend() {
          if (!request) {
            return;
          }
          // 构造响应
          const responseHeaders = AxiosHeaders.from(
            "getAllResponseHeaders" in request && request.getAllResponseHeaders(),
          );
          const responseData =
            !responseType || responseType === "text" || responseType === "json"
              ? request.responseText
              : request.response;
          const response = {
            data: responseData,
            status: request.status === 1223 ? 204 : request.status,
            statusText: request.statusText,
            headers: responseHeaders,
            config,
            request,
          };
          settle(
            (value) => {
              resolve(value);
              done();
            },
            (err) => {
              reject(err);
              done();
            },
            response,
          );
          request = null;
        }

        if ("onloadend" in request) {
          request.onloadend = onloadend;
        } else {
          request.onreadystatechange = function handleLoad() {
            if (!request || request.readyState !== 4) {
              return;
            }
            // file:// 协议下 status 为 0，仍需触发完成处理
            if (
              request.status === 0 &&
              !(request.responseURL && request.responseURL.indexOf("file:") === 0)
            ) {
              return;
            }
            setTimeout(onloadend);
          };
        }

        request.onabort = function handleAbort() {
          if (!request) {
            return;
          }
          reject(new AxiosError("canceled", AxiosError.ECONNABORTED, config, request));
          request = null;
        };

        request.onerror = function handleError() {
          reject(new AxiosError("Network Error", AxiosError.ERR_NETWORK, config, request));
          request = null;
        };

        request.ontimeout = function handleTimeout() {
          let timeoutErrorMessage = config.timeout
            ? "timeout of " + config.timeout + "ms exceeded"
            : "timeout exceeded";
          const transitional = config.transitional || defaults.transitional;
          if (config.timeoutErrorMessage) {
            timeoutErrorMessage = config.timeoutErrorMessage;
          }
          reject(
            new AxiosError(
              timeoutErrorMessage,
              transitional.clarifyTimeoutError ? AxiosError.ETIMEDOUT : AxiosError.ECONNABORTED,
              config,
              request,
            ),
          );
          request = null;
        };

        // XSRF（同源或 withCredentials 时携带）
        if (utils.isStandardBrowserEnv()) {
          const xsrfValue =
            (config.withCredentials || isURLSameOrigin(fullPath)) && config.xsrfCookieName
              ? cookies.read(config.xsrfCookieName)
              : undefined;
          if (xsrfValue && config.xsrfHeaderName) {
            requestHeaders.set(config.xsrfHeaderName, xsrfValue);
          }
        }

        if (responseType && responseType !== "json") {
          if (responseType === "stream") {
            reject(
              new AxiosError(
                "responseType 'stream' is not supported by the xhr adapter",
                AxiosError.ERR_NOT_SUPPORT,
                config,
                request,
              ),
            );
            return;
          }
          request.responseType = responseType;
        }

        // 下载进度
        if (typeof config.onDownloadProgress === "function") {
          request.addEventListener(
            "progress",
            progressEventReducer(config.onDownloadProgress, true),
          );
        }

        // 上传进度
        if (typeof config.onUploadProgress === "function" && request.upload) {
          request.upload.addEventListener(
            "progress",
            progressEventReducer(config.onUploadProgress, false),
          );
        }

        // 取消：CancelToken / AbortSignal
        if (config.cancelToken || config.signal) {
          onCanceled = (reason) => {
            if (!request) {
              return;
            }
            reject(
              reason instanceof CanceledError ? reason : new CanceledError(null, config, request),
            );
            request.abort();
            request = null;
          };
          if (config.cancelToken) {
            config.cancelToken.subscribe(onCanceled);
          }
          if (config.signal) {
            if (config.signal.aborted) {
              onCanceled(config.signal.reason);
            } else {
              onSignalAbort = () => onCanceled(config.signal.reason);
              config.signal.addEventListener("abort", onSignalAbort, { once: true });
            }
          }
        }

        // 应用请求头（无请求体时移除 Content-Type；跳过 false/undefined）
        utils.forEach(requestHeaders, function setRequestHeader(value, header) {
          if (typeof requestData === "undefined" && header.toLowerCase() === "content-type") {
            delete requestHeaders[header];
            return;
          }
          if (value !== false && typeof value !== "undefined") {
            request.setRequestHeader(header, utils.isArray(value) ? value.join(", ") : value);
          }
        });

        // 字符串请求体长度校验
        if (
          utils.isString(requestData) &&
          config.maxBodyLength > -1 &&
          requestData.length > config.maxBodyLength
        ) {
          reject(
            new AxiosError(
              "Request body larger than maxBodyLength limit",
              AxiosError.ERR_BAD_REQUEST,
              config,
              request,
            ),
          );
          return;
        }

        request.send(requestData);
      });
    }
  : undefined;
