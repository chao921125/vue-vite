/**
 * 适配器注册与选择：'xhr' | 'fetch' | 自定义函数，支持数组按序回退。
 */
import utils from "../utils.js";
import AxiosError from "../AxiosError.js";
import { xhrAdapter } from "./xhr.js";
import { fetchAdapter } from "./fetch.js";

export const knownAdapters = {
  xhr: xhrAdapter,
  fetch: fetchAdapter,
};

export function getAdapter(adapters) {
  adapters = utils.isArray(adapters) ? adapters : [adapters];
  const rejectedReasons = {};
  let adapter;

  for (const nameOrAdapter of adapters) {
    if (!nameOrAdapter) {
      continue;
    }
    if (utils.isFunction(nameOrAdapter)) {
      adapter = nameOrAdapter;
      break;
    }
    const name = String(nameOrAdapter).toLowerCase();
    adapter = knownAdapters[name];
    if (adapter) {
      break;
    }
    rejectedReasons[name] = `adapter '${name}' is not supported in the environment`;
  }

  if (!adapter) {
    const reasons = Object.values(rejectedReasons).join(", ");
    throw new AxiosError(
      `There is no suitable adapter to dispatch the request${reasons ? ` (${reasons})` : ""}`,
      AxiosError.ERR_ADAPTER_NOT_SUPPORTED,
    );
  }

  return adapter;
}
