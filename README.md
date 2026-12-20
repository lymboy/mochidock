<div align="center">
  <a href="https://lymboy.github.io/mochidock/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/cover-dark.png">
      <img src="docs/showcase/cover-light.png" width="100%" alt="MochiDock 麻薯屋。电脑上的资源卡片和手机上的环境、文档与笔记面板">
    </picture>
  </a>
  <p><strong>把同一个项目的测试地址、生产入口和上线手册，收进一张卡片。</strong></p>
  <p>
    <a href="https://github.com/lymboy/mochidock/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/lymboy/mochidock?style=flat-square&amp;label=Release&amp;color=d34e78"></a>
    <a href="https://github.com/lymboy/mochidock/actions/workflows/desktop.yml"><img alt="桌面版构建" src="https://github.com/lymboy/mochidock/actions/workflows/desktop.yml/badge.svg"></a>
    <a href="https://github.com/lymboy/mochidock/actions/workflows/verify.yml"><img alt="数据库与浏览器测试" src="https://github.com/lymboy/mochidock/actions/workflows/verify.yml/badge.svg"></a>
    <a href="https://lymboy.github.io/mochidock/"><img alt="在线演示" src="https://img.shields.io/badge/Live-Demo-8464bf?style=flat-square"></a>
  </p>
  <p><a href="https://lymboy.github.io/mochidock/"><b>在线试用</b></a> · <a href="#desktop"><b>桌面下载</b></a> · <a href="#quick">Docker</a> · <a href="#storage">配置</a> · <a href="#dev">开发</a></p>
</div>

**MochiDock 麻薯屋** 是一款个人网址与笔记管理工具。工作时，把代码仓库、集群和监控面板按项目整理。下班后，也可以用它收藏旅行攻略、设计灵感和正在学的课程。

想先试试手感？打开[在线演示](https://lymboy.github.io/mochidock/)，把鼠标移到一张卡片上，或按 <kbd>Ctrl</kbd> + <kbd>K</kbd> 搜索 `用户设置`。Mac 用 <kbd>⌘</kbd> + <kbd>K</kbd>。

> 演示站有 12 个示例，改动只保存在当前浏览器。请勿填写敏感信息。自动解析网页、服务端检索和账号登录需要桌面版或自托管服务。

<a id="desktop"></a>

## 下载桌面版

| 系统 | 下载 | 如何打开 |
| --- | --- | --- |
| **Windows** · x64 | [单文件 EXE ↓](https://github.com/lymboy/mochidock/releases/latest/download/MochiDock-windows-amd64.exe) | 双击运行 |
| **macOS 14+** · Apple Silicon / Intel | [通用版 ZIP ↓](https://github.com/lymboy/mochidock/releases/latest/download/MochiDock-macos-universal.zip) | 解压，将 `MochiDock.app` 拖到「应用程序」 |
| **Ubuntu 22.04+** · x64 桌面 | [安装包 DEB ↓](https://github.com/lymboy/mochidock/releases/latest/download/MochiDock-ubuntu-amd64.deb) | 安装后在应用菜单搜索「麻薯屋」 |

**双击就能用。** 桌面版把 React 前端、Go 服务和 SQLite 打进同一个应用。默认使用 Wails 独立窗口，点开收藏时交给系统浏览器。Windows 需要 WebView2，macOS 使用系统 WebKit，Ubuntu 用 `apt` 安装 DEB 时会一并安装 WebKitGTK。

| 想怎样使用 | 怎样启动 |
| --- | --- |
| 在独立窗口里管理收藏 | 直接打开应用，默认 `desktop.mode=webview` |
| 和其他标签页放在一起 | 在托盘选择「在浏览器中打开」，或设置 `desktop.mode=browser`。OIDC 登录自动选用系统浏览器 |
| 只在本机启动服务 | 给桌面程序加 `--no-browser`，访问 [127.0.0.1:18760](http://127.0.0.1:18760/) |
| 电脑和手机访问同一个服务 | 使用 [Docker 部署](#quick)，配置 HTTPS 和登录保护。服务器无需图形环境 |

这些本地入口共用同一份配置和收藏，浏览器与独立窗口分别登录。想独立运行前端和 API，见[本地开发](#dev)。

> [!IMPORTANT]
> 首次登录用 **`admin` / `123456`**，请立即在「账号与退出」修改密码。默认仅监听本机，请勿转发端口。Windows 版未签名，macOS 版采用本地签名且未经 Apple 公证，系统可能提示未知来源或阻止启动。

[版本记录](https://github.com/lymboy/mochidock/releases) · [SHA-256 校验清单](https://github.com/lymboy/mochidock/releases/latest/download/SHA256SUMS) · [桌面版配置、备份和构建](docs/desktop.md)

## 换一个工作空间，保留以前的收藏

第一次打开就能看到所有资源。旧版收藏自动归入「默认空间」，原有分组会显示为一级文件夹。

| 想做什么 | 从哪里开始 |
| --- | --- |
| 分开工作与生活 | 点左上角兔子，创建「工作」和「个人」。可选启动时进入指定空间、上次使用的空间、全部空间，或每次先选 |
| 暂时收起旧项目 | 归档整个空间，首页与日常搜索会隐藏它。需要回查时选「全部空间」并勾选「包含已归档」，也可以恢复空间 |
| 整理学习资料 | 在单个空间点「目录」，依次新建「学习资料 → 后端 → Go」。可以拖动卡片到文件夹，也可以在手机上多选后批量移动 |
| 一眼看完 | 「全部」展开当前空间的所有层级。「全部空间」还能跨空间查看。方块、平铺和列表三种布局可独立切换 |

### 把书签带到另一台电脑

**在这台电脑上直接导入**　打开桌面独立窗口 → 右上角「导入与导出」→ 选择 Chrome 等浏览器的一份资料 → 预览并确认。无需先导出文件，也不用安装扩展。支持发现 Chrome、Edge、Brave、Vivaldi、Chromium 标准目录里的可读书签。找不到时请看[桌面导入说明](docs/desktop.md#迁移收藏)。

**已经有离线文件？**　直接拖入或点选浏览器书签 HTML、Chromium 的 `Bookmarks` 文件或麻薯屋 JSON。桌面和网页共用同一套格式识别与预览。浏览器模式、在线演示和自托管网页只接收你主动选择的文件。

选好目标空间和文件夹后，核对新增、重复与跳过数量。点「更换来源」可以重新选择，点「确认导入」才会写入。默认跳过同目录下环境网址相同的资源，也可以保留副本。

**只带走几项常用工具**　多选资源后导出 HTML，在另一台电脑的浏览器书签管理器中导入。无需安装扩展或登录同步账号。也可以导出当前筛选结果、指定空间或含子目录的整个文件夹。

**完整迁移**　选择「完整 JSON 备份（含已归档）」，在新设备上按备份中的空间恢复。笔记、文档、图标、标签、星标和各环境地址一起迁移。已有同名空间会合并，已有资源不会被改写。也支持导入旧版 JSON 数组。

> HTML 只保留目录、名称和网址，默认使用首个环境，跳过识别出的内网、含参数或片段等地址。筛选无法识别所有敏感内容。迁移前请核对目录名和链接，遵守设备与数据使用规定。JSON 为明文，请妥善保管。
>
> 单次导入文件和 API 请求各限 32 MiB，单次批量写入最多 20,000 项，单条资源限 512 KiB，目录最多 48 层。大库请按文件夹分批迁移，或停机备份数据库。

## 找到入口，也找到当时的笔记

<table>
  <tr>
    <td width="50%" valign="top"><strong>悬停，直接选环境</strong><br><br><img src="docs/showcase/menu.png" width="100%" alt="Kubernetes 快捷面板，含测试和生产地址、上线手册和 VPN 提醒"></td>
    <td width="50%" valign="top"><strong>一次搜索，同时找功能和内容</strong><br><br><img src="docs/showcase/search.png" width="100%" alt="搜索用户设置，显示一个快捷操作以及文档标题、正文和笔记中的四处匹配"></td>
  </tr>
  <tr>
    <td valign="top">点击名称打开首个地址。鼠标悬停可打开或复制其他地址。手机上轻触卡片的路径按钮，环境、文档和笔记就会从底部展开。</td>
    <td valign="top">输入「用户设置」，既能打开偏好设置，也能找到笔记里写过的操作步骤。用 ↑ ↓ 选择，Enter 打开，Esc 收起。</td>
  </tr>
</table>

### 三种视图，随时切换

**方块**适合浏览描述和标签，**平铺**适合凭图标快速定位，**列表**方便逐行核对。给常用入口加星标，也可以按目录和标签筛选。主题与布局偏好保存在当前浏览器。

<details>
<summary><strong>展开查看浅色平铺与深色列表</strong></summary>

**平铺** · 一屏浏览常用工具

![浅色平铺视图，展示开发、设计和基础设施工具](docs/showcase/tiles.png)

**列表** · 同时查看名称、用途、分组与标签

![深色列表视图，按行展示标签和入口](docs/showcase/list.png)

</details>

### 粘贴网址，自动补全

在「添加资源」的第一行粘贴网址，停顿约半秒或移开焦点，麻薯屋就会尝试读取网页标题、简介和图标。你可以继续输入或直接保存。手动改过的字段会保留，也可以上传自己的 Logo。

**标题和简介齐全时不调用 AI。** 如果你配置了生成服务，只有缺少标题或简介才会尝试补全缺失字段，并可同时建议分组、标签和使用笔记。请在保存前核对生成的内容。已保存的卡片不会被迟到的解析结果改写。

<details>
<summary><strong>接入自己的生成服务</strong></summary>

默认关闭。桌面版在配置文件中设置 `guide.url` 和 `guide.key`，Docker 版设置 `GUIDE_URL` 和 `GUIDE_KEY`。前者是完整的 HTTPS 接口地址，同一网络命名空间也可用 HTTP 回环地址 `127.0.0.1`。后者是至少 32 字符的随机服务密钥，用于后端之间的请求。模型和供应商凭据由你自己的生成服务管理。请在受控网络或登录保护下开启，注意供应商费用。

Go 向该地址发送 JSON 格式的 POST 请求，使用 <code>X-Guide-Key</code> 传递服务密钥。接口示例如下。

```json
{"title":"Vue.js","summary":"","excerpt":"Get Started · Tutorial · Examples"}
```

生成服务返回 HTTP 200 和结构化 JSON。可返回名称（<code>name</code>，上限 100 字）、描述或笔记，不确定的字段可省略。描述上限 140 字，分组 24 字，标签 1 至 5 个，每个最多 32 字且不含分隔符，纯文本笔记上限 600 字。无法生成时可返回 204，编辑器保留普通网页信息。

```json
{"description":"Vue.js 的入门教程与示例入口","group":"研发工具","tags":["Vue","前端"],"notes":"从 Get Started 了解基本用法，再对照 Tutorial 和 Examples 学习。"}
```

- 只处理无查询参数的公开 HTTPS 页面，跳过识别出的登录页。不向模型发送验证页正文。网页内容会送往配置的生成服务，请勿用于包含隐私或凭据的页面。不会附带用户会话、本地笔记或收藏列表。
- 提取标题、简介和最多 2,400 字的正文摘录。浏览器仅用一次性凭证领取建议，凭证限同一账号，30 秒内有效。多副本部署需保持两个请求落在同一 API 实例。
- 每个 API 实例最多同时生成 2 份，每分钟最多 8 次，超时 15 秒。移除两项配置并重启即可关闭。

</details>

### 试试这样搜

| 输入 | 可以找到 |
| --- | --- |
| `用户设置` 或 `/settings` | 打开主题和布局偏好，同时查看命中的个人内容 |
| `基础设施 上线手册` | 在基础设施分组找到《上线手册》，直接阅读已保存的正文 |
| `VPN 测试` | 在笔记、标签、环境名和网址等字段之间组合查找 |

在资源编辑器中选择 **添加文档 → 添加正文**，可粘贴原文或摘录。只保存链接时，检索范围限于标题和网址。应用不会跟随文档链接抓取私有页面。单次资源保存请求上限为 512 KiB，包含图片和全部文档。

<details>
<summary><strong>查看匹配规则与搜索 API</strong></summary>

浏览器即时匹配已加载的收藏。桌面版和自托管版在停止输入 150 毫秒后请求服务端，切换关键词会取消旧请求。搜索范围跟随工作空间和目录，包含子目录。下方卡片仍保留标签和收藏筛选。连续命中优先，支持大小写、全角英文和按原顺序跳过最多三个字符。每项资源展示最相关的一处命中。

服务端通过 [OpenAPI](api/openapi.yaml) 提供独立搜索接口。下例适用于本机个人模式，接入登录后需要同时携带有效会话。

```sh
curl -sS http://127.0.0.1:8088/api/search \
  -H 'X-Mochi: 1' -H 'Content-Type: application/json' \
  -d '{"query":"用户设置","limit":20}'
```

`actions` 返回可执行功能，`matches` 包含资源 ID、版本、命中字段、片段和可选文档序号，`total` 是匹配的资源总数。查询最多 128 个字符、12 个词，单次返回 1–100 条资源。Go 服务按账号缓存检索字段，每次查询通过数据库校验版本和创建时间，变更后重建。无需单独部署搜索服务。

</details>

<a id="quick"></a>

## 用 Docker 启动

前端由 Nginx 提供静态页面，Go 进程只提供 API。两个镜像有独立的构建上下文，可以分别升级。准备好 Git 和 Docker Compose 后运行以下命令。

```sh
git clone https://github.com/lymboy/mochidock.git
cd mochidock
docker compose up -d --build --wait
```

打开 **[localhost:8088](http://localhost:8088)**。首次使用从空白收藏夹开始。Compose 只在本机发布前端端口，API 和 SQLite 数据卷保留在内部。已有源码时直接执行最后一行。可设置 `MOCHI_PORT` 更换端口。

> [!IMPORTANT]
> Docker 默认的 `personal` 模式无需密码，适合本机自用。不要把该模式直接发布到公网。若需要统一登录，选择 [外部认证模式](docs/authentication.md)。桌面版的本地账号只用于桌面版。

<details>
<summary><b>从单镜像部署升级</b></summary>

先备份原数据卷，停止旧应用后再切换。同一份 SQLite 数据只能交给一个实例管理。若原卷名为 `mochidock-data`，在项目中新建 `compose.override.yaml`，将 Compose 的逻辑卷映射到原卷。

```yaml
volumes:
  data:
    external: true
    name: mochidock-data
```

原来的单人数据仍在 `resources` 表中。开启外部认证后数据按身份另存，旧数据不会自动归给第一个登录的人。

</details>

<a id="storage"></a>

## 存储与登录

| 使用方式 | 数据保存位置 | 登录方式 |
| --- | --- | --- |
| 在线演示 | 当前浏览器的 localStorage | 无需登录 |
| 桌面应用 | 默认在用户目录的 `.mochidock/mochi.db` | 本地管理员或 [OIDC](docs/desktop.md#oidc) |
| Docker 自托管 | 默认在 Compose 的 `data` 卷 | 个人模式或 [外部认证](docs/authentication.md)，可搭配 [OIDC 适配器](deploy/oidc/README.md) |

**想在手机上访问？** 先试用支持触控的在线演示。需要访问自己的收藏时，可在受控网络中自托管，并配置 HTTPS 和登录保护。桌面应用只监听当前电脑的回环地址。

**需要保留本地账号与配置？** 退出桌面应用后，备份整个 `.mochidock` 目录，包含 SQLite 数据和 `application.properties` 配置。JSON 迁移只携带收藏数据，不含账号、会话或启动偏好。

<details>
<summary><strong>切换 SQLite、MySQL 或 PostgreSQL</strong></summary>

桌面版编辑 [application.properties](desktop/application.properties) 中的 `db.driver` 和 `db.dsn`，然后重启程序。Docker 版通过仅本人可读的 `.env` 设置下面两个变量，再运行 `docker compose up -d --wait` 使配置生效。

| 后端 | DB_DRIVER | DB_DSN |
| --- | --- | --- |
| SQLite | `sqlite3` | 留空，使用对应版本的默认位置 |
| MySQL | `mysql` | `user:password@tcp(db:3306)/mochi?charset=utf8mb4` |
| PostgreSQL | `postgres` | `postgres://user:password@db:5432/mochi?sslmode=verify-full` |

外部数据库需提前创建，首次建表需要 DDL 权限。升级到 v0.3 时，除原有资源表外还需新增 `mochidock_libraries`。若运行账号只有读写权限，请先让管理员在同一库建表，授予该表读写权限。切换连接不会迁移旧数据。备份 Docker 里的 SQLite 时请先停止容器，再备份整个数据卷。外部数据库使用各自的备份工具。

<code>v0.2 → v0.3</code> 手动预建工作空间表时，MySQL 请把下方的 `TEXT` 改为 `MEDIUMTEXT`。

```sql
CREATE TABLE IF NOT EXISTS mochidock_libraries (
  owner_id VARCHAR(64) PRIMARY KEY,
  version BIGINT NOT NULL,
  body TEXT NOT NULL
);
```

</details>

<details>
<summary><strong>为什么有些网站不能自动解析？</strong></summary>

自托管版在第一行粘贴网址、停止输入约半秒或离开输入框时自动读取网页。切换地址会取消旧请求，手动编辑的字段会保留。结果返回前可以继续填写，或直接用域名作为名称保存。只打开已有资源、添加其他环境或文档都不会触发解析。

若公开首页返回验证页或可用内容太少，开启 AI 后可附带公开主域名（<code>domain</code>）辅助识别。此时生成的名称和简介是推测，请核对。域名提示只用于根域名或其 www 首页，不包含路径、查询参数和租户子域名。模型无法识别时仍可手工编辑。

后端只读取公开 HTML，不运行 JavaScript，不携带浏览器登录状态。网站图标由浏览器直接加载，需要避免外部请求时请上传本地图片（PNG、JPEG、WebP，最大 256 KiB）。

仅允许公网 IPv4 的 80 和 443 端口，逐跳检查目标，最多跟随三次重定向，读取上限 512 KiB，超时六秒。内网、需要登录的页面、仅支持 IPv6 的网站或使用保留地址的代理 DNS 可能无法解析。仍可手动添加网址、描述和图标。

</details>

<a id="dev"></a>

## 本地开发

先读 [项目导览与维护约定](AGENTS.md)。运行独立 API 和前端需要 Go 1.24.10 或更高版本、C 编译器（SQLite 使用 CGO）、Node.js 24 和 npm。桌面版和 OIDC 适配器使用单独的 Go 模块，构建步骤见 [桌面打包指南](docs/desktop.md#build) 和 [OIDC 接入指南](deploy/oidc/README.md)。

```sh
# 终端一 · 项目根目录
CGO_ENABLED=1 go run .

# 终端二 · Vite 将 /api 转发到本机 8080
cd web
npm ci
npm run dev
```

打开 Vite 打印的地址。浏览器使用相对路径调用同源 API，开发代理与部署反向代理均可使用。[OpenAPI 契约](api/openapi.yaml)定义字段类型。前端请求层、演示数据、编辑器和悬浮面板位于 `web/src/`，后端按资源模型、存储、会话、网页解析和 HTTP 分包。

<details>
<summary><strong>开发命令与集成测试</strong></summary>

浏览器测试会写入数据，请使用隔离实例，避免操作自己的收藏。

| 任务 | 在项目根目录执行 |
| --- | --- |
| 后端静态检查 | `CGO_ENABLED=1 go vet ./...` |
| 前端类型检查及构建 | `cd web && npm run build` |
| 独立演示站构建 | `cd web && VITE_DEMO=true npm run build` |
| API 镜像 | `docker build -t mochidock-api .` |
| 前端镜像 | `docker build -t mochidock-web web` |
| 生成接口类型 | `npx --yes openapi-typescript@7.13.0 api/openapi.yaml -o web/src/api/schema.d.ts` |
| 浏览器集成验证 | `node web/journey.mjs http://127.0.0.1:8088/` |
| 自动补全与切换网址验证（需后端可访问 example.org） | `node web/preview.mjs http://127.0.0.1:8088/` |
| AI 指南集成验证（可选，需在隔离个人模式开启真实生成服务，会消耗额度并保留一条测试资源） | `node web/guide.mjs http://127.0.0.1:8088/` |
| 悬浮、跳转与触控验证 | `node web/hover.mjs http://127.0.0.1:8088/` |
| 目录、书签迁移、归档与写入冲突 | `node web/library.mjs http://127.0.0.1:8088/` |
| 桌面端与移动端搜索验证 | `node web/search.mjs http://127.0.0.1:8088/` |

AI 集成验证先读取 Vue 官网，确认标题和简介齐全时没有请求生成服务。然后读取缺少简介的网页，默认使用 example.org，可在命令最后追加另一个可访问的公开 HTTPS 网址作为测试目标。

浏览器验证需要本机 Chrome 和已启动的隔离测试实例。它会创建随机命名的资源，添加两个环境和一份文档，收藏、编辑笔记、刷新、筛选、切换视图、展开详情，再删除该条测试记录。用 `HOLD=30000` 在删除前暂停 30 秒，便于直接核对数据库。

</details>

---

<div align="center">
  <sub>Made with Go, React, Lucide and Simple Icons · 品牌图标及商标归各自权利人所有。</sub>
</div>
