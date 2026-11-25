/**
 * dispatchRequest / transformData / throwIfCancellationRequested：请求派发核心。
 */
import utils from "./utils.js";
import AxiosHeaders from "./AxiosHeaders.js";
import { CanceledError, isCancel } from "./AxiosError.js";
import defaults from "./defaults.js";
import { getAdapter } from "./adapters/index.js";

export function throwIfCancellationRequested(config) {
  if (config.cancelToken) {
    config.cancelToken.throwIfRequested();
  }
  if (config.signal?.aborted) {
    throw new CanceledError(null, config);
  }
}

/**
 * 依次应用转换器；this 绑定为 config（转换器内可访问 this.responseType / this.formSerializer 等）。
 */
export function transformData(data, headers, status, fns) {
  const context = this || defaults;
  utils.forEach(fns, function transform(fn) {
    data = fn.call(context, data, headers, status);
  });
  return data;
}

export default function dispatchRequest(config) {
  throwIfCancellationRequested(config);

  config.headers = AxiosHeaders.from(config.headers);

  config.data = transformData.call(
    config,
    config.data,
    config.headers,
    undefined,
    config.transformRequest,
  );

  const adapter = getAdapter(config.adapter || defaults.adapter);

  return adapter(config).then(
    function onAdapterResolution(response) {
      throwIfCancellationRequested(config);

      response.headers = AxiosHeaders.from(response.headers);
      response.data = transformData.call(
        config,
        response.data,
        response.headers,
        response.status,
        config.transformResponse,
      );
      return response;
    },
    function onAdapterRejection(reason) {
      if (!isCancel(reason)) {
        throwIfCancellationRequested(config);

        if (reason && reason.response) {
          reason.response.headers = AxiosHeaders.from(reason.response.headers);
          reason.response.data = transformData.call(
            config,
            reason.response.data,
            reason.response.headers,
            reason.response.status,
            config.transformResponse,
          );
        }
      }
      return Promise.reject(reason);
    },
  );
}
