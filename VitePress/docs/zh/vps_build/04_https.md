# 4. nginx 的现代 TLS 设置（TLS 1.3、HTTP/2 和 X25519） {#_4-nginx-modern-tls-settings-tls-1-3-http2-x25519}

使用[第 3 章](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew)安装的证书，为[第 2 章](./02_nginx.md)配置的 HTTP 网站启用 HTTPS。本例服务的域名是 `www.curvature.blog`。

## 4.1 确认证书和私钥路径 {#_4-1-prepare-cert-paths}

在 nginx 配置中，填入第 3 章安装的私钥和证书链的路径。重新加载前，检查证书的有效期和主机名，并确认私钥的权限模式为 `600`。[检查已安装的证书](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew) · [检查文件权限](./03_cert.md#_3-8-restrict-permissions-again-crucial-for-security)

## 4.2 完整的 HTTPS 服务配置 {#_4-2-the-complete-https-server-block}

将 `/etc/nginx/sites-available/primary-blog` 中只处理 HTTP 的 `server` 块替换为下面两个配置块。如果你的网站定义在其他文件中，请编辑对应文件。如果这台主机使用 [HTTP-01 续签](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step)，请保留 HTTP 验证对应的路径规则。将重定向放在 `location /` 内，让 nginx 仍能通过 80 端口直接提供 HTTP-01 验证文件。使用 DNS-01 的网站只需要重定向规则，可以省略验证路径。

```nginx
server {
    listen 80;
    server_name www.curvature.blog;

    location ^~ /.well-known/acme-challenge/ {
        root /var/lib/acme-http;
        try_files $uri =404;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name www.curvature.blog;
    root /var/www/html;
    index index.html;

    ssl_certificate /etc/nginx/cert/www.curvature.blog.fullchain.cer;
    ssl_certificate_key /etc/nginx/cert/www.curvature.blog.key;
    ssl_protocols TLSv1.3;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

`return 301` 返回永久重定向。`$host` 提供主机名，`$request_uri` 保留原始路径和查询字符串。HTTPS 监听器中的 `ssl` 启用 TLS。`ssl_certificate` 和 `ssl_certificate_key` 分别指向证书链和私钥，`ssl_protocols TLSv1.3` 指定 TLS 版本。[nginx 重定向指令](https://nginx.org/en/docs/http/ngx_http_rewrite_module.html#return)

- 运行 `sudo nginx -v` 查看版本。nginx 1.25.1 及更新版本使用 `listen 443 ssl;`，并单独添加 `http2 on;`。示例中的旧监听语法适用于 Debian 提供的 nginx 1.22 系列。[nginx HTTP/2 参考](https://nginx.org/en/docs/http/ngx_http_v2_module.html)
- 如果 DNS 发布了 IPv6 地址，请添加对应的 `listen [::]:80;` 和 `listen [::]:443 ssl http2;`。较新的 nginx 使用 `listen [::]:443 ssl;` 配合 `http2 on;`。确认服务商防火墙和 Debian 防火墙都允许预期的公网流量。[防火墙检查清单](./index.md#_0-5-firewall-provider-rule-check)
- 如果多个 TLS 网站共用同一监听器，请检查默认服务器的 `ssl_protocols`，因为握手时使用的是它的协议设置。OpenSSL 可以使用默认设置协商 X25519 等受支持的密钥交换组。[nginx TLS 指令](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)

如果网站正在使用的 HTTP-01 配置采用了不同的验证根目录，请在 HTTP 块中保留该路径。如果站点使用 [VitePress 无扩展名 URL](./11_vitepress_deploy.md#_11-7-fix-nginx-404-errors-for-clean-urls)，请在 `location /` 中添加相应的回退规则。

## 4.3 遇到的常见问题：`no cipher match` {#_4-3-common-problem-we-encountered-no-cipher-match}

如果将 `TLS_AES_256_GCM_SHA384` 之类的 TLS 1.3 密码套件填入 `ssl_ciphers`，就可能遇到这个错误，因为该指令用于选择旧版 TLS 协议的密码套件。本例使用 nginx 和 OpenSSL 内置的 TLS 1.3 设置。如果旧配置加入了不兼容的 `ssl_ciphers` 指令，请从对应的配置块中删除该行，再次检查配置语法。[nginx OpenSSL 配置指令](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_ciphers)

## 4.4 检查 nginx 配置并重新加载 {#_4-4-test-nginx-config-and-reload}

在 VPS 上按[检查并重新加载 nginx 的方法](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)运行：

```bash
sudo nginx -t && sudo systemctl reload nginx
```

如果 HTTPS 源站对公网开放，请在服务商防火墙和 Debian 防火墙中放行 TCP 443。若使用 HTTP 重定向或 HTTP-01，请保留 TCP 80。在关闭当前终端前，先从你的电脑验证。[主机防火墙设置](./16_audit_and_harden.md#_16-3-add-a-host-firewall-with-timed-rollback)

## 4.5 验证 TLS 1.3 和 HTTP/2 {#_4-5-verify-tls-1-3-http-2-in-practice}

从你的电脑检查重定向、证书以及协商出的协议。在 Windows PowerShell 中，使用 `curl.exe` 代替 `curl`，明确调用 curl 可执行文件。

```bash
curl -I http://www.curvature.blog/
curl --tlsv1.3 --tls-max 1.3 -vI https://www.curvature.blog/
```

`-I` 发送 HEAD 请求并显示响应头。`-v` 还会显示连接细节，包括 TLS 信息。`--tlsv1.3` 要求至少使用 TLS 1.3，`--tls-max 1.3` 将最高版本限制为 TLS 1.3。

预期第一个 HTTP 请求返回 `301` 并跳转到 HTTPS URL。第二个请求应通过证书验证、协商 TLS 1.3，并返回 `200`。如果 curl 的功能列表中有 `HTTP2`，输出应显示 `HTTP/2` 和 ALPN `h2`。如果站点由 Cloudflare 代理，公开访问时测试到的是 Cloudflare 边缘节点。要直接检查源站，请参阅[第 14 章的 HTTPS 直连测试](./14_second_vitepress_origin.md#_14-4-enable-https-and-verify-it-directly)。[curl 参考](https://curl.se/docs/manpage.html)

如果要明确检查 X25519，请从能够访问源站的机器上使用 OpenSSL 3。使用[与第 3 章相同的 Bash 提示方式](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)，输入源站的 IPv4 地址或可直连的 DNS 主机名。`-servername` 提供 TLS 服务器名称，`-verify_hostname` 检查证书是否匹配该名称，`-verify_return_error` 会在验证出错时终止握手。

```bash
read -r -p 'Origin IPv4 address or direct hostname: ' origin
openssl s_client -brief -tls1_3 -groups X25519 -connect "$origin:443" \
  -servername www.curvature.blog -verify_hostname www.curvature.blog \
  -verify_return_error </dev/null
```

`openssl s_client` 对 `-connect` 指定的地址和端口发起诊断用的 TLS 连接。`-brief` 输出简要结果。`-tls1_3` 将协议限制为 TLS 1.3，`-groups X25519` 提供 X25519 密钥交换组。`</dev/null` 为命令提供空输入，使其在诊断连接结束后退出。

确认输出包含 `Protocol version: TLSv1.3`、`Verification: OK` 和 X25519 临时密钥。[OpenSSL s_client 参考](https://docs.openssl.org/3.0/man1/openssl-s_client/)

## 4.6 本阶段检查清单 {#_4-6-quick-checklist-for-this-stage}

确认 HTTPS 使用受信任的证书正常加载，普通 HTTP 请求会跳转到 HTTPS。如果通过 HTTP 验证续签，还要确认相应的验证 URL 仍可访问。
