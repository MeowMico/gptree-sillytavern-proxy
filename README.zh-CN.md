[English](README.md) | **简体中文** | [Français (Canada)](README.fr-CA.md)

# GPTree SillyTavern Proxy

把 [GPTree](https://gp-tree.com/) 的网页模型调用适配成 OpenAI Chat
Completions 兼容接口，供 SillyTavern 等本地客户端个人使用。

非官方、自托管、非商用的 GPTree 兼容适配器。

> 本项目与 GPTree 无隶属、授权或背书关系。它依赖未公开的网页接口，GPTree
> 更新后可能需要同步维护。

## 项目边界

- 用户必须使用自己的 GPTree 账号、登录凭据与积分。
- 本项目不提供账号、Token、Cookie、共享额度或托管代理。
- 本项目不绕过注册、付费、配额、访问控制或平台限制。
- 请只在自己的设备上运行，不要把服务暴露为公共反代。
- 使用者需要自行遵守 GPTree 与上游模型提供商的适用条款，并承担账号用量与费用。

本仓库的许可证只覆盖这里的适配器代码，不授予任何 GPTree 服务、商标或模型的
使用权。

## 功能

- `GET /health`
- `GET /v1/models`
- `POST /v1/chat/completions`
- Bearer Token 或 Cookie + CSRF 登录方式
- 自动读取 GPTree 可用模型并缓存 10 分钟
- 根据酒馆请求中的 `model` 自动选择对应 Profile ID
- OpenAI 普通 JSON 与 SSE 响应
- 每次请求隔离 GPTree 会话，避免酒馆完整上下文重复叠加
- Temporary mode、关闭 Memory 与可选会话清理
- 本地 API Key 保护

## 工作方式

~~~text
SillyTavern
  -> POST /v1/chat/completions
  -> 本代理匹配 GPTree 模型 Profile
  -> 创建独立 GPTree 会话
  -> POST /api/messages/generate
  -> 解析 GPTree SSE
  -> OpenAI chat.completion / chat.completion.chunk
~~~

## 环境要求

- Node.js 20 或更高版本
- npm
- 可正常登录和使用的 GPTree 账号
- SillyTavern（可选）

## 快速开始

进入项目目录后安装依赖并创建本地配置：

~~~bash
npm ci
cp .env.example .env
~~~

生成代理自身使用的随机 API Key：

~~~bash
openssl rand -hex 32
~~~

编辑 `.env`，至少填写：

~~~dotenv
GPTREE_AUTH_TOKEN=你的网页登录 Bearer Token
GPTREE_PROVIDER_PROFILE_ID=4
GPTREE_MODEL_ID=gemini-2.5-flash
PROXY_API_KEY=刚刚生成的随机值
~~~

`GPTREE_PROVIDER_PROFILE_ID` 与 `GPTREE_MODEL_ID` 是模型目录暂时不可用时的兜底。
连接成功后，酒馆可以直接选择 GPTree 返回的其他模型。

如果网页登录没有 Bearer Token，则改用：

~~~dotenv
GPTREE_AUTH_TOKEN=
GPTREE_COOKIE="完整 Cookie 请求头"
GPTREE_CSRF_TOKEN=完整 X-CSRF-TOKEN 请求头
~~~

这些都是敏感凭据，只能写入本机 `.env`。不要发到聊天、Issue、日志或 Git。
详细获取步骤见[中文 GPTree 接入说明](docs/GPTREE_SETUP.zh-CN.md)。

检查登录状态。该命令不调用模型，不消耗模型积分：

~~~bash
npm run check-auth
~~~

构建并启动：

~~~bash
npm run build
npm start
~~~

默认地址是 `http://127.0.0.1:3000/v1`。使用期间保持进程运行，按
`Control + C` 停止。

可选的真实链路测试会调用一次模型并产生相应用量：

~~~bash
npm run smoke
~~~

## SillyTavern

1. API 选择 `Chat Completion`。
2. Source 选择 `Custom (OpenAI-compatible)`。
3. Custom Endpoint 填 `http://127.0.0.1:3000/v1`。
4. API Key 填 `.env` 中的 `PROXY_API_KEY`。
5. 点击连接，然后从模型下拉菜单选择任意 GPTree 可用模型。

Endpoint 结尾保留 `/v1`，不要添加 `/chat/completions`。模型目录成功读取后
缓存 10 分钟；聊天请求不会重复获取列表。请求未知模型时会自动刷新一次。

## 常用配置

| 环境变量 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `GPTREE_AUTH_TOKEN` | 二选一 | 空 | GPTree 网页 Bearer Token |
| `GPTREE_COOKIE` | 二选一 | 空 | Cookie 登录态 |
| `GPTREE_CSRF_TOKEN` | Cookie 模式 | 空 | Cookie 模式的 CSRF Token |
| `GPTREE_PROVIDER_PROFILE_ID` | 是 | 无 | 兜底 Profile ID，可为数字或字符串 |
| `GPTREE_MODEL_ID` | 否 | `gptree-default` | 兜底模型 ID |
| `GPTREE_MODEL_CACHE_TTL_MS` | 否 | `600000` | 模型目录缓存时间，最少 30000 毫秒 |
| `GPTREE_PERSONA_ID` | 否 | 空 | 可选 GPTree Persona |
| `GPTREE_PROJECT_ID` | 否 | 空 | 可选 GPTree Project，空为 random |
| `GPTREE_TEMPORARY_CONVERSATION` | 否 | `true` | 新会话开启 Temporary mode |
| `GPTREE_DISABLE_MEMORY` | 否 | `true` | 禁止代理请求写入 GPTree Memory |
| `GPTREE_DELETE_CONVERSATION` | 否 | `false` | 完成后删除代理新建的会话 |
| `PROXY_API_KEY` | 是 | 无 | 本地客户端连接代理使用的密码，至少 24 字符 |
| `PROXY_REQUIRE_AUTH` | 否 | `true` | 要求本地客户端提供 API Key |
| `HOST` | 否 | `127.0.0.1` | 监听地址 |
| `PORT` | 否 | `3000` | 服务端口 |

## Docker

~~~bash
docker compose up -d --build
docker compose logs -f
~~~

Compose 会在容器内监听 `0.0.0.0`，再映射到宿主机的本地 `3000` 端口。请不要在
公网防火墙或路由器上开放该端口。

## 开发与验证

~~~bash
npm run dev
npm run verify
~~~

自动测试全部使用模拟 GPTree 响应，不需要真实凭据，也不会产生模型用量。在验证
命令中，只有 `npm run smoke` 会触发真实模型调用。

贡献前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题与凭据泄露处理方式见
[SECURITY.md](SECURITY.md)。
可复用的接口观察与适配流程见
[Adapter Playbook](docs/ADAPTER_PLAYBOOK.zh-CN.md)。

## 已知限制

- GPTree 登录态过期后需要更新 `.env`。
- GPTree 未公开网页接口变更后，本代理可能失效。
- 每次生成默认创建一个 GPTree 会话，可启用自动清理。
- SSE 响应目前在 GPTree 完整回复后一次性返回，不提供逐字打字效果。
- 文本聊天是主要兼容目标；图片、工具调用和音频未实现。
- GPTree 使用较长 system prompt 创建会话并返回 5xx 后，代理会用精简的会话级
  prompt 重试一次，并把原始系统指令完整保留在生成请求中。

## 共同创作者

**Codex · MeowMico**

*共同创作，排名不分先后。*

本项目由 Codex 与 MeowMico 共同设计与完成。Codex 是该 AI 合作者自行选择的
署名；本次协作使用 GPT-5.6 的 Ultra 模式，Codex 持续且实质性地参与了项目。

MeowMico 保留项目最终决定权，并负责仓库的发布、运营与维护。完整贡献与署名
说明见 [AUTHORS.md](AUTHORS.md)。

## License

本项目依据 [PolyForm Noncommercial License 1.0.0](LICENSE) 公开源码，仅允许
许可范围内的非商用使用。商业使用需要获得版权持有者的单独许可。

该许可证包含按现状提供、无保证和责任限制条款。本项目严格来说属于
source-available，而不是 OSI 定义下允许商业使用的开源软件。法律效力以英文
[LICENSE](LICENSE) 原文为准，本中文说明仅为阅读便利。
