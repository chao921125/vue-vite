# axios（本地零依赖实现）

一个**零依赖、纯 ESM** 的 HTTP 客户端，公开 API 与行为对齐 [axios v1](https://axios-http.com/)，并基于最新 JS API 构建：`fetch` / `Request` / `Response` / `Headers`、`AbortController`（含自定义 abort reason）、`ReadableStream`（流式下载进度）、`FormData` / `URLSearchParams`、`TextEncoder`、私有字段 `#field`、`Object.hasOwn`、`matchAll` 等。

## 目录结构

```
axios/
├── index.js          # 入口：默认导出 axios 实例 + 全部具名导出
├── demo.html         # 浏览器自检页（XHR 适配器，16 项测试）
├── demo-result.png   # 自检通过截图
├── src/
│   ├── utils.js              # 类型判断 / forEach / merge / extend 等工具
│   ├── helpers.js            # buildURL / toFormData / formToJSON / settle / 进度事件
│   ├── AxiosHeaders.js       # 大小写不敏感的 Headers 类（set/get/has/delete/accessors…）
│   ├── AxiosError.js         # AxiosError / CanceledError / isCancel / isAxiosError
│   ├── HttpStatusCode.js      # 100~511 状态码枚举
│   ├── InterceptorManager.js # 拦截器管理
│   ├── mergeConfig.js         # 与 axios 一致的配置合并策略
│   ├── defaults.js            # 默认配置 + 默认 transformRequest/Response
│   ├── core.js                # dispatchRequest / transformData / 取消检查
│   ├── Axios.js               # Axios 核心类（拦截器链、方法别名）
│   ├── Cancel.js              # CancelToken（Promise 风格取消）
│   └── adapters/
│       ├── xhr.js             # XMLHttpRequest 适配器（默认，浏览器）
│       ├── fetch.js           # fetch 适配器（Node 18+ / 浏览器 / Worker）
│       └── index.js           # getAdapter：名称/数组/自定义函数解析
└── test/
    ├── server.mjs     # 本地测试服务器（API + 静态托管 demo）
    └── run-tests.mjs  # 自动化测试（59 项，Node 下经 fetch 适配器）
```

## 本地安装使用

```bash
# 方式一：直接拷贝本目录到项目（如 vendor/axios），然后
import axios from './vendor/axios/index.js';

# 方式二：本地 link
npm install file:./path/to/axios
```

由于是纯 ESM：
- Node 中使用：`import axios from 'axios'`（项目 `package.json` 需 `"type": "module"`，或用 `.mjs`）
- 浏览器中使用：`<script type="module">import axios from './index.js';</script>`

## 快速上手

```js
import axios from './index.js';

// 基本请求
const res = await axios.get('/api/user', {params: {id: 42}});
res.data; res.status; res.statusText; res.headers.get('content-type');

// POST JSON（自动设置 Content-Type: application/json）
await axios.post('/api/user', {name: 'foo'});

// 实例与拦截器
const api = axios.create({baseURL: 'https://api.example.com', timeout: 5000});
api.interceptors.request.use(config => {
  config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});
api.interceptors.response.use(res => res, err => {
  if (err.response?.status === 401) {/* 重新登录 */}
  return Promise.reject(err);
});

// 取消（推荐 AbortController，也支持 CancelToken）
const ctrl = new AbortController();
axios.get('/api/x', {signal: ctrl.signal}).catch(err => axios.isCancel(err));

// 进度
await axios.post('/upload', formData, {
  onUploadProgress: e => console.log(Math.round(e.progress * 100) + '%'),
});

// 表单快捷方法（multipart/form-data）
await axios.postForm('/upload', formData);
```

## 对齐的 API 一览

**实例与请求**
- `axios(config)`、`axios(url, config)`、`axios.request()`
- `get` / `delete` / `head` / `options` / `post` / `put` / `patch`
- `postForm` / `putForm` / `patchForm`
- `axios.create(config)`、`axios.defaults`、`axios.getUri(config)`
- 实例 `interceptors.request` / `interceptors.response`（含 `eject`、`clear`、`runWhen`、`synchronous`）

**配置项**：`url`、`method`、`baseURL`、`headers`、`params`、`paramsSerializer`（函数或 `{encode, serialize, indexes}`）、`data`、`transformRequest` / `transformResponse`、`timeout` / `timeoutErrorMessage`、`withCredentials`、`adapter`、`auth`、`responseType`（`arraybuffer` / `blob` / `json` / `text` / `stream`）、`xsrfCookieName` / `xsrfHeaderName`、`onUploadProgress` / `onDownloadProgress`、`maxContentLength` / `maxBodyLength`、`validateStatus`、`cancelToken`、`signal`、`transitional`（`forcedJSONParsing`、`silentJSONParsing`、`clarifyTimeoutError`）、`formSerializer`、`env`

**数据处理**
- 默认转换：对象 ↔ JSON、`URLSearchParams` → 表单编码、对象 + `x-www-form-urlencoded` → `toURLEncodedForm`、对象 + `multipart/form-data` → `toFormData`
- `axios.toFormData(obj)`、`axios.formToJSON(form)`
- params 序列化：嵌套对象 `a[b]=c`、数组 `a[]`（`indexes: false`）/ `a[0]`（`true`）/ 重复键（`null`）、`dots` 选项

**错误与取消**
- `AxiosError`（`config` / `code` / `request` / `response` / `toJSON()` / `from()`）
- 错误码：`ERR_BAD_OPTION_VALUE`、`ERR_BAD_OPTION`、`ERR_NETWORK`、`ERR_BAD_RESPONSE`、`ERR_BAD_REQUEST`、`ERR_CANCELED`、`ECONNABORTED`、`ETIMEDOUT`、`ERR_NOT_SUPPORT`、`ERR_INVALID_URL`、`ERR_ADAPTER_NOT_SUPPORTED`
- `CanceledError` / `Cancel`（兼容旧名）、`CancelToken`、`isCancel`、`isAxiosError`
- 4xx → `ERR_BAD_REQUEST`，5xx → `ERR_BAD_RESPONSE`；超时默认 `ECONNABORTED`（`clarifyTimeoutError: true` → `ETIMEDOUT`）

**其它导出**：`Axios`、`AxiosHeaders`（`set/get/has/delete/clear/normalize/toJSON/concat/from/迭代器` 及 `getContentType` 等访问器）、`HttpStatusCode`、`all` / `spread`、`getAdapter` / `knownAdapters`、`mergeConfig`、`VERSION`

## 适配器

| 环境 | 默认 | 说明 |
|---|---|---|
| 浏览器（有 `XMLHttpRequest`） | `['xhr', 'fetch']` | XHR 优先：支持上传/下载进度、XSRF |
| Node 18+ / Worker | `['fetch']` | fetch + `AbortController`；下载进度走 `ReadableStream` |

自定义：`adapter: 'fetch'`、`adapter: fn(config) => Promise<response>`，或数组按序回退。fetch 适配器组合了 `config.signal`、`cancelToken`、`timeout` 三种中止信号。

## 与官方 axios 的差异（已知边界）

- 仅 ESM，无 CJS/UMD 构建；
- 无 Node `http` 适配器（Node 侧走 `fetch`），因此 `httpAgent` / `httpsAgent` / `proxy` / `socketPath` / `responseEncoding` / `decompress` / `beforeRedirect` 等为**透传但不生效**的占位项；
- 重定向由浏览器 / fetch 自行跟随（与官方浏览器行为一致），`maxRedirects` 不生效；
- fetch 适配器不支持 `onUploadProgress`（fetch 标准限制），需要上传进度请用默认 XHR 适配器；
- XSRF cookie 读取仅在浏览器同源/`withCredentials` 场景下生效（与官方一致）；
- `progress` 事件对象提供 `loaded / total / progress / bytes / rate / estimated / event` 字段。

## 测试

```bash
node test/run-tests.mjs   # 59 项自动化测试（fetch 适配器）
node test/server.mjs      # 启动服务器后访问 http://127.0.0.1:3456/demo.html
                          # 浏览器自检 16 项（XHR 适配器，含进度/XSRF/取消）
```

- Node 测试：**59/59 通过**
- 浏览器自检：**16/16 通过**（见 `demo-result.png`）
