- [x] 完成数据脱敏功能，确保在返回用户信息时不包含敏感字段
    - [x] 优化 user.repo 职责，确保其仅负责数据访问，不涉及业务逻辑
    - [x] 在 user.service 中集中处理用户相关查询和验证逻辑
    - [x] 更新 introspect.service，确保在生成和读取 introspect token 时正确处理用户信息脱敏

## 认证流程重构 (OAuth2 变体 / 多角色选择支持)

目标：实现统一的 Passport 角色选择，支持单角色自动登录，多角色跳转选择，客户端无状态。

### 1. 核心流程设计 (App 端视角)

- [ ] **状态检查**
    - [ ] 检查 `introspect_token` Cookie -> 有则通过。
    - [ ] 无 Token 但有 `passport_session` -> 调用 Passport `generate` 接口尝试静默兑换。
- [ ] **静默兑换分支**
    - [ ] **Case 200 (单角色)**: Passport 直接返回 Token -> App 写入 Cookie，登录成功。
    - [ ] **Case 300 (多角色)**: Passport 返回角色列表 -> App 进入跳转流程。
- [ ] **跳转流程 (Ticket Flow)**
    - [ ] App 生成 `flow_ticket` (建议算法: `Hash(UA + Timestamp + AppSecret)`)，实现无状态验证。
    - [ ] App 跳转用户至 `Passport Select Page` (带 `ticket` & `redirect_url`)。
    - [ ] 用户在 Passport 选择角色 -> Passport 记录 `Redis[ticket] = profile_id` -> 重定向回 App。
- [ ] **最终兑换**
    - [ ] App 收到回调，验证 `flow_ticket` 合法性。
    - [ ] App 调用 Passport `exchange` 接口 (带 `ticket` + `signature`)。
    - [ ] Passport 验证并返回最终 `introspect_token`。

### 2. Passport 服务端开发任务

- [ ] **基础设施**
    - [ ] 实现 `TicketService` (或在 `AuthService` 中)，封装 Redis 操作，用于存储 `ticket -> profile_id` 映射 (TTL 建议 5分钟)。
- [ ] **API: 提交角色选择 (`POST /api/auth/select`)**
    - [ ] 接收参数: `ticket`, `profile_id`。
    - [ ] 校验: 确认 `profile_id` 属于当前 Session 用户。
    - [ ] 动作: 将 `profile_id` 写入 Redis 的 `ticket` 记录中，标记为 `ready`。
- [ ] **API: 票据兑换 Token (`POST /api/auth/exchange`)**
    - [ ] 接收参数: `ticket`, `app_signature` (可选，视安全需求定)。
    - [ ] 校验: 检查 Redis 中 `ticket` 是否存在且状态为 `ready`。
    - [ ] 动作: 读取 `profile_id`，调用 `generateIntrospectToken` 生成最终 Token。
    - [ ] 清理: 销毁 Redis 中的 `ticket` (防止重放)。
- [ ] **前端页面 (Passport UI)**
    - [ ] 新增 `/select` 路由与页面。
    - [ ] 逻辑: 检查登录态 -> 获取角色列表 -> 渲染列表 -> 用户点击 -> 调用 `select` API -> 跳转回 `redirect_url`。

### 3. 现有逻辑确认

- [ ] 确认 `introspect.processor.ts` 中的 `processIntrospectTokenGenerationBySession` 保持现有的 200/300 返回逻辑，作为静默兑换的基础接口。
