/**
 * fetch 适配器：基于 Fetch / AbortSignal / ReadableStream 等最新 JS API。
 * 支持超时、取消（AbortSignal + CancelToken 组合）、下载进度（流式读取）。
 */
import utils from "../utils.js";
import AxiosHeaders from "../AxiosHeaders.js";
import AxiosError, { CanceledError } from "../AxiosError.js";
import defaults from "../defaults.js";
import { buildFullPath, buildURL, settle, progressEventReducer } from "../helpers.js";

const isFetchAdapterSupported =
  typeof fetch === "function" &&
  typeof Request === "function" &&
  typeof Response === "function" &&
  typeof Headers === "function";

async function parseBody(response, responseType) {
  switch (responseType) {
    case "arraybuffer":
      return response.arrayBuffer();
    case "blob":
      return response.blob();
    case "json": {
      const text = await response.text();
      return text ? JSON.parse(text) : "";
    }
    case "stream":
      return response.body;
    case "document":
      throw new AxiosError(
        "responseType 'document' is not supported by the fetch adapter",
        AxiosError.ERR_NOT_SUPPORT,
      );
    default:
      return response.text();
  }
}

/** 流式读取响应体，同时触发 onDownloadProgress */
async function readWithProgress(response, config) {
  const totalHeader = response.headers.get("Content-Length");
  const total = totalHeader ? +totalHeader : 0;
  const reader = response.body.getReader();
  const chunks = [];
  let loaded = 0;
  const reducer = progressEventReducer((e) => config.onDownloadProgress(e), true);

  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    loaded += value.byteLength;
    reducer({ loaded, total, lengthComputable: total > 0 });
  }

  const blob = new Blob(chunks);
  switch (config.responseType) {
    case "arraybuffer":
      return blob.arrayBuffer();
    case "blob":
      return blob;
    case "json": {
      const text = await blob.text();
      return text ? JSON.parse(text) : "";
    }
    default:
      return blob.text();
  }
}

function dataByteLength(data) {
  if (data == null) {
    return 0;
  }
  if (utils.isArrayBuffer(data)) {
    return data.byteLength;
  }
  if (typeof data === "string" || Array.isArray(data)) {
    return data.length;
  }
  if (data.size != null) {
    return data.size; // Blob
  }
  return 0;
}

export const fetchAdapter = isFetchAdapterSupported
  ? function fetchAdapter(config) {
      return new Promise((resolve, reject) => {
        const { timeout, withCredentials, responseType, cancelToken } = config;

        let request = null;
        let timeoutTimer = null;
        let aborted = false;
        let abortReason = null;

        // 组合所有中止信号（signal / cancelToken / timeout）
        const composite = new AbortController();
        const cleanups = [];
        const finish = () => {
          if (timeoutTimer) {
            clearTimeout(timeoutTimer);
          }
          while (cleanups.length) {
            cleanups.pop()();
          }
        };
        const abort = (reason) => {
          if (aborted) {
            return;
          }
          aborted = true;
          abortReason = reason;
          composite.abort(reason);
        };

        if (config.signal) {
          if (config.signal.aborted) {
            abort(config.signal.reason);
          } else {
            const handler = () => abort(config.signal.reason);
            config.signal.addEventListener("abort", handler, { once: true });
            cleanups.push(() => config.signal.removeEventListener("abort", handler));
          }
        }
        if (cancelToken) {
          if (cancelToken.reason) {
            abort(cancelToken.reason);
          } else {
            cancelToken.subscribe((cancel) => abort(cancel));
          }
        }
        if (timeout > 0) {
          timeoutTimer = setTimeout(() => {
            const transitional = config.transitional || defaults.transitional;
            const message = config.timeoutErrorMessage || "timeout of " + timeout + "ms exceeded";
            abort(
              new AxiosError(
                message,
                transitional.clarifyTimeoutError ? AxiosError.ETIMEDOUT : AxiosError.ECONNABORTED,
                config,
                request,
              ),
            );
          }, timeout);
        }

        const fullPath = buildFullPath(config.baseURL, config.url);
        const url = buildURL(fullPath, config.params, config.paramsSerializer);

        // 字符串请求体长度校验（与 xhr 适配器一致）
        if (
          utils.isString(config.data) &&
          config.maxBodyLength > -1 &&
          config.data.length > config.maxBodyLength
        ) {
          reject(
            new AxiosError(
              "Request body larger than maxBodyLength limit",
              AxiosError.ERR_BAD_REQUEST,
              config,
            ),
          );
          return;
        }

        const headers = AxiosHeaders.from(config.headers).normalize(true).toJSON(true);

        // FormData：删除 Content-Type，让 fetch 自动附加 boundary
        if (utils.isFormData(config.data)) {
          for (const key of Object.keys(headers)) {
            if (key.toLowerCase() === "content-type") {
              delete headers[key];
            }
          }
        } else if (utils.isURLSearchParams(config.data)) {
          if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type")) {
            headers["Content-Type"] = "application/x-www-form-urlencoded;charset=utf-8";
          }
        }

        // HTTP Basic Auth
        if (config.auth) {
          const username = config.auth.username || "";
          const password = config.auth.password || "";
          headers["Authorization"] = "Basic " + utils.toBase64(username + ":" + password);
        }

        const method = (config.method || "get").toUpperCase();
        const bodyAllowed = method !== "GET" && method !== "HEAD";
        const body = bodyAllowed && config.data !== undefined ? config.data : undefined;

        try {
          request = new Request(url, {
            method,
            headers,
            body,
            credentials: withCredentials ? "include" : "same-origin",
            redirect: "follow",
          });
        } catch (err) {
          finish();
          reject(
            new AxiosError("Invalid request: " + err.message, AxiosError.ERR_BAD_REQUEST, config),
          );
          return;
        }

        fetch(request, { signal: composite.signal }).then(
          async (response) => {
            let data;
            try {
              if (
                typeof config.onDownloadProgress === "function" &&
                typeof response.body?.getReader === "function"
              ) {
                data = await readWithProgress(response, config);
              } else {
                data = await parseBody(response, responseType);
              }

              // maxContentLength 校验
              if (config.maxContentLength > -1 && dataByteLength(data) > config.maxContentLength) {
                throw new AxiosError(
                  "maxContentLength size of " + config.maxContentLength + " exceeded",
                  AxiosError.ERR_BAD_RESPONSE,
                  config,
                  request,
                );
              }

              const responseHeaders = AxiosHeaders.from(response.headers);
              settle(resolve, reject, {
                data,
                status: response.status,
                statusText: response.statusText,
                headers: responseHeaders,
                config,
                request,
              });
            } catch (err) {
              handleError(err);
            } finally {
              finish();
            }
          },
          (err) => {
            finish();
            handleError(err);
          },
        );

        function handleError(err) {
          if (err instanceof AxiosError) {
            reject(err);
            return;
          }
          if (aborted) {
            if (abortReason instanceof AxiosError) {
              reject(abortReason);
            } else {
              reject(new CanceledError(null, config, request));
            }
            return;
          }
          // 网络错误（TypeError 等）
          const axiosError = new AxiosError(
            "Network Error",
            AxiosError.ERR_NETWORK,
            config,
            request,
          );
          if (err && typeof err === "object") {
            axiosError.cause = err;
          }
          reject(axiosError);
        }
      });
    }
  : undefined;
