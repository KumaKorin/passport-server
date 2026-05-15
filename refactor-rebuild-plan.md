# MIAOMC Passport 全量重构方案（推倒重来版）

## 1. 重构目标

你这次不是修补，是重新定义身份系统边界。目标是一次性把内部身份和外部身份彻底解耦。

- User 代表账号主体（人）
- Profile 代表业务身份主体（可软删除、可冻结、可授权）
- Player 代表 Mojang 字典（外部身份快照，不承担业务生命周期）
- OAuth Introspection 和 Ticket 全部围绕 Profile 工作，不再围绕 Player UUID

这次重构不做兼容层，不保留旧语义，不做双写。

## 2. 现状关键问题（已在代码中确认）

### 2.1 Profile 名义存在，语义缺失

- schema 里 Profile 只有 id + playerUUID，实际上只是 Player 的别名
- 证据：prisma/schema.prisma:176, prisma/schema.prisma:179, prisma/schema.prisma:180

### 2.2 Player UUID 被当作业务主锚点

- Player 主键是 uuid
- AuditLog 直接引用 Player.uuid
- 证据：prisma/schema.prisma:72, prisma/schema.prisma:112

### 2.3 Profile 选择流程实际上在选 Player

- processProfileSelect 收到 profileId 后直接 findPlayer by uuid
- session.profile.profile_uuid 实际写入 Player UUID
- 证据：src/processor/auth.processor.ts:133, src/processor/auth.processor.ts:142, src/service/session.service.ts:21

### 2.4 Introspection 链路把 profile_uuid 当 player_uuid 使用

- Introspect 读取时用 readData.profile.profile_uuid 去查 Player
- 证据：src/processor/introspect.processor.ts:43, src/processor/introspect.processor.ts:44

### 2.5 Router 和 Hook 存在旧链路残留

- client router 和 client hook 标注为逐步废弃，但仍在主路由注册
- 证据：src/plugin/router/client.router.ts:1, src/plugin/hook/client.hook.ts:1, src/plugin/router/main.router.ts:17

## 3. 目标架构（重构后）

## 3.1 领域边界

- User: 登录凭据、邮箱、用户名、全局角色
- Profile: 业务身份、权限角色、状态、生命周期
- Player: Mojang 数据字典，尽量只存 uuid 和当前 name（以及同步时间）
- App: 第三方应用
- Ticket: 一次性短期票据（只用于授权跳转与确认）
- Introspect Token: 颁发给 App 的短期查询凭证

## 3.2 关键设计原则

- 内部主键全部使用系统自有 id，不使用 player uuid
- 外部协议主体使用 profile id 或 pairwise sub
- Player 不软删（或仅归档），Profile 负责软删和状态变化
- 角色 role 从 Player 移到 Profile
- 一切授权判断走 Profile，不走 Player

## 4. 目标数据模型建议（Prisma 层）

下面是建议结构，不要求字段名完全一致，但语义必须一致。

1. User

- id
- email, username, password, globalRole
- status, deletedAt
- profiles Relation

2. Player

- id（内部主键，uuid）
- mojangUUID（唯一）
- playerName
- lastSyncedAt
- profiles Relation

3. Profile

- id（主键）
- userId（FK -> User.id）
- playerId（FK -> Player.id）
- role（原 Player.role 挪到这里）
- isPrimary
- status（ACTIVE, SUSPENDED, BANNED, DELETED）
- deletedAt
- createdAt, updatedAt

4. UserAuthorizedApp（建议升级为 ProfileAuthorizedApp）

- id
- profileId（FK -> Profile.id）
- appId
- scopes
- deletedAt

5. AuditLog

- userId 可选
- profileId 可选
- playerId 可选
- action, details, timestamp

6. Ticket（可继续放 Redis，但语义字段要改）

- ticket id
- appId/clientName
- userId
- profileId
- expiresAt
- consumedAt

## 4.1 关键唯一约束

- 一个 User 只能有一个活跃主 Profile
- 同一个 User + Player 只能有一个活跃 Profile
- 如果业务要求一个 Mojang 身份不能同时被多人持有：Player 只能对应一个活跃 Profile
- Ticket 必须 single-use（消费后不可再次兑换）

## 5. Ticket 与 Introspection 重写方案

## 5.1 Ticket 新语义

旧语义问题：把 profile_id 当 player_uuid 混用。

新语义：

- ticket 只做授权过渡
- ticket 只允许消费一次
- ticket 绑定 app/client 和 user
- 选择 Profile 后写入 profileId，而不是 player uuid

## 5.2 Introspection 新语义

- 输入：introspect token + app 签名
- 核验：token 未过期、未撤销、属于该 app
- 输出主体：sub（建议 pairwise），profile 基础信息，必要的 user 基础信息
- 禁止把 player uuid 当 sub

建议 subject 生成：

- pairwise sub = HMAC(server_secret, profileId:appId)
- 同一 app 稳定，不同 app 不可串联

## 6. 会话模型重写建议

当前 SessionData.profile 使用 profile_uuid 字段名，但语义是 player uuid。

新 SessionData 建议：

- userId
- activeProfileId（可空，主会话可无）
- isPrimarySession
- createAt, expireAt, isRotate, rotatedAt

注意：

- Session 不再缓存 profile_name 这种快照字段
- 需要显示资料时，按 activeProfileId 查询实时数据

## 7. Verifier 流程重写建议

当前 verifier 链路在未绑定时下发 bind token，已绑定时直接按 player uuid 生成 session。

重写目标：

- 输入仍是来自游戏端的 player_uuid + player_name
- 先查/建 Player 字典
- 再查活跃 Profile
- 无活跃 Profile -> 引导绑定或创建 Profile
- 有活跃 Profile -> 直接签发以 Profile 为主体的 Session

冲突处理（conflict）建议保留，但冲突对象改为 activeProfileId 语义。

## 8. 按文件重写清单（高优先级）

## 8.1 必改 Schema 与类型

- prisma/schema.prisma
- src/types/fastify.d.ts
- src/schema/auth.schema.ts
- src/schema/client.schema.ts
- src/schema/ticket.schema.ts
- src/schema/api/verifier/route.schema.ts

## 8.2 必改核心 Processor

- src/processor/auth.processor.ts
- src/processor/session.processor.ts
- src/processor/introspect.processor.ts
- src/processor/player.processor.ts
- src/processor/verifier.processor.ts
- src/processor/client.processor.ts（建议并入 app processor）

## 8.3 必改核心 Service

- src/service/session.service.ts
- src/service/introspect.service.ts
- src/service/ticket.service.ts
- src/service/player.service.ts
- src/service/user.service.ts
- src/service/token.service.ts（bind token 语义需要替换）

## 8.4 必改 Controller/Hook/Router

- src/controller/auth.controller.ts
- src/controller/profile.controller.ts
- src/controller/client.controller.ts
- src/controller/introspect.controller.ts
- src/controller/verifier.controller.ts
- src/plugin/hook/session.hook.ts
- src/plugin/hook/introspect.hook.ts
- src/plugin/hook/client.hook.ts（建议废弃）
- src/plugin/router/main.router.ts
- src/plugin/router/client.router.ts（建议废弃）

## 9. 推荐执行顺序（无数据场景，硬切）

### 阶段 A：冻结旧模型

- 新建重构分支
- 停止新增功能
- 把现有流程图和字段语义固化到文档（避免改到一半忘了）

### 阶段 B：先改数据模型

- 重写 prisma/schema.prisma 到最终结构
- 生成迁移
- 先通过 Prisma Client 编译

### 阶段 C：重写身份主链路

顺序建议：

1. session.service
2. auth.processor 中 profile select 与 read current
3. introspect.service + introspect.processor
4. ticket.service
5. verifier.processor

### 阶段 D：替换入口层

- controller 与 hook 改为新字段
- 删除 client 老链路或标记不可用
- 主路由切到新 app 链路

### 阶段 E：测试重建

当前测试偏 util/service 层，缺少身份链路端到端测试。

必须新增：

- User 创建 Profile（Player 已存在）
- User 创建 Profile（Player 不存在）
- Profile 选择与 session 更新
- Ticket 一次性消费
- Introspect sub 稳定性和隔离性
- Verifier 已绑定/未绑定分支

## 10. 需要主动删掉的旧语义（避免回潮）

- profile_uuid 这个字段名（因为会持续诱导你传 player uuid）
- processor/service 里按 player_uuid 直接生成 session 的路径
- client router/client hook 旧签名链路
- Player.role 和 Player.isPrimary

## 11. 风险与防呆

- 风险 1：改字段名但不改语义
    - 防呆：先统一名词表，再改代码

- 风险 2：会话缓存里保留旧结构
    - 防呆：重构上线前清理 Redis 相关 key 前缀

- 风险 3：审计链路丢失主体
    - 防呆：Audit 同时记录 userId/profileId/playerId

- 风险 4：重放攻击
    - 防呆：Ticket consumedAt + nonce 防重 + 严格过期

## 12. 本次重构验收标准

完成以下条件，才算重构成功：

- 任一对外接口都不再把 Player UUID 当主体 id
- Session 与 Introspect 载荷中主体是 profileId/sub
- 角色权限完全从 Profile 判断
- Ticket 只能成功兑换一次
- Verifier 全链路不直接依赖 Player 作为业务主体
- 删除 client 老链路或明确关闭入口

---

如果你按这份方案执行，最终系统会从 玩家数据驱动 变成 身份模型驱动。后续再做论坛、皮肤站、第三方 OAuth 时，不会再次被 UUID 语义反噬。
