# Passport View 静态资源目录

此目录用于存放前端仓库（`passport-view`）构建后的静态产物，由 Fastify 通过 `@fastify/static` 自动分发。

> [!NOTE]
> 本目录下的构建产物已被 `.gitignore` 忽略，**不要提交到 Git 仓库**（仅保留本 `README.md`）。

## 运行行为

- **有产物时**（存在 `index.html` 或 `admin/index.html`）：Fastify 启动时自动启用前端静态托管：
  - 主站 SPA：托管 `/`、`/assets/*` 及其他非 `/api/*` 前端路由；
  - 管理后台 SPA：托管 `/admin`、`/admin/*` 及 `/admin/assets/*`，但**仅对已登录的 `staff` / `owner` 开放**；未登录或普通用户访问 `/admin` 会直接回落返回主站 SPA（显示普通 404 页），访问 `/admin/assets/*` 直接返回 404。
- **无产物时**：Fastify 自动跳过静态托管，以纯 API 模式正常运行。
- 如需自定义静态资源路径，可通过环境变量 `APP_VIEW_DIR` 指定（默认 `assets/view`）。

## 如何构建并放入产物

在前端仓库 `passport-view`（本地通常位于 `../view`）中执行：

```bash
# 1. 同时构建主站（dist/）与管理后台（dist/admin/）
pnpm build

# 2. 将 dist 目录下的全部产物复制到本目录（assets/view/）
```

Windows PowerShell 示例（在 `passport/server` 目录执行）：

```powershell
# 清空旧产物（保留 README.md）
Get-ChildItem .\assets\view -Exclude README.md | Remove-Item -Recurse -Force

# 复制最新构建产物
Copy-Item ..\view\dist\* .\assets\view\ -Recurse -Force
```

复制完成后的目录结构应如下：

```text
assets/view/
├── README.md
├── index.html
├── assets/
│   └── ...
└── admin/
    ├── index.html
    └── assets/
        └── ...
```

## Docker Compose 部署

`docker-compose.yml` 默认将宿主机的 `./assets` 以只读方式挂载到容器内 `/app/assets`：

- 宿主机 `./assets/view/` 放入前端产物后，重启或启动容器即可自动托管前端；
- 如果不放产物，容器同样可以作为纯 API 服务正常运行。
