# 9. 让 Xray 和 nginx 共用 HTTPS 的 443 端口 {#_9-share-https-port-443-with-nginx}

这个方案让同时运行 Xray 和博客的 VPS 共用一个公网 TCP 监听端口。Xray 监听 `443`。普通浏览器和 Cloudflare 发起的 HTTPS 连接会交给 nginx，由它在 `127.0.0.1:8443` 提供网站内容。通过身份验证的 Xray 客户端使用同一个公网端口，并使用各自的客户端配置。

重启公网监听服务时，这台源站可能会短暂无法访问。如果它属于博客的 Cloudflare 源站组，先确认另一台源站健康，再将本机暂时移出流量分配。开始前，应已有可用的 HTTPS 网站和在 `4433` 上测试通过的 Xray 客户端配置。[第 4 章：HTTPS](./04_https.md) · [第 6 章：设置 Xray 客户端和服务端](./06_reality.md) · [第 15 章：Cloudflare 故障切换](./15_cloudflare_dns_renewal.md)

## 9.1 在回环地址上部署 nginx 监听 {#_9-1-stage-nginx-on-loopback}

保留 nginx 现有的公网监听，同时配置并测试回环地址上的监听。建立一个直连 SSH 会话，确保还能使用服务商控制台，并私下备份正在使用的 nginx 和 Xray 配置文件。先查看相关端口由哪些进程监听。

```bash
sudo ss -ltnp '( sport = :443 or sport = :4433 or sport = :8443 )'
```

沿用[第 2 章的端口筛选方式](./02_nginx.md#_2-5-common-problems-we-encountered-and-fix)。这里用 `or` 连接三个端口匹配条件，再用括号把它们组成一个筛选表达式。[Debian 的 ss 筛选说明](https://manpages.debian.org/bookworm/iproute2/ss.8.en.html)

在 `www.curvature.blog` 现有的 nginx HTTPS `server` 块中添加第二条监听指令，绑定到回环地址。Debian 12 的 nginx 1.22 启用 HTTP/2 时，写法如下。

```nginx
listen 127.0.0.1:8443 ssl http2;
```

保留原有的服务器名称、证书、网站根目录和路由设置。HTTP/2 指令的写法应与 nginx 版本匹配。检查并重新加载 nginx，然后在 VPS 上发起一次 HTTPS 请求。

```bash
sudo nginx -t && sudo systemctl reload nginx &&
  curl --noproxy '*' -fsS --connect-to www.curvature.blog:443:127.0.0.1:8443 \
    -o /dev/null -w 'HTTP %{http_code}\n' https://www.curvature.blog/
```

只有 [nginx 语法检查和重载](./04_https.md#_4-4-test-nginx-config-and-reload)都成功，才会执行 curl。保留[第 2 章的 HTTP 检查选项](./02_nginx.md#_2-4-verify-domain-works-common-pitfall)，再加上以下选项。

- `--connect-to HOST:PORT:NEW_HOST:NEW_PORT` 匹配 URL 中的主机和端口，再连接到指定的新主机和端口。这里实际连接 `127.0.0.1:8443`，请求的仍是 `www.curvature.blog`，并按该名称验证证书。
- 这里把[输出选项 `-o`](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)的目标设为 `/dev/null`，用来丢弃响应正文。`-w 'HTTP %{http_code}\n'` 在请求完成后输出 HTTP 状态码，并用 `\n` 换行。

预期看到 `HTTP 200`。检查首页和一个子页面，确认 nginx 提供的是 VitePress 网站。[nginx 的 HTTP/2 文档](https://nginx.org/en/docs/http/ngx_http_v2_module.html) · [curl 选项](https://curl.se/docs/manpage.html#--connect-to)

## 9.2 在 4433 端口通过 Xray 验证两项服务 {#_9-2-verify-both-services-through-xray-on-4433}

让 Xray 继续监听 `4433`，只更新现有 REALITY 入站的目标。在保留现有客户端凭据和服务器名称的前提下，将以下设置合并到 `streamSettings.realitySettings` 中。当前配置语法使用 `target`。如果已有旧版的 `dest` 字段，将它替换掉。`xver: 0` 让 Xray 直接连接 nginx，连接中没有 PROXY 协议报头。

```json
{
  "target": "127.0.0.1:8443",
  "xver": 0
}
```

明确使用本地地址。博客的公网域名可能解析到 Cloudflare，也可能指回本机的公网监听地址。客户端的 TLS 服务器名称仍使用 `www.curvature.blog`，并确认 nginx 证书对该名称有效。[Project X 的 REALITY 配置](https://xtls.github.io/en/config/transports/reality.html#realityobject)

[检查配置并重启 Xray](./05_xray.md#_5-3-validate-and-restart)，确认输出中有 `Configuration OK` 和 `active`。在自己的电脑上打开 Bash，使用源站可直连的 IPv4 地址，测试经 Xray 的 `4433` 端口能否正常访问 HTTPS。主机防火墙和服务商防火墙需要允许你的来源地址访问该端口。

```bash
read -r -p 'Origin IPv4 address: ' origin_ip
curl --noproxy '*' -fsS --connect-to "www.curvature.blog:443:${origin_ip}:4433" \
  -o /dev/null -w 'HTTP %{http_code}\n' https://www.curvature.blog/
```

用[第 3 章的 Bash 输入方式](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)将地址存入 `origin_ip`。这次 `--connect-to` 使用该地址和公网测试端口 `4433`。带引号的参数中，`${origin_ip}` 的花括号标明变量名在哪里结束。

在 Windows PowerShell 中，用以下命令做同样的测试。

```powershell
$OriginIp = Read-Host 'Origin IPv4 address'
curl.exe --noproxy '*' -fsS --connect-to "www.curvature.blog:443:${OriginIp}:4433" -o NUL -w 'HTTP %{http_code}\n' https://www.curvature.blog/
```

`Read-Host` 显示提示，并将输入的地址存入 `$OriginIp`。使用 Windows 的 `curl.exe` 时，`NUL` 和 Debian 的 `/dev/null` 一样，可以丢弃响应正文。[PowerShell 的 Read-Host 文档](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host)

预期证书验证成功并返回 `200`。同时用原有的 Xray 客户端配置重新连接 `4433`，并打开一个网页。两项检查都通过后再继续。[Xray 配置检查](https://xtls.github.io/en/document/command.html)

## 9.3 把公网监听端口交给 Xray {#_9-3-move-the-public-listener-to-xray}

1. 如果此源站由 Cloudflare 管理，先确认另一台源站健康，再将本机暂时移出流量分配。确认运行 Xray 的服务账号能绑定 `443`。标准安装程序提供的 systemd 服务配置会授予专用账号 `CAP_NET_BIND_SERVICE`。
2. 将 Xray 入站端口从 `4433` 改为 `443` 并检查新配置。目标仍指向 `127.0.0.1:8443`。等 nginx 释放公网端口后，再重启 Xray。
3. 从本机的 nginx 网站配置中删除公网 `443` 监听，保留回环监听。也检查其他已启用的 nginx `server` 块是否监听公网 `443`。按步骤[检查并重载 nginx](./04_https.md#_4-4-test-nginx-config-and-reload)。重启 Xray 前，用 `sudo ss -ltnp 'sport = :443'` 确认没有监听冲突。此筛选条件只检查 `443`。平滑重载时，nginx 工作进程可以处理完已有连接。如果重载失败，旧配置可能仍在运行。
4. 重启 Xray，并按[第 5 章](./05_xray.md#_5-3-validate-and-restart)检查服务状态。确认 Xray 监听公网 TCP `443`，nginx 仍监听 `127.0.0.1:8443`。如果服务启动失败，用 `sudo journalctl -u xray -b -n 40 --no-pager` 或 nginx 的日志查看最初的错误。新增的 `-b` 将范围限定为本次启动后的日志。妥善保管配置片段和日志中的标识信息。
5. 从自己的电脑再次直接测试 HTTPS，这次将 `www.curvature.blog:443` 映射到源站的 `443`。也检查一个子页面。复制原有的客户端配置，把连接端口改为 `443`，并验证通过身份验证后能正常浏览。该配置使用源站的直连地址或仅 DNS 的主机名。[第 12 章：节点配置](./12_scaling.md)
6. 直接测试通过后，在 Cloudflare 中重新启用源站。等监控显示**健康（Healthy）**后再测试故障切换。客户端配置迁移完成后，移除为测试临时放行的 `4433` 防火墙规则。

[nginx 重载行为](https://nginx.org/en/docs/control.html#reconfiguration) · [Xray 的 systemd 服务](https://github.com/XTLS/Xray-install/blob/main/install-release.sh) · [第 15 章：故障切换检查](./15_cloudflare_dns_renewal.md)

## 9.4 服务出现故障时回滚 {#_9-4-roll-back-if-a-service-fails}

恢复本机期间，确保另一台博客源站仍然可用。先停止 Xray，让 nginx 能重新绑定 `443`。恢复备份的 nginx 配置，检查后重载，再直连验证博客 HTTPS。恢复 Xray 在 `4433` 上的原有配置，检查并启动服务，再验证原来的客户端配置。博客检查通过后，将源站重新加入公网流量分配。
