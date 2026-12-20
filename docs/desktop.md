# MochiDock 桌面版

[下载最新版本](https://github.com/lymboy/mochidock/releases/latest) · [默认配置](../desktop/application.properties) · [自动构建记录](https://github.com/lymboy/mochidock/actions/workflows/desktop.yml)

## 打开应用

- **Windows x64**　双击 `MochiDock-windows-amd64.exe`，任务栏通知区域会出现兔子图标。程序可以放在任意目录。独立窗口需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
- **macOS 14 及以上**　解压 ZIP，把 `MochiDock.app` 移到「应用程序」。独立窗口将原生红黄绿按钮和导航放在同一行，可从导航空白处拖动窗口。登录和账号页可拖动卡片外的背景。系统菜单栏提供打开、查看配置目录与退出操作。通用包内含 arm64 和 x86_64。
- **Ubuntu 22.04 及以上的 x64 桌面**　在下载目录执行 `sudo apt install ./MochiDock-ubuntu-amd64.deb`，安装后以普通用户从应用菜单启动。托盘需要桌面环境支持 AppIndicator。也可运行 `mochidock --no-browser` 手动访问服务，按 Ctrl+C 退出。

桌面程序仅监听本机的 `127.0.0.1`，默认地址为 <http://127.0.0.1:18760/>。网页由应用自身提供，无需联网即可管理 SQLite 收藏。解析外部网站、加载远程 Logo、连接身份提供方等功能需要对应的网络连接。

> 首次登录使用 `admin` 和 `123456`。请立即在「账号与退出」修改密码。初始密码公开，同一台计算机上的其他进程和用户也可能访问回环端口。请勿将端口转发到其他网络。应用保存 bcrypt 密码哈希，修改密码后会使已有本地会话全部失效。重新启动不会重置密码。

### 选择打开方式

| 方式 | 行为 |
| --- | --- |
| `desktop.mode=webview`（默认） | Wails 3 使用系统 WebView，打开一个独立窗口。点击收藏在默认浏览器打开，导出 HTML 或 JSON 时请选择新文件名。关闭主窗口会退出应用 |
| `desktop.mode=browser` | 仅启动本机服务和托盘，自动打开默认浏览器。关掉标签页后仍可从托盘重新打开，选择「退出麻薯屋」停止服务 |
| `--no-browser` | 优先于上述配置，关闭窗口和托盘。手动打开本机地址，按 Ctrl+C 停止。Linux 桌面包仍依赖 GTK 和 WebKitGTK，无桌面环境的主机请使用[服务端版本](../README.md#quick) |

窗口和浏览器访问同一个回环服务，收藏存在同一份数据库。登录 Cookie、主题及布局偏好由各自的浏览器环境保存，切换后可能需要重新登录或刷新。旧版配置缺少 `desktop.mode` 时使用独立窗口，已有配置文件、密码及收藏会保留。可通过环境变量 `DESKTOP_MODE=browser` 临时切换。

当前 Windows 版本未做 Authenticode 签名，macOS 版本仅作本地签名，未经 Apple 公证。系统可能提示未知来源或阻止启动。请核对发布页的 SHA-256 与来源，按所在环境的软件信任规则安装。

## 迁移收藏

独立窗口和浏览器模式都从右上角「导入与导出」进入。独立窗口使用系统保存对话框，遇到同名文件请换一个文件名。浏览器模式使用浏览器下载设置。

### 直接导入本机书签

1. 在 Wails 独立窗口打开「导入」。麻薯屋会检查当前系统用户的标准目录，列出 Chrome、Edge、Brave、Vivaldi 和 Chromium 的书签来源。浏览器安装后还没保存过书签，可能不会出现。
2. 选择一份资料，例如「Chrome · 默认资料」或「Chrome · 资料 2」。名称对应浏览器的 `Default` 和 `Profile 2` 目录。若有单独的 `AccountBookmarks` 文件，账号书签会另列一项。刚保存的书签没出现时，等浏览器写入本地后点「重新检测」。
3. 核对标题和目录，选择目标位置。点「更换来源」可放弃预览。点「确认导入」后，书签写入当前配置的资源库。以后在浏览器里增删书签不会自动同步。

检测只检查目录和文件信息。点选后才读取相应的 `Bookmarks` 或 `AccountBookmarks` 文件，只提取名称、链接和文件夹层级。不会读取浏览历史、密码、Cookie 或修改浏览器文件。文件在本机解析，使用外部数据库时请留意确认后的数据去向。

**没有看到浏览器？** 自定义目录、加密书签、权限限制或其他浏览器可能无法直接读取。可以先从浏览器导出书签 HTML，再拖入或点选文件。也支持无扩展名的 Chromium 书签文件和麻薯屋 JSON。普通网页、托盘浏览器模式、OIDC 浏览器登录和 `--no-browser` 均使用文件导入，无需授予整个资料目录的访问权限。

### 导出与换机

- **给另一台电脑的浏览器用**　多选所需资源，导出书签 HTML，再在目标浏览器的书签管理器中导入。默认只导出第一个环境，检查跳过的网址和目录名称后再传输。
- **给另一份麻薯屋用**　导出完整 JSON，在新设备的空库里选择该文件，按原空间恢复。确认预览里的数量后再导入。已使用的库会按空间名合并，保留当前空间的归档状态。导入只新增资源，无法回滚对原条目的修改。
- **保留完整本地环境**　JSON 不含本地账号和应用配置。要一并保留它们，请按下文备份整个目录。使用外部数据库时另行备份数据库。

## 配置与备份

首次启动在当前用户目录创建专用文件夹。可以从托盘菜单直接打开。

| 操作系统 | 默认目录 |
| --- | --- |
| Windows | `%USERPROFILE%\.mochidock\` |
| macOS、Ubuntu | `~/.mochidock/` |

- `application.properties` 使用 UTF-8，按 `键=值` 填写。以 `#` 开头的行是注释。保存后退出程序再启动。不要为值额外加引号。
- `mochi.db` 存放本地账号及收藏。**先退出应用再备份整个目录**，保留同目录可能存在的 WAL 文件。配置和数据库可能含有私人网址、笔记及凭据，请限制目录访问。升级只需替换应用程序。
- 使用 `--config <路径>` 或 `MOCHI_CONFIG` 指定其他配置文件。未找到文件时会创建模板。SQLite 数据文件始终与所选配置文件同目录，独立资料请使用不同目录。
- 支持环境变量覆盖对应字段，如 `SERVER_PORT` 和 `OIDC_CLIENT_SECRET`。优先级为命令行指定的配置路径、环境变量指定的路径、默认路径。读取文件后，同名环境变量优先于文件值。

默认本地配置如下。

```properties
server.port=18760
desktop.mode=webview
browser.open=true
auth.mode=local
db.driver=sqlite3
preview.concurrency=4
```

`browser.open=false` 保留托盘，启动时不显示窗口或打开浏览器。端口被占用时先检查应用是否已在运行，或修改 `server.port`。网站解析并发数为 1 至 32。如需 [AI 补全](../README.md)，设置 `guide.url` 和 `guide.key`。

### 更换数据库

保留其他配置，修改 `db.driver` 和 `db.dsn`。可通过 `DB_DSN` 注入连接串。用实际的数据库地址与专用凭据替换示例。

| 驱动 | 连接串示例 |
| --- | --- |
| `sqlite3` | 省略 `db.dsn` |
| `mysql` | `user:password@tcp(127.0.0.1:3306)/mochidock?charset=utf8mb4` |
| `postgres` | `postgres://user:password@db.example.com/mochidock?sslmode=verify-full` |

切换数据库不会搬迁数据。首次启用本地登录会在目标库中创建管理员表 `mochidock_local_account`。本地模式使用 `resources`，OIDC 使用按用户隔离的 `mochidock_account_resources`。不要将本地模式指向其他人的共享数据库。

<a id="oidc"></a>
## OIDC

桌面版与 [服务器适配器](../deploy/oidc/README.md) 共用客户端代码。桌面版直接在进程内完成验证，无需另开验证服务。每次访问个人数据都会校验用户授权。`auth.mode=oidc` 时整个应用自动使用系统浏览器，方便复用已有的统一登录会话。身份提供方的页面不会进入桌面 WebView。

1. 在身份平台单独登记应用，精确填写回调地址 `http://127.0.0.1:18760/auth/callback`。改端口时同步更新。提供方需要允许回环 HTTP 回调，支持 Discovery、授权码、PKCE S256、`client_secret_basic`、`openid`、UserInfo 和令牌撤销。
2. 将配置中的 `auth.mode` 改成 `oidc`，补齐下面的参数。请为自己管理的每个安装单独配置凭据，避免把共享密钥打进安装包。仅支持公共客户端的身份平台暂不适用。
3. 重启后访问本地首页。已有统一登录会话时，身份平台可直接完成授权。没有会话时会显示身份平台的登录页。

```properties
auth.mode=oidc
oidc.issuer=https://id.example.com
oidc.client.id=your-client-id
# 推荐通过 OIDC_CLIENT_SECRET 环境变量提供，或取消下一行注释填入实际值
# oidc.client.secret=your-client-secret
# account.url=https://id.example.com/account
```

OIDC 模式关闭本地登录入口。配置错误、发现服务不可达或验证失败时不会回退为默认账号。退出应用会尝试撤销当前授权，统一登录会话由身份平台管理。重启或令牌过期后需重新授权。切换签发方时请使用独立的数据库或新目录，以免不同平台的同名主体关联到同一份数据。

<a id="build"></a>
## 从源码构建

三端共享 `web/`、`internal/` 和 `deploy/oidc/bridge/`。桌面入口位于独立的 Go 模块 `desktop/`。SQLite 使用 CGO，需要目标平台的 C 编译器。持续集成在各自系统上原生打包，macOS 使用两种架构的编译结果合并通用包。

从仓库根目录执行，准备 Node.js 24 和 Go 1.26.10。Windows 还需 PowerShell 7.3+ 与 x64 MinGW-w64 的 gcc、windres。

```powershell
./desktop/build.ps1
```

macOS 需要 Xcode 命令行工具。Ubuntu 22.04+ 使用 GTK 3 构建，先执行 `sudo apt install build-essential pkg-config dpkg-dev libgtk-3-dev libwebkit2gtk-4.1-dev`。

```bash
npm ci --prefix web
VITE_DEMO=false npm run build --prefix web -- --outDir ../desktop/dist
bash desktop/package.sh .agent-work/desktop-build
```

构建应在新的输出目录运行。集成验证通过 `node desktop/journey.mjs <可执行文件> <已有的临时目录>` 启动真实程序和 Chrome，在隔离用户目录里执行登录、收藏、改密、重启、读取和退出，并直接核对 SQLite 记录。完整步骤见 [Desktop 工作流](../.github/workflows/desktop.yml)。

在桌面前端构建完成后，从仓库根目录运行 `node desktop/bookmarks.mjs <已有的临时目录>`，通过 Chrome 书签管理器在隔离目录建立两份资料，验证原生窗口发现、切换、导入及 SQLite 持久化。追加桌面可执行文件路径可单独验证浏览器模式的离线拖放、预览和去重。需要可用的 Chrome（中文或英文界面），原生窗口测试还需图形环境。

`node desktop/window.mjs <已有的临时目录>` 额外构建一个带 DOM 自动化脚本的测试程序，在真实系统 WebView 内登录、保存、刷新并加星，再读取 SQLite 核对结果。测试脚本只通过 Go overlay 加入测试程序，不进入发布包。Linux CI 使用 Xvfb 提供显示环境。
