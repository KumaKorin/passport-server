# MIAOMC Passport Server — 项目总结与 API 文档

## 项目概述

MIAOMC Passport Server 是 MIAOMC 平台的**统一认证与身份管理后端服务**，基于 [Fastify](https://fastify.dev/) 框架构建，使用 TypeScript 开发。它为 MIAOMC 生态中的各子应用提供用户注册、登录、Minecraft 玩家绑定、OAuth 风格的 Ticket/Introspect 授权机制，以及 Profile 管理等能力。

### 技术栈

| 层级   | 技术                                  |
| ------ | ------------------------------------- |
| 运行时 | Node.js / Bun                         |
| 框架   | Fastify 5 + fastify-type-provider-zod |
| 数据库 | PostgreSQL（Prisma ORM）              |
| 缓存   | Redis（ioredis）                      |
| 验证   | Zod 4                                 |
| 认证   | Session Cookie + bcrypt               |
| 邮件   | Nodemailer                            |

### 架构分层

```
Controller (路由处理) → Processor (业务编排) → Service (领域逻辑) → Repo (数据访问)
```

- **Controller** — 接收请求、参数校验、返回响应
- **Processor** — 组合多个 Service 完成完整业务流程
- **Service** — 单一职责的领域服务（认证、Session、Token、邮件等）
- **Repo** — 数据库访问层，封装 Prisma 操作

### 数据模型

| 模型                   | 说明                                        |
| ---------------------- | ------------------------------------------- |
| `User`                 | 用户账号（邮箱/用户名/密码/状态/角色）      |
| `Profile`              | 用户 Profile，关联 User 与 Player           |
| `Player`               | Minecraft 玩家（UUID/玩家名）               |
| `App`                  | 第三方/内部应用（OAuth 客户端）             |
| `AuditLog`             | 用户操作审计日志                            |
| `SecurityAuditLog`     | 安全事件审计日志                            |
| `UserAuthorizedApp`    | 用户已授权的应用                            |
| `ProfileAuthorizedApp` | Profile 已授权的应用                        |
| `Pairwise`             | Profile 与 App 的 Pairwise 关系（隐私保护） |
| `SiteOptions`          | 站点配置键值对                              |

---

## API 接口文档

所有接口统一前缀：**`/api/v1`**

### 1. 认证模块 (`/auth`)

| 方法   | 路径                         | 说明                                          | 认证       |
| ------ | ---------------------------- | --------------------------------------------- | ---------- |
| `POST` | `/api/v1/auth/register`      | 用户注册（支持 OTP 邮箱验证）                 | ❌         |
| `POST` | `/api/v1/auth/login`         | 用户登录（邮箱或用户名 + 密码）               | ❌         |
| `POST` | `/api/v1/auth/logout`        | 用户登出（支持 `{ all: true }` 登出所有设备） | ✅ Session |
| `GET`  | `/api/v1/auth/logout`        | 用户登出（GET 方式）                          | ✅ Session |
| `GET`  | `/api/v1/auth/check`         | 检查当前是否已登录                            | ✅ Session |
| `POST` | `/api/v1/auth/find-password` | 找回密码（通过邮箱发送 OTP 重置）             | ❌         |

### 2. 用户模块 (`/user`)

| 方法    | 路径                    | 说明                                            | 认证       |
| ------- | ----------------------- | ----------------------------------------------- | ---------- |
| `GET`   | `/api/v1/user/me`       | 获取当前登录用户的 Profile 信息                 | ✅ Session |
| `PATCH` | `/api/v1/user/settings` | 更新用户设置（邮箱/密码/显示名，支持 OTP 验证） | ✅ Session |

### 3. Profile 模块 (`/profile`)

| 方法    | 路径                                | 说明                                        | 认证       |
| ------- | ----------------------------------- | ------------------------------------------- | ---------- |
| `GET`   | `/api/v1/profile/list`              | 获取当前用户的 Profile 列表                 | ✅ Session |
| `GET`   | `/api/v1/profile/id/:profile_id`    | 根据 ID 获取 Profile 详情（含 Player 信息） | ✅ Session |
| `PATCH` | `/api/v1/profile/set-primary`       | 设置主 Profile                              | ✅ Session |
| `POST`  | `/api/v1/profile/select`            | 选择 Profile（需提供 Ticket）               | ✅ Session |
| `GET`   | `/api/v1/profile/select/fetch-list` | 获取可选的 Profile 列表                     | ✅ Session |
| `POST`  | `/api/v1/profile/authorize`         | 授权应用访问 Profile                        | ✅ Session |

### 4. 应用管理与 Ticket 模块 (`/app`)

| 方法   | 路径                                 | 说明                                       | 认证                |
| ------ | ------------------------------------ | ------------------------------------------ | ------------------- |
| `POST` | `/api/v1/app/create`                 | 创建新应用                                 | ✅ Session          |
| `GET`  | `/api/v1/app/list`                   | 获取当前用户的应用列表                     | ✅ Session          |
| `GET`  | `/api/v1/app/read-ticket`            | 通过 Ticket 获取关联的 App 信息            | ✅ Session          |
| `POST` | `/api/v1/app/ticket/generate`        | 生成 App Ticket（需 App 身份认证）         | ✅ App              |
| `POST` | `/api/v1/app/ticket/redeem`          | 兑换 App Ticket（需 App 身份认证）         | ✅ App              |
| `GET`  | `/api/v1/app/introspect/redeem`      | 验证 Introspect Token 有效性               | ✅ App + Introspect |
| `GET`  | `/api/v1/app/introspect/rotate`      | 轮换 Introspect Token                      | ✅ App + Introspect |
| `GET`  | `/api/v1/app/pairwise/resolve-email` | 解析 Pairwise 标识获取真实邮箱（隐私保护） | ✅ App              |

### 5. 玩家绑定模块 (`/bind`)

| 方法   | 路径                        | 说明                                                | 认证                    |
| ------ | --------------------------- | --------------------------------------------------- | ----------------------- |
| `POST` | `/api/v1/bind/process-bind` | 执行玩家绑定（新账号或已有账号关联 Minecraft 玩家） | ✅ Session + Bind Token |

### 6. Verifier 模块 (`/verifier`)

| 方法  | 路径               | 说明                                                    | 认证       |
| ----- | ------------------ | ------------------------------------------------------- | ---------- |
| `GET` | `/api/v1/verifier` | 验证 Minecraft 服务端回调数据（自动登录或触发绑定流程） | ✅ Session |

---

## 接口详细说明

### Auth — 注册 `/api/v1/auth/register`

- **Body**: `{ data: { email, password, username? }, OTP? }`
- **流程**:
    1. 首次请求：校验邮箱/密码格式 → 发送 OTP 验证邮件 → 返回 `{ sentOTP: true }`
    2. 带 OTP 请求：创建用户 → 自动登录 → 设置 Session Cookie → 返回用户信息

### Auth — 登录 `/api/v1/auth/login`

- **Body**: `{ identifier, password }`（identifier 为邮箱或用户名）
- **返回**: 设置 `passport-session` Cookie，返回过期时间

### Auth — 登出 `/api/v1/auth/logout`

- **Body**（可选）: `{ all?: boolean }`
- `all: true` — 撤销该用户所有 Session 和 Introspect Token
- `all: false` / 无 — 仅撤销当前 Session

### Auth — 找回密码 `/api/v1/auth/find-password`

- **Body**: `{ identifier, value, newPasswd, OTP? }`
- **流程**: 发送 OTP → 验证后重置密码

### Auth — 检查登录状态 `/api/v1/auth/check`

- **认证**: Session（可选）
- **返回**: `{ isLogin: true/false }`

### User — 获取当前用户 `/api/v1/user/me`

- **认证**: Session
- **返回**: 根据 Session 类型返回不同数据
    - Primary Session：返回全部 Profile 列表
    - 非 Primary Session：仅返回主 Profile

### User — 更新设置 `/api/v1/user/settings`

- **Body**: `{ updates: { email?, password?, display_name? }, credentials }`
- 每次只能更新一个字段，敏感字段变更需 OTP 验证

### Profile — 选择 Profile `/api/v1/profile/select`

- **Body**: `{ ticket, profile_id }`
- **认证**: Session
- **流程**: 用户在子应用授权跳转时选择本次使用的 Profile，将 `profile_id` 写入 Ticket 后返回重定向 URL
- **返回**: `{ redirect: "..." }`，前端据此执行跳转

### App — 创建应用 `/api/v1/app/create`

- **Body**: `{ name, url, description, iconURL? }`
- **认证**: Session
- **限制**: 仅 `MODERATOR` 及以上角色可创建，每个用户最多 5 个应用
- **返回**: 创建的 App 信息（含 `id` 和 `secret`）

### App — 应用列表 `/api/v1/app/list`

- **认证**: Session
- **返回**: 当前用户名下的应用列表（最多 20 条）

### App — 通过 Ticket 获取 App 信息 `/api/v1/app/read-ticket`

- **Query**: `{ ticket }`
- **认证**: Session
- **流程**: 通过 Ticket 查找关联的 App，返回 App 基本信息（不含 secret）
- **返回**: `{ app: { id, status, name, description, app_icon, app_url, scopes, options, ... } }`

### App — Ticket 生成 `/api/v1/app/ticket/generate`

- **Body**: `{ redirect_url }`
- **认证**: App Hook（通过 App Secret 验证）
- **返回**: Ticket 数据，用于引导用户到 Passport 登录页

### App — Ticket 兑换 `/api/v1/app/ticket/redeem`

- **Body**: `{ ticket }`
- **认证**: App Hook
- **返回**: 兑换结果（用户授权信息）

### App — Introspect 验证 `/api/v1/app/introspect/redeem`

- **认证**: App Hook + Introspect Hook
- **返回**: Introspect Token 关联的用户数据，包含 `need_rotate`（布尔值，标识 Token 是否即将过期需要轮换）

### App — Introspect 轮换 `/api/v1/app/introspect/rotate`

- **认证**: App Hook + Introspect Hook
- **返回**: 新的 Introspect Token

### Verifier — 验证 `/api/v1/verifier`

- **Query**: `{ data, hash }`（Minecraft 插件回调的验证数据）
- **流程**:
    - 已绑定用户 → 自动登录，设置 `passport-session` Cookie
    - 未绑定用户 → 设置 `bind-session` Cookie，引导至绑定页

### Bind — 玩家绑定 `/api/v1/bind/process-bind`

- **Body**: 绑定请求数据（支持新账号注册绑定和已有账号绑定）
- **认证**: Session + Bind Token Cookie
- **返回**: 绑定结果，已有账号绑定时会更新 Session

---

## 中间件与 Hook

| Hook             | 说明                                             | 挂载位置            |
| ---------------- | ------------------------------------------------ | ------------------- |
| `globalHook`     | 全局请求拦截                                     | 所有请求            |
| `sessionHook`    | 从 Cookie 解析并验证 Session，挂载 `req.session` | 需登录的路由        |
| `appHook`        | 验证 App 身份（App ID + Secret），挂载 `req.app` | `/app/*`            |
| `introspectHook` | 验证 Introspect Token，挂载 `req.introspect`     | Introspect 相关路由 |
| `bindHook`       | 验证 Bind Session Token，挂载 `req.bind`         | `/bind/*`           |

## 响应格式

所有接口统一返回以下 JSON 结构：

```json
{
  "success": true | false,
  "code": 200 | 400 | 401 | 403 | 500,
  "message": "描述信息",
  "data": { ... }
}
```

## 签名与哈希机制

### HMAC-SHA256 签名（App 请求签名）

用于 App 服务端向 Passport 发起请求时的身份与防重放验证。

**算法**: `HMAC-SHA256`，密钥为 App 的 `secret`

#### Introspect 请求签名

- **拼接格式**: `{client_name}:{expires}:{introspectToken}`
- **签名公式**: `HMAC-SHA256(client_name + ":" + expires + ":" + introspectToken, app_secret)`
- **验证逻辑**:
    1. 服务端按相同规则拼接并计算 HMAC，使用 `timingSafeEqual` 防止时序攻击
    2. 检查 `expires` 是否过期
    3. 检查该签名是否已被使用过（Redis 去重，防重放）

#### Token 请求签名

- **拼接格式**: `{client_name}:{expires}`
- **签名公式**: `HMAC-SHA256(client_name + ":" + expires, app_secret)`
- **验证逻辑**: 同上（不含重放检查）

### Verifier 回调哈希校验

用于 Minecraft 插件回调时的数据完整性校验。

- **拼接格式**: `{plainBase64}{verifierToken}{VERIFIER_SALT}`
    - `plainBase64` — Base64 编码的原始 JSON 数据（再 Base64 一次）
    - `verifierToken` — 通过 `token_uuid` 从 InfoClient 获取的验证令牌
    - `VERIFIER_SALT` — 服务端配置的盐值
- **哈希公式**: `SHA-256(plainBase64 + verifierToken + VERIFIER_SALT)`

---

## 安全机制

- **Session Cookie**: `passport-session`，通过 `@fastify/cookie` 签名，HttpOnly + Secure
- **密码加密**: bcrypt
- **速率限制**: `ratelimit.service.ts`
- **安全审计**: `SecurityAuditLog` 记录异常请求（如跨应用 Introspect 访问）
- **PassportGuard**: 安全计数器，追踪可疑行为
- **Pairwise**: 用户在不同应用中使用不同的匿名标识，保护隐私
