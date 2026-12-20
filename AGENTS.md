# MochiDock · 麻薯屋维护指南

麻薯屋是个人使用的服务导航和书签工具。用户可以把同一服务的多套环境、文档、笔记、Logo、分组和标签放在一张卡片里。设计目标是少输入、少跳转，在电脑和手机上都好用。入口见 [README](README.md) 和 [在线演示](https://lymboy.github.io/mochidock/)。

## 接手时先做什么

1. 先运行 `git status -sb` 和 `git log -1 --oneline`，确认当前分支及已有改动。用 `gh release view` 核对公开版本，主分支可能包含尚未发布的代码。
2. 确认任务涉及下表中的哪种运行方式。先读对应入口和配置，再决定最小改动范围。改动共用逻辑时，检查其他运行方式是否受影响。
3. 先确定真实的验收场景和隔离数据目录。不要在用户正在使用的收藏库、账号或生产服务上运行会写入、改密或删除数据的测试。

## 三种运行方式

| 入口 | 启动与数据 | 登录边界 |
| --- | --- | --- |
| 桌面版 | [desktop/main.go](desktop/main.go) 内嵌 `desktop/dist`，仅监听 `127.0.0.1:18760`，默认 SQLite。[Wails 窗口](desktop/tray.go) 可切换系统浏览器，`--no-browser` 跳过图形入口 | `auth.mode=local` 初始化本地管理员，`oidc` 使用内置客户端和系统浏览器。配置错误时必须拒绝启动 |
| Docker / 独立 API | [compose.yaml](compose.yaml) 用 Nginx 提供前端，代理到 [Go 服务](main.go)。Compose 入口默认 `127.0.0.1:8088`，API 默认 8080 | `AUTH_MODE=personal` 默认免登录，`external` 调用回环验证服务。对外开放前配置 HTTPS 与鉴权 |
| GitHub Pages | 构建时 `VITE_DEMO=true`，用 [演示数据](web/src/catalog/demo.ts) 和浏览器 localStorage | 无服务端登录、网页解析或远程检索。打包桌面版时明确关闭演示模式 |

桌面版首次启动会创建 `~/.mochidock/application.properties` 和 `mochi.db`，Windows 对应 `%USERPROFILE%\.mochidock`。初始账号见 [桌面指南](docs/desktop.md)。改过的密码不能在重启、升级时被重置。桌面版读取 [配置模板](desktop/application.properties)，同名环境变量覆盖文件值。测试时通过 `--config` 选择独立目录里的文件，避免共用默认库。

## 改一个功能，要看哪些文件

| 功能 | 代码入口 | 维护要点 |
| --- | --- | --- |
| 首页与卡片 | [App.tsx](web/src/catalog/App.tsx)、[ResourceCard.tsx](web/src/catalog/ResourceCard.tsx)、[useResourcePopover.ts](web/src/catalog/useResourcePopover.ts) | 方块、平铺、列表都要能打开多环境链接。覆盖鼠标悬停、键盘操作、手机点按与关闭 |
| 工作空间与书签 | [目录与迁移](web/src/library/)、[事务](internal/storage/library.go)、[归属规则](internal/catalog/library.go) | 旧资源归入默认空间，Group 表示末级目录。读写按账号隔离，归档只控制展示。预览后的批量写入核对整库版本，遇到冲突全部回滚。同步检查演示版与桌面导出 |
| 本机书签 | [原生发现](desktop/bookmarks.go)、[Wails 桥接](desktop/desktop.js)、[来源选择](web/src/library/ImportSource.tsx) | 仅在独立窗口通过带随机密钥的消息发现资料。禁止增加可读本机书签的 HTTP 接口或接受调用方提供的本机路径。普通网页保留文件导入 |
| 新增与编辑 | [Editor.tsx](web/src/catalog/Editor.tsx)、[useResourceDraft.ts](web/src/catalog/useResourceDraft.ts)、[metadata](internal/metadata/) | 首地址自动解析，优先网页元数据。仅缺标题或简介时尝试可选 AI 补全。保留手动输入，丢弃旧网址的迟到响应 |
| 全文搜索 | [浏览器搜索](web/src/search/)、[Go 搜索](internal/search/index.go)、[索引缓存](internal/storage/search.go) | 同时搜功能和内容。修改匹配规则时同步两端，覆盖已保存的文档正文、字段权重、跨账号隔离和版本更新 |
| API 与数据 | [接口契约](api/openapi.yaml)、[前端请求](web/src/api/client.ts)、[路由](internal/transport/server.go)、[存储](internal/storage/catalog.go) | 保持相对路径和 `X-Mochi` 请求头，写入保留版本冲突检查。更新契约后重新生成类型 |
| 身份与授权 | [桌面登录](desktop/identity.go)、[本地账号](desktop/local.go)、[外部会话](internal/session/external.go)、[OIDC 共用实现](deploy/oidc/bridge/bridge.go) | 桌面和服务器共用 OIDC 客户端。身份只取自验证后的会话。登录、撤销、过期和退出都应验证 |

### 保持数据和凭据隔离

- 工作空间、空目录和版本存放在 `mochidock_libraries`。个人收藏在 `resources`，本地密码哈希在 `mochidock_local_account`，外部账号收藏在 `mochidock_account_resources`。切换模式不会自动迁移数据。不要把旧库交给首个登录用户。
- 这是公开仓库。个人域名、生产回调、密钥、Cookie、数据库快照和私有服务地址留在部署环境。文档与截图使用公开示例和保留域名。不要把特定 Java 服务或模型供应商写死进客户端。
- 网页抓取只访问允许的公开目标，每次重定向重新检查。保留超时、响应体上限和单次使用的 AI 凭证。不要向生成服务发送私有笔记或用户登录态。
- 临时验证资料放在已忽略的 `.agent-work/`。公开截图放在 [docs/showcase](docs/showcase/)，提交前检查图片、配置与暂存区。

## 本地开发与真实验收

独立开发使用 Node.js 24、Go 1.24.10 或更高版本及 C 编译器。桌面和 OIDC 模块使用各自的 `go.mod`，当前需要 Go 1.26.10。根目录的 `go vet ./...` 不覆盖嵌套模块。

```sh
# 仓库根目录，使用独立 Compose 项目和空闲端口
npm ci --prefix web
MOCHI_PORT=18088 docker compose -p mochi-check up -d --build --wait
node web/journey.mjs http://127.0.0.1:18088/
node web/hover.mjs http://127.0.0.1:18088/
node web/search.mjs http://127.0.0.1:18088/
node web/library.mjs http://127.0.0.1:18088/
MOCHI_PORT=18088 docker compose -p mochi-check stop
```

首次运行前确认当前环境没有指向真实数据库、身份平台或生成服务的覆盖配置，且测试项目名称未被占用。上述流程需要本机 Chrome。检查保存结果、重启后的记录及 UI 行为。浏览器测试会写入数据，`web/guide.mjs` 还会调用真实生成服务并消耗额度。

| 改动 | 验证方式 |
| --- | --- |
| API 或前端 | 参照 [Verify](.github/workflows/verify.yml) 核对 OpenAPI 类型、前端构建、Go 静态检查，并运行相应浏览器场景 |
| 数据库 | 在对应的隔离 SQLite、MySQL 或 PostgreSQL 上检查真实持久化、更新冲突和搜索结果 |
| 浏览器导入 | 前端构建到 `desktop/dist` 后，运行 `node desktop/bookmarks.mjs <临时目录>` 验证两份真实 Chrome 资料与原生窗口。追加程序路径验证离线文件和重复导入。避免使用个人浏览器资料 |
| 桌面打包 | 按 [构建说明](docs/desktop.md#build) 先构建前端，再打包。用 [desktop/journey.mjs](desktop/journey.mjs) 验证发布包登录、改密、重启、读回和退出，再用 [desktop/window.mjs](desktop/window.mjs) 验证系统 WebView。Wails 依赖留在桌面模块，服务端不依赖图形库 |
| OIDC | 参照 [接入说明](deploy/oidc/README.md) 使用隔离身份平台完成回调、受保护读写、撤销及重新授权，检查撤销后下一次访问是否返回 401 |

编译或静态检查通过不代表业务流程已验证。缺少真实依赖时，明确标注受阻环节，不用模拟结果代替。

## 文档与发布

1. 用户功能、配置、截图或支持平台变化时，同步更新 [README](README.md)、[桌面说明](docs/desktop.md)、[认证指南](docs/authentication.md) 中受影响的部分。项目结构或验证流程变化时更新本文件。
2. [Pages](.github/workflows/pages.yml) 部署独立演示。推送主分支和发布桌面安装包是两项独立操作。[Desktop](.github/workflows/desktop.yml) 按路径触发，也可手动运行。
3. 发布新版时核对 [Windows 资源](desktop/app.rc)、[macOS 元数据](desktop/Info.plist) 和 [Ubuntu 打包脚本](desktop/package.sh) 的版本。检查同一提交的三端任务，下载实际产物、计算 `SHA256SUMS`，核对 Release 标签、下载链接和摘要。
4. 完成后报告提交、测试场景、实际发布范围以及未覆盖的部分。仓库中保留通用实现，个人服务器的部署状态要独立核实。
