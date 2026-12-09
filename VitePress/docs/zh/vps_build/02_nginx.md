# 2. nginx 入门：先搭建 HTTP 网站，再启用 HTTPS {#_2-nginx-http-site-first-then-https}

先在主 Debian VPS 上搭建一个简单的网站。本章以 `www.curvature.blog` 和 `/var/www/html` 为例。如果使用其他域名，请改成自己的主机名，并让它解析到 VPS。[nginx 入门指南](https://nginx.org/en/docs/beginners_guide.html)

## 2.1 安装 nginx 并验证默认页面 {#_2-1-install-nginx-and-verify-default-page}

使用[第 1 章](./01_users.md#_1-1-create-a-non-root-user)创建的管理员账户登录 VPS。安装 nginx，然后直接在 VPS 上检查。

```bash
sudo apt update
sudo apt install nginx curl
systemctl is-active nginx
curl -fsS http://127.0.0.1/
```

安装命令会添加 nginx 和 HTTP 客户端 `curl`。`systemctl is-active nginx` 检查服务是否在运行。`curl -fsS` 中，`-f` 将 `404` 等 HTTP 错误视为失败，`-s` 隐藏进度条，`-S` 让静默模式仍显示错误。回环地址 `127.0.0.1` 会把请求发到 VPS 自身。[curl 命令行手册](https://curl.se/docs/manpage.html)

全新安装后，预期看到 `active`，以及含有 `Welcome to nginx!` 的页面。如果启用了服务商防火墙或 Debian 主机防火墙，请在相应防火墙中允许入站 TCP 80。再从自己的电脑访问 VPS 的公网地址，确认也能打开欢迎页面。[防火墙检查清单](./index.md#_0-5-firewall-provider-rule-check)

## 2.2 网站的基本目录结构 {#_2-2-basic-website-file-layout}

在 nginx 中，`root` 指定网站文件所在的目录。`index` 指定请求 `/` 等目录时返回的文件。Debian 软件包会在 `/var/www/html` 创建名为 `index.nginx-debian.html` 的欢迎页面。把本站首页放在 `index.html` 中。

在全新的 VPS 上，运行下面的命令创建测试页面。

```bash
printf '%s\n' '<!doctype html><title>Origin test</title><h1>Primary origin ready</h1>' \
  | sudo tee /var/www/html/index.html >/dev/null
```

`printf '%s\n'` 输出 HTML 文本并换行。`tee` 读取管道传来的内容，通过 `sudo` 将它写入指定文件。`>/dev/null` 丢弃 `tee` 同时写往终端的副本。[Debian tee 手册](https://manpages.debian.org/bookworm/coreutils/tee.1.en.html)

如果该文件已经用于提供你的网站，请保留它，并用现有内容完成下方的检查。[Debian nginx 软件包安装脚本](https://browse.dgit.debian.org/nginx.git/tree/debian/nginx-common.postinst)

## 2.3 为域名添加 server 块 {#_2-3-add-a-server-block-for-your-domain}

运行 `sudo nano /etc/nginx/sites-available/primary-blog`。`nano` 会在终端编辑器中打开指定文件。按 **Ctrl+O**、**Enter** 保存，再按 **Ctrl+X** 退出。在 Debian 上，nginx 会把 `sites-enabled` 中的配置文件载入现有的 `http` 块。直接把下面的 `server` 块写入站点文件。[Debian nano 手册](https://manpages.debian.org/bookworm/nano/nano.1.en.html)

```nginx
server {
    listen 80;
    server_name www.curvature.blog;
    root /var/www/html;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

`listen 80` 开启 HTTP 监听，`server_name` 让指定主机名的请求使用这个站点。在 `location /` 中，`try_files` 到 `root` 目录下查找匹配的文件（`$uri`）或目录（`$uri/`）。两项都未找到时返回 `=404` 指定的状态。[nginx 核心指令参考](https://nginx.org/en/docs/http/ngx_http_core_module.html)

启用站点，再检查并重新加载配置。在全新 VPS 上，如果软件包已启用默认欢迎站点，下面的条件语句会移除它的符号链接。

```bash
sudo ln -s /etc/nginx/sites-available/primary-blog /etc/nginx/sites-enabled/primary-blog
if [ -L /etc/nginx/sites-enabled/default ]; then
  sudo unlink /etc/nginx/sites-enabled/default
fi
sudo nginx -t && sudo systemctl reload nginx
```

`ln -s` 在启用目录下创建指向站点文件的符号链接。shell 的 `[ -L … ]` 检查默认条目是否为符号链接，确认后由 `unlink` 移除该链接。`nginx -t` 验证配置，并检查能否打开配置引用的文件。检查通过后，按照[与 SSH 相同的重新加载方式](./01_users.md#_1-2-switch-ssh-login-port)让 nginx 应用新配置。[nginx 命令行选项](https://nginx.org/en/docs/switches.html)

如果站点已经定义在 `/etc/nginx/nginx.conf` 或其他正在使用的文件中，请编辑原有的 `server` 块。用 `sudo nginx -T` 查看它的位置。大写的 `-T` 还会打印 nginx 已加载的配置文件内容。[nginx 配置结构](https://nginx.org/en/docs/beginners_guide.html#conf_structure)

## 2.4 验证域名是否指向正确的网站 {#_2-4-verify-domain-works-common-pitfall}

在 VPS 上发出带有主机名的请求，确认返回的是正确的网站。

```bash
curl --noproxy '*' -fsS -H 'Host: www.curvature.blog' http://127.0.0.1/
```

`--noproxy '*'` 让 curl 直接连接，即使 shell 配置了代理。`-H` 添加 HTTP 的 `Host` 请求头，让 nginx 在本地监听端口上选中指定站点。[curl 命令行手册](https://curl.se/docs/manpage.html)

预期看到测试页面或网站原有的内容。在权威 DNS 中，将 `www` 的 A 记录设为主 VPS 的公网 IPv4 地址。如果还发布了 AAAA 记录，请在 server 块中添加 `listen [::]:80;`，在两层防火墙中放行 IPv6 的 HTTP 流量，重新加载后再测试。DNS 变更后，从自己的电脑打开 `http://www.curvature.blog/`。

## 2.5 常见问题及处理方法 {#_2-5-common-problems-we-encountered-and-fix}

- **主机名打开了错误的页面。** 检查 `server_name`，用 `sudo nginx -T` 查看当前配置，并核对对应块中的 `root` 和 `index`。
- **VPS 本地访问正常，但电脑访问超时。** 检查 DNS 地址，并确认两层防火墙都允许访问公网 HTTP 监听端口。在 Debian 上运行 `sudo ss -lntp 'sport = :80'`。`sport = :PORT` 筛选本地端口等于 `PORT` 的套接字，这里是 `80`。引号把整个筛选条件作为一个参数传给 `ss`。[套接字检查选项](./01_users.md#_1-2-switch-ssh-login-port)
- **页面返回 `403`。** 检查文件的读取权限，以及每一级父目录的进入权限。Debian 上的 nginx 工作进程通常以 `www-data` 身份运行。

## 2.6 启用 HTTPS 的步骤概览 {#_2-6-upgrade-to-https-high-level-plan}

确认主机名能访问正确的网站后，按照[第 3 章申请证书](./03_cert.md#_3-4-issue-certificate-using-webroot-mode)。如果使用 HTTP-01 续期，请在 80 端口的 server 块中保留该章的 HTTP 验证路径。

## 2.7 HTTPS server 块示例 {#_2-7-https-server-block-skeleton-for-later}

安装证书后，使用[第 4 章的 HTTPS server 块](./04_https.md#_4-2-the-complete-https-server-block)。该章涵盖 HTTP 重定向以及 TLS 和 HTTP/2 的监听配置。

## 2.8 本阶段检查清单 {#_2-8-quick-checklist-for-this-stage}

应当能在 VPS 本地和自己的电脑上通过主机名请求页面。进入 HTTPS 步骤之前，确认 `nginx -t` 成功，并弄清当前使用的站点配置文件和站点根目录。
