# MochiDock 的 OpenID Connect 适配器

这个可选服务实现 [MochiDock 会话校验协议](../../docs/authentication.md)。它将浏览器跳转到身份平台，在服务端以授权码、PKCE S256 和客户端密钥换取令牌。浏览器只持有随机会话 Cookie。默认的个人版与 Pages 演示无需此服务。

## 1　登记一个服务端应用

身份平台需支持 OIDC Discovery、授权码模式、`client_secret_basic`、`openid`、UserInfo 和令牌撤销端点。UserInfo 需要返回包含 `sub` 的 JSON。以下以站点 `https://app.example.com/desk/` 为例。

| 参数 | 示例或来源 |
| --- | --- |
| 回调地址 | `https://app.example.com/desk/auth/callback`，精确匹配 |
| `APP_URL` | `https://app.example.com/desk/`，末尾带斜杠 |
| `OIDC_ISSUER` | `https://id.example.com`，与发现文档中的 issuer 一致 |
| `OIDC_CLIENT_ID` | 应用的客户端标识 |
| `OIDC_CLIENT_SECRET` | 通过服务端密钥管理系统注入 |
| `ACCOUNT_URL` | 可选，身份平台的账号管理页 |
| `PORT` | 默认 18768，只监听 IPv4 回环地址 |

## 2　运行适配器

在此目录执行 `go build -o bridge .`，设置上表环境变量后运行 `./bridge`。也可在 Linux 上使用容器，确保网关、适配器和 API 共享网络命名空间。环境文件仅授权服务管理员读取，不放进仓库或构建上下文。

```sh
docker build -t mochidock-oidc .
docker run -d --name mochidock-oidc --network host --read-only \
  --restart unless-stopped --cap-drop ALL --security-opt no-new-privileges \
  --env-file /etc/mochidock/oidc.env mochidock-oidc
```

MochiDock API 的环境配置如下。数据库、元数据抓取等配置保持原样。

```dotenv
AUTH_MODE=external
APP_HOST=app.example.com
SESSION_URL=http://127.0.0.1:18768/verify
ACCOUNT_PATH=/desk/auth/account
```

## 3　接入 HTTPS 网关

下列片段假设 API 监听 127.0.0.1:8080，Web 静态文件已部署到 /srv/mochidock。按实际路径调整。所有代理层都应避免记录带授权码或状态参数的完整 URL。不要把适配器的 /verify 和 /ready 转发到公网。

```nginx
location = /_check {
    internal;
    proxy_pass_request_body off;
    proxy_set_header Content-Length "";
    proxy_set_header Host $host;
    proxy_set_header X-Mochi 1;
    proxy_pass http://127.0.0.1:8080/api/access;
}
location ~ ^/desk/auth/(entry|start|callback|account|logout)$ {
    access_log off;
    rewrite ^/desk/auth/(.*)$ /$1 break;
    proxy_redirect off;
    proxy_pass http://127.0.0.1:18768;
}
location /desk/api/ {
    proxy_set_header Host $host;
    proxy_pass http://127.0.0.1:8080/api/;
}
location /desk/ {
    auth_request /_check;
    error_page 401 = @login;
    alias /srv/mochidock/;
    index index.html;
}
location @login { return 302 /desk/auth/entry; }
```

## 4　验证和运维

- 首次访问应经过身份平台再回到应用。已有统一会话时无需重复验证。通过账号页可退出当前应用，统一登录会话独立管理。
- 每次校验都请求 UserInfo，核对其主体与已验签 ID Token 一致。身份平台拒绝令牌时返回 401，服务故障时拒绝访问并返回 503。应用退出会尝试向签发方撤销访问令牌。
- 使用单实例内存会话。重启、令牌自然过期后须再次发起授权，不保存刷新令牌。已打开的页面可能在下次操作时跳转，建议按实际使用时长配置提供方的令牌有效期。撤销不能清除浏览器已经显示的内容。
- 当前适配器信任单一签发方，直接把验证过的 `sub` 传给 API。旧适配器的主体值与新签发方的 `sub` 必须完全一致才能沿用已有收藏。更换签发方前核对身份映射并隔离不同信任域的数据。
- 改动客户端密钥后同步更新适配器密钥并重建容器。不要通过查询参数、浏览器存储或前端构建参数传递密钥。
