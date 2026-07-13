[English](GPTREE_SETUP.md) | **简体中文**

# GPTree 接入说明

这是一个非官方、个人自用的适配器。GPTree 没有公开 OpenAI 兼容 API，
当前实现依据其网页客户端使用的接口：

- `GET /api/providers`
- `POST /api/conversations`
- `POST /api/messages/generate`
- `text/event-stream` 中的 `content`、`done`、`error` 事件

GPTree 更新网页接口后，适配器可能需要同步调整。

## 1. 模型目录与兜底 Profile

酒馆连接 `GET /v1/models` 时，代理会自动读取 GPTree 的 `/api/providers`，整理成
可选模型列表并缓存 10 分钟。之后每次请求根据酒馆发送的 `model` 自动选用对应
Profile ID，不会每条消息都重新读取列表。

下列配置只作为 GPTree 模型目录暂时不可用时的兜底：

~~~text
Provider: google-ai · Profile #4
Gemini (gemini-2.5-flash)
~~~

~~~dotenv
GPTREE_PROVIDER_PROFILE_ID=4
GPTREE_MODEL_ID=gemini-2.5-flash
GPTREE_MODEL_CACHE_TTL_MS=600000
~~~

如同一模型存在多个 Profile，酒馆列表会增加 provider 前缀以保持名称唯一。
GPTree 新增或删除模型后，重启代理可立即刷新，也可等待缓存到期。

## 2. 获取网页登录凭据

不要把 Token、Cookie 或 CSRF 值发到聊天中，也不要提交到 Git。

推荐在你自己的 Chrome 中登录 GPTree，然后：

1. 打开开发者工具的 Network。
2. 在 GPTree 发送一条测试消息。
3. 选择名为 `generate`、路径为 `/api/messages/generate` 的请求。
4. 如果 Request Headers 有 `Authorization: Bearer ...`，把 `Bearer` 后面的值
   仅写入本机 `.env` 的 `GPTREE_AUTH_TOKEN`。
5. 如果 Authorization 为空，则把该请求的 `Cookie` 和 `X-CSRF-TOKEN` 分别写入
   `GPTREE_COOKIE` 与 `GPTREE_CSRF_TOKEN`。

Cookie 值建议加双引号：

~~~dotenv
GPTREE_AUTH_TOKEN=
GPTREE_COOKIE="cookie-name=value; another=value"
GPTREE_CSRF_TOKEN=csrf-value
~~~

登录态会过期。出现 401、403、419 或返回登录 HTML 时，需要更新这些值。

## 3. 运行

~~~bash
npm ci
cp .env.example .env
npm run build
npm start
~~~

先检查凭据。该命令不调用模型、不消耗积分：

~~~bash
npm run check-auth
~~~

通过后再进行可选的真实链路测试：

~~~bash
npm run smoke
~~~

## 4. SillyTavern

- API：`Chat Completion`
- Source：`Custom (OpenAI-compatible)`
- Endpoint：`http://127.0.0.1:3000/v1`
- API Key：`.env` 中的 `PROXY_API_KEY`
- Model：连接后从下拉菜单选择任意 GPTree 可用模型

不要把 `/chat/completions` 拼到 Endpoint 后面，酒馆会自动添加。

## 5. 会话行为

酒馆每次请求都会携带完整上下文。代理因此为每次生成创建一个新的 GPTree
会话，再把 system 消息放进 `system_prompt`，把其余消息整理成带角色边界的
单条内容。这样不会把 GPTree 旧历史再次叠加。

默认：

- 开启 GPTree Temporary mode
- 关闭 GPTree Memory
- 保留代理创建的会话，便于排错

如不希望 GPTree 列表累积这些会话，可设置：

~~~dotenv
GPTREE_DELETE_CONVERSATION=true
~~~

该开关只删除本次请求由代理新建的会话。

## 6. 故障排查

### `check-auth` 和 `smoke` 正常，但酒馆在创建会话时报错

`check-auth` 只验证账号访问，`smoke` 使用的 system prompt 也很短。真实酒馆
请求可能同时包含角色卡、世界书、作者注释、系统指令和聊天历史。GPTree 在使用
较长或结构复杂的 `system_prompt` 创建会话时，可能只返回笼统的 5xx 错误。

较长 system prompt（当前为 4000 字符及以上）遇到这种 5xx 后，代理会使用精简
的会话级 system prompt 重试一次。原始系统指令不会被截断或丢弃，而是作为结构化
`system` 块完整放入生成请求。短请求以及认证、额度、限流和参数校验等其他类型的
错误不会使用该回退。

请求日志会记录 `systemChars` 与 `promptChars`，但不会记录提示词正文。如精简
重试仍然失败，只需提供以下脱敏信息：

- 代理版本或 commit
- 酒馆中选择的公开模型 ID
- 日志里的 `systemChars` 和 `promptChars`
- HTTP 状态码与脱敏后的错误文本
- 新建一个短酒馆聊天后是否能够成功

不要在 Issue 或聊天中发布角色卡、世界书、提示词、Token、Cookie、CSRF 值或
`.env` 文件。
