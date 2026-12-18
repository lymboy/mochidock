<div align="center">
  <img src="web/public/bunny.svg" width="88" alt="麻薯兔">
  <h1>MochiDock · 麻薯坞</h1>
  <p><strong>把常用网址、环境入口和使用笔记，收进同一张卡片。</strong></p>
  <p>A cozy personal launchpad for services, docs and notes.</p>
  <p>
    <a href="https://lymboy.github.io/mochidock/"><img alt="Live demo" src="https://img.shields.io/badge/Launch-Demo-e05b80?style=flat-square"></a>
    <a href="https://github.com/lymboy/mochidock/actions/workflows/pages.yml"><img alt="Pages" src="https://github.com/lymboy/mochidock/actions/workflows/pages.yml/badge.svg"></a>
    <img alt="Go and React" src="https://img.shields.io/badge/Go_+_React-TypeScript-6860ad?style=flat-square">
    <img alt="Docker" src="https://img.shields.io/badge/Docker-self--hosted-3186bc?style=flat-square">
  </p>
  <p><a href="https://lymboy.github.io/mochidock/"><b>在线试用 ↗</b></a>　·　<a href="#quick">Docker 启动</a>　·　<a href="#storage">数据存储</a>　·　<a href="#dev">本地开发</a></p>
</div>

[![浅色方块视图，按分组浏览收藏的工具](docs/desktop.png)](https://lymboy.github.io/mochidock/)

## 一张卡片，收好一件事

比如给「订单系统」建一张卡片。把测试环境放在首行，再添加生产环境、发布指南和一条「先连 VPN」的笔记。下次按 **⌘ K** 或 **Ctrl K** 搜索「订单」，点击名称直达测试环境，桌面端悬停卡片即可点击各个环境的完整地址。手机上轻触卡片下方的分组按钮，底部面板会列出访问地址、文档和笔记。键盘用户可以聚焦分组按钮后按 Enter 展开，按 Esc 返回。

<table>
<tr>
<td width="32%"><img src="docs/mobile.png" alt="手机上的麻薯坞"></td>
<td valign="middle">

### 选一个顺手的视图

**方块**　看描述和标签，适合从一组工具里挑选。

**平铺**　靠图标快速定位，给常用入口留出更多空间。

**列表**　逐行浏览，方便整理和编辑。

### 让收藏更容易找到

- 星标常用入口，按分组或标签筛选。
- 搜索覆盖名称、描述、地址、文档标题和笔记。
- 从网页读取标题、描述及同站图标，也可上传自己的 Logo。
- 用日月按钮切换主题，浏览器会记住上次的选择。
- 点击右上角下载按钮导出 JSON。

</td>
</tr>
</table>

> [!NOTE]
> **Pages 是独立的静态体验版。** 首次打开提供 12 个示例。修改保存在当前浏览器的 localStorage 中，不连接自托管数据库。请勿在演示站填写敏感信息。网页解析需要 Go 后端。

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
> 默认的 `personal` 模式无需密码，适合本机自用。不要把该模式直接发布到公网。若需要登录，选择 [外部认证模式](docs/authentication.md)。项目不内置通用密码，不绑定具体身份平台。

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
## 数据存储

通过仅本机可读的 `.env` 设置两个变量，重新启动 Compose 即可切换数据库。以下值仅展示格式，选择一行对应的配置即可。

| 后端 | DB_DRIVER | DB_DSN |
| --- | --- | --- |
| SQLite | `sqlite3` | 留空，默认写入 `data/mochi.db` |
| MySQL | `mysql` | `user:password@tcp(db:3306)/mochi?charset=utf8mb4` |
| PostgreSQL | `postgres` | `postgres://user:password@db:5432/mochi?sslmode=verify-full` |

外部数据库需提前创建，首次建表需要 DDL 权限。外部认证模式可先由数据库管理员创建专用表，再授予运行账号该表的读写权限。切换连接不会迁移旧数据。SQLite 备份请先停容器，再备份整个数据卷。外部数据库使用各自的备份工具。JSON 导出适合查看与迁移开发，目前没有一键导入。

<details>
<summary><strong>为什么有些网站不能自动解析？</strong></summary>

点击「解析」时，后端读取公开 HTML，不运行 JavaScript，不携带浏览器登录状态。只补全空白字段，请在保存前核对结果。网站图标由浏览器直接加载，需要避免外部请求时请上传本地图片（PNG、JPEG、WebP，最大 256 KiB）。

仅允许公网 IPv4 的 80 和 443 端口，逐跳检查目标，最多跟随三次重定向，读取上限 512 KiB，超时六秒。内网、需要登录的页面、仅支持 IPv6 的网站或使用保留地址的代理 DNS 可能无法解析。仍可手动添加网址、描述和图标。

</details>

<a id="dev"></a>
## 本地开发

准备 Go 1.24.10 或更高版本、C 编译器（SQLite 使用 CGO）、Node.js 24 和 npm。

```sh
# 终端一 · 项目根目录
CGO_ENABLED=1 go run .

# 终端二 · Vite 将 /api 转发到本机 8080
cd web
npm ci
npm run dev
```

打开 Vite 打印的地址。浏览器使用相对路径调用同源 API，开发代理与部署反向代理均可使用。[OpenAPI 契约](api/openapi.yaml)定义字段类型。前端请求层、演示数据、编辑器和悬浮面板位于 `web/src/`，后端按资源模型、存储、会话、网页解析和 HTTP 分包。

| 任务 | 在项目根目录执行 |
| --- | --- |
| 后端静态检查 | `CGO_ENABLED=1 go vet ./...` |
| 前端类型检查及构建 | `cd web && npm run build` |
| 独立演示站构建 | `cd web && VITE_DEMO=true npm run build` |
| API 镜像 | `docker build -t mochidock-api .` |
| 前端镜像 | `docker build -t mochidock-web web` |
| 生成接口类型 | `npx --yes openapi-typescript@7.13.0 api/openapi.yaml -o web/src/api/schema.d.ts` |
| 浏览器集成验证 | `node web/journey.mjs http://127.0.0.1:8088/` |
| 悬浮、跳转与触控验证 | `node web/hover.mjs http://127.0.0.1:8088/` |

浏览器验证需要本机 Chrome 和已启动的隔离测试实例。它会创建随机命名的资源，添加两个环境和一份文档，收藏、编辑笔记、刷新、筛选、切换视图、展开详情，再删除该条测试记录。用 `HOLD=30000` 在删除前暂停 30 秒，便于直接核对数据库。

---

<div align="center">
  <sub>Made with Go, React, Lucide and Simple Icons · 品牌图标及商标归各自权利人所有。</sub>
</div>
