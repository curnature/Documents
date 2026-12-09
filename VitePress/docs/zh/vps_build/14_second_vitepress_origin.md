# 14. 新增一台服务器作为 VitePress 的第二个源站 {#_14-add-a-new-server-as-a-second-vitepress-origin}

源站是存放并提供网站文件的服务器。搭建备用站期间，让主 VPS 继续为 `www.curvature.blog` 提供服务。备用站使用自己的 HTTPS 证书，提供同一份 VitePress 构建产物。直接测试两个源站后，再按[第 15 章](./15_cloudflare_dns_renewal.md)把公网流量交由 Cloudflare 路由。

示例使用 `curvature.blog` 和 `www.curvature.blog`。如果你为其他站点操作，请使用自己的域名、VPS 地址和 SSH 端口。`blogdeploy` 是专门用于部署的本地账户。

## 14.1 准备备用 VPS {#_14-1-prepare-the-standby-vps}

打开新 Debian VPS 的浏览器控制台，并保持可用。按[首次登录步骤](./index.md#_0-2-first-login-and-system-update)操作，然后用加入 `sudo` 组的方式[创建非 root 管理员](./01_users.md#_1-1-create-a-non-root-user)。按[第 13 章](./13_ssh_key_login.md)安装并测试管理员的 SSH 密钥，再关闭密码登录。

按照[防火墙检查清单](./index.md#_0-5-firewall-provider-rule-check)，保留备用站当前开放的 SSH 端口。此阶段，站点的公网 DNS 继续指向主站。

## 14.2 配置备用站的 nginx 站点 {#_14-2-configure-the-standby-nginx-site}

先[安装 nginx](./02_nginx.md#_2-1-install-nginx-and-verify-default-page)，然后按[添加服务器块的步骤](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)在**备用 Debian VPS** 上配置，具体有以下调整。

- 用 `sudo install -d -m 755 /var/www/standby-blog` 创建 `/var/www/standby-blog`，在该目录的 `index.html` 中放一个简短的测试页。把 `root` 指令设为此目录。
- 把 `server { … }` 块放到 `/etc/nginx/sites-available/standby-blog`。Debian 软件包会把已启用的站点包含在现有的 `http` 块内，因此该独立文件直接从 `server` 开始。使用 `server_name curvature.blog www.curvature.blog;` 和 `index index.html;`。
- 按[无扩展名 URL 配置](./11_vitepress_deploy.md#_11-7-fix-nginx-404-errors-for-clean-urls)设置 `location /`。nginx 的查找规则需要包含 `$uri.html`，这样访问无扩展名的路径时就能返回生成的 `.html` 页面。保留 VitePress 的[根路径设置](./11_vitepress_deploy.md#_11-1-update-vitepress-config-for-root-hosting)。

创建目录时使用与 ACME Web 根目录相同的权限模式。[第 3 章的目录与文件权限](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step) · [nginx 核心指令](https://nginx.org/en/docs/http/ngx_http_core_module.html) · [nginx index 指令](https://nginx.org/en/docs/http/ngx_http_index_module.html#index)

启用站点并检查测试页。在新 VPS 上，第一段命令会在 Debian 默认欢迎站点的符号链接存在时将其停用。

```bash
if [ -L /etc/nginx/sites-enabled/default ]; then
  sudo unlink /etc/nginx/sites-enabled/default
fi
sudo ln -s /etc/nginx/sites-available/standby-blog /etc/nginx/sites-enabled/standby-blog
sudo nginx -t && sudo systemctl reload nginx
curl --noproxy '*' --fail --show-error -H 'Host: www.curvature.blog' http://127.0.0.1/
```

这些命令启用备用站的站点文件，并按第 2 章的方法重载 nginx。本机请求会命中备用站的服务器块，应返回你的测试页。`--fail` 和 `--show-error` 分别是前文 `-f` 和 `-S` 的长选项写法。[第 2 章的启用与重载步骤](./02_nginx.md#_2-3-add-a-server-block-for-your-domain) · [第 2 章在本机测试 Host 请求头的方法](./02_nginx.md#_2-4-verify-domain-works-common-pitfall) · [curl 选项](https://curl.se/docs/manpage.html)

## 14.3 通过 Porkbun DNS 签发初始证书 {#_14-3-issue-the-initial-certificate-through-porkbun-dns}

[第 3 章](./03_cert.md#_3-4-issue-certificate-using-webroot-mode)用 HTTP 验证为主站取得首张证书。备用站使用 Let's Encrypt 的 **DNS-01** 验证，通过临时 DNS TXT 记录证明对域名的控制权，此时访客仍访问主站。我们在这一阶段使用 Porkbun，因为当时权威 DNS 由它托管。可用 Debian 的 `dnsutils` 软件包提供的 `dig +short NS curvature.blog` 检查托管情况。如果 DNS 已托管在 Cloudflare，请按[第 15 章](./15_cloudflare_dns_renewal.md#create-one-cloudflare-dns-token-per-origin)创建 Cloudflare 令牌并获取 Zone ID。[Let's Encrypt DNS 验证](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge)

在 `dig` 命令中，`NS` 查询域名的名称服务器记录。`+short` 输出精简结果，便于根据返回的服务器名称判断 DNS 服务商。[BIND dig 参考](https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility)

在**浏览器中的 Porkbun 控制台**中操作。

1. 打开 **Account（账户）→ API Access（API 访问）**。创建一个名称清晰的 API 密钥，将适用范围限制在自己的域名，并允许管理 DNS 记录。如果没有仅限 DNS 的选项，请选择允许管理、但禁止购买的权限配置。
2. 保存 **API Key（API 密钥）**和 **Secret Key（秘密密钥）**之前，请保持确认页面开启。Porkbun 只显示一次秘密密钥。
3. 打开 **Account（账户）→ Domain Management（域名管理）**，展开该域名的 **Details（详情）**，为该域名启用 **API Access（API 访问）**。[Porkbun API 设置](https://kb.porkbun.com/article/190-getting-started-with-the-porkbun-api)

在**自己电脑上的 Bitwarden 桌面应用或网页密码库**中，创建一条名称清晰的 **Secure Note（安全笔记）**。在 **Custom fields（自定义字段）**中选择 **Hidden（隐藏）**，添加名为 `PORKBUN_API_KEY` 的字段，并将 API Key 填为其值。再添加一个名为 `PORKBUN_SECRET_API_KEY` 的 **Hidden（隐藏）**字段，将 Secret Key 填为其值，然后保存。需要时，可以在已保存条目的字段操作区复制任一值。可在备注区记下域名和密钥用途。[Bitwarden 自定义字段](https://bitwarden.com/help/custom-fields/)

在**备用 Debian VPS** 上，用 `sudo apt install ca-certificates curl cron dnsutils openssl` 安装依赖，并用 `sudo systemctl enable --now cron` 启动 cron。输入 `sudo -i`，等到出现 root 提示符。之后在这个 root Shell 中按[安装 acme.sh 的步骤](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)操作。备用站直接使用 `/root/.acme.sh/acme.sh`。root 身份运行的续期任务可以写入 nginx 证书并重载服务，因此这里无需更改 sudoers。

软件包和 cron 命令与主站相同，另外装了 `dnsutils`，以便用 `dig` 检查。`sudo -i` 打开 root 登录 Shell，并把 `$HOME` 设为 `/root`，让 acme.sh 使用预期的安装目录。[第 3 章的软件包和 cron](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) · [sudo 手册](https://manpages.debian.org/bookworm/sudo/sudo.8.en.html)

仍在 **root 提示符**下，运行以下命令。每次出现提示时，复制并粘贴对应凭据，再按 Enter。输入的内容不会显示。

```bash
umask 077
set +x
DOMAIN=curvature.blog
read -r -s -p 'Porkbun API key: ' PORKBUN_API_KEY
printf '\n'
read -r -s -p 'Porkbun secret API key: ' PORKBUN_SECRET_API_KEY
printf '\n'
export PORKBUN_API_KEY PORKBUN_SECRET_API_KEY
/root/.acme.sh/acme.sh --issue --server letsencrypt --dns dns_porkbun \
  --keylength ec-384 -d "$DOMAIN" -d "www.$DOMAIN"
unset PORKBUN_API_KEY PORKBUN_SECRET_API_KEY
```

1. 这段命令使用第 10 章介绍的私有文件权限。`set +x` 在处理凭据之前关闭 Bash 的命令跟踪。`DOMAIN` 为签发和安装命令提供同一个基础域名。[第 10 章的私有文件创建方法](./10_snapshot.md#_10-2-create-a-private-configuration-archive)
2. 在前文的 `read` 命令上加了 `-s`，这样输入值就不会显示。`printf '\n'` 让每次输入结束后换行。`export` 将两个变量传给 acme.sh，acme.sh 退出后，`unset` 再从当前 Shell 中清除它们。[第 3 章的输入提示选项](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) · [Bash 手册](https://manpages.debian.org/bookworm/bash/bash.1.en.html)
3. root 账户的 acme.sh 使用 `--dns dns_porkbun`，通过 Porkbun 创建和删除 TXT 验证记录。第二个 `-d` 将 `www` 主机名也加入证书。其余签发选项与主站相同。[第 3 章的证书签发选项](./03_cert.md#_3-4-issue-certificate-using-webroot-mode) · [acme.sh 选项](https://github.com/acmesh-official/acme.sh/wiki/Options-and-Params)

如果首次签发时已使用 Cloudflare DNS，按相同的 `read` 和 `export` 写法设置 `CF_Token` 和 `CF_Zone_ID`。将签发命令中的 DNS 插件改为 `--dns dns_cf`，保留 `--server letsencrypt`。签发完成后，清除这些变量。如果已经有正式证书，请按第 15 章的迁移步骤处理。[acme.sh 的 Cloudflare DNS 插件](https://github.com/acmesh-official/acme.sh/blob/master/dnsapi/dns_cf.sh)

两个域名都应通过验证。如果验证失败，请检查权威名称服务器和密钥的 DNS 权限。使用 Porkbun 时，还要确认该域名自己的 API 开关已启用。插件会把凭据保存在 acme.sh 的私有配置目录下，供 cron 日后续期使用。[acme.sh 的 Porkbun DNS 插件](https://github.com/acmesh-official/acme.sh/blob/master/dnsapi/dns_porkbun.sh)

按[证书安装与续期步骤](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew)操作，改用下面的路径和归 root 所有的文件。确认签发成功后，仍在同一个 root Shell 中运行。acme.sh 会保留已有目标文件的所有权和权限模式。

```bash
cert_dir=/etc/nginx/cert
install -d -o root -g root -m 755 "$cert_dir"
test -e "$cert_dir/standby-blog.key" \
  || install -o root -g root -m 600 /dev/null "$cert_dir/standby-blog.key"
test -e "$cert_dir/standby-blog.fullchain.pem" \
  || install -o root -g root -m 644 /dev/null "$cert_dir/standby-blog.fullchain.pem"
/root/.acme.sh/acme.sh --install-cert -d "$DOMAIN" --ecc \
  --key-file "$cert_dir/standby-blog.key" \
  --fullchain-file "$cert_dir/standby-blog.fullchain.pem" \
  --reloadcmd '/usr/sbin/nginx -t && /usr/bin/systemctl reload nginx'
openssl x509 -in "$cert_dir/standby-blog.fullchain.pem" \
  -noout -issuer -dates -ext subjectAltName
crontab -l
exit
```

文件准备和安装选项沿用第 3 章。这里的备用站文件归 root 所有，由于 cron 任务也以 root 身份运行，保存的 nginx 重载命令可以直接执行。[第 3 章的证书文件准备](./03_cert.md#_3-5-prepare-cert-directory) · [第 3 章的安装与续期](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew)

`-issuer` 让 OpenSSL 同时显示签发 CA。确认两个域名都在证书上，并检查有效期。确认 root 的定时任务列表中有 `acme.sh --cron` 后，用 `exit` 返回普通 SSH Shell。[OpenSSL x509 选项](https://docs.openssl.org/3.0/man1/openssl-x509/) · [第 3 章的 cron 检查](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)

## 14.4 启用 HTTPS 并直接验证 {#_14-4-enable-https-and-verify-it-directly}

在备用站的 `/etc/nginx/sites-available/standby-blog` 文件中，采用[HTTP 重定向和 HTTPS 虚拟主机的结构](./04_https.md#_4-2-the-complete-https-server-block)。保留 HTTP 重定向所用的 80 端口和 `return 301 https://$host$request_uri;`。在 HTTPS 块中采用下表的设置，并保留第 14.2 节的无扩展名 URL `location` 配置。

| 设置 | 备用站的值 |
| --- | --- |
| 两个块中的 `server_name` | `curvature.blog www.curvature.blog` |
| `root` 和 `index` | `/var/www/standby-blog` 和 `index.html` |
| `ssl_certificate` | `/etc/nginx/cert/standby-blog.fullchain.pem` |
| `ssl_certificate_key` | `/etc/nginx/cert/standby-blog.key` |
| `ssl_protocols` | `TLSv1.3` |
| HTTPS 监听和 HTTP/2 | Debian 12 随附的 nginx 1.22 系列使用 `listen 443 ssl http2;`。nginx 1.25.1 或更高版本则分两行写 `listen 443 ssl;` 和 `http2 on;`。 |

[nginx 重定向指令](https://nginx.org/en/docs/http/ngx_http_rewrite_module.html#return) · [nginx TLS 指令](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)

需要确认适用的 HTTP/2 写法时，运行 `sudo nginx -v` 查看已安装的版本。然后按第 14.2 节的方法检查并重载 nginx。如果启用了服务商和 Debian 防火墙，也要放行入站 HTTPS 流量。[nginx HTTP/2 参考](https://nginx.org/en/docs/http/ngx_http_v2_module.html)

在 **Windows PowerShell** 中运行下面的命令，完成 [TLS 检查](./04_https.md#_4-5-verify-tls-1-3-http-2-in-practice)。`--resolve` 为本次请求指定 IP，同时保留 HTTP 和 TLS 使用的主机名。公网 DNS 无需改动。

```powershell
$StandbyIp = Read-Host 'Standby origin IPv4 address'
foreach ($SiteName in @('curvature.blog', 'www.curvature.blog')) {
    curl.exe --noproxy '*' --fail --silent --show-error --head --tlsv1.3 --tls-max 1.3 `
        --resolve "${SiteName}:443:$StandbyIp" "https://$SiteName/"
}
```

PowerShell 的交互提示将源站地址存入 `$StandbyIp`。`@(...)` 创建一个数组，`foreach` 对其中的两个域名各执行一次请求。[第 9 章的 PowerShell 输入与 curl.exe](./09_fallbacks.md#_9-2-verify-both-services-through-xray-on-4433) · [阅读多行命令](./index.md#how-to-read-the-commands)

新增的 `--resolve` 选项将当前主机名和端口 `443` 绑定到本次请求使用的 `$StandbyIp`。仍由 URL 中的主机名决定要使用的 TLS 证书和 nginx 服务器块。`--silent` 和 `--head` 分别是 `-s` 和 `-I` 的长选项写法。[第 2 章的 curl 输出选项](./02_nginx.md#_2-1-install-nginx-and-verify-default-page) · [第 14.2 节的直接请求](#_14-2-configure-the-standby-nginx-site) · [第 4 章的 HEAD 与 TLS 选项](./04_https.md#_4-5-verify-tls-1-3-http-2-in-practice)

保持证书校验开启，两个域名都应返回 `200`。用 `curl.exe -V` 查看 curl 版本和支持的功能。如果功能列表里没有 `HTTP2`，请改用支持它的客户端，并用 `--http2` 请求协商 HTTP/2。出现超时，可能缺少防火墙放行规则，或者服务没有监听。遇到证书名称错误时，检查主机名、证书的 SAN 列表，以及 nginx 配置中的证书路径。[PowerShell foreach](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_foreach) · [curl 命令行选项](https://curl.se/docs/manpage.html)

## 14.5 限制部署账户并固定主机密钥 {#_14-5-restrict-the-deployment-account-and-pin-the-host-key}

每个源站均使用专用的 `blogdeploy` 账户，以及各自独立的 GitHub Actions Ed25519 密钥。在全新的备用站上运行以下命令。

```bash
sudo apt install rsync
command -v rrsync
sudo adduser --disabled-password --gecos '' --shell /bin/dash blogdeploy
sudo install -d -o blogdeploy -g blogdeploy -m 700 /home/blogdeploy/.ssh
sudo touch /home/blogdeploy/.ssh/authorized_keys
sudo chown blogdeploy:blogdeploy /home/blogdeploy/.ssh/authorized_keys \
  /var/www/standby-blog /var/www/standby-blog/index.html
sudo chmod 600 /home/blogdeploy/.ssh/authorized_keys
```

1. `rsync` 软件包提供文件传输程序和它的 `rrsync` 封装脚本。按[第 13 章的命令查找方法](./13_ssh_key_login.md#linux-terminal)获得路径，并在 `authorized_keys` 中使用它。
2. `adduser` 创建 `blogdeploy` 账户。`--disabled-password` 跳过登录密码设置。`--gecos ''` 将账户注释留空并跳过信息提示。`--shell /bin/dash` 指定用 Dash 执行强制传输命令。[Debian adduser 选项](https://manpages.debian.org/bookworm/adduser/adduser.8.en.html)
3. 将[第 3 章的目录所有权选项](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step)和[第 13 章的密钥文件权限](./13_ssh_key_login.md#install-the-public-key-on-the-vps)应用到 `blogdeploy`。这里还用 `chown` 将备用站的 Web 根目录及测试页交给该账户，使其可以上传。

在自己的电脑上按[第 13 章的密钥生成步骤](./13_ssh_key_login.md)操作，为每个源站的部署密钥选用不同的文件名，并加上易于识别的注释，例如 `standby-deploy`。生成自动化密钥时，两次口令提示都直接按 Enter，以便 GitHub Actions 无人值守时也能加载此密钥。

按[第 13 章的文件权限说明](./13_ssh_key_login.md#install-the-public-key-on-the-vps)，将公钥装到部署账户的 `authorized_keys`。在目标服务器上运行 `sudo nano /home/blogdeploy/.ssh/authorized_keys` 打开该文件，增加一行，写入如下强制命令。使用前面查到的 `rrsync` 路径，并把示例中的 `ssh-ed25519 …` 部分替换为完整的公钥行。

```text
restrict,command="/usr/bin/rrsync -wo -munge -no-del /var/www/standby-blog" ssh-ed25519 REPLACE_WITH_PUBLIC_KEY standby-deploy
```

在这条密钥配置中，`restrict` 禁用终端分配和转发，`command="…"` 在使用此密钥时执行指定的封装脚本。`-wo` 允许上传到最后一个参数指定的目录下。`-munge` 使传入的符号链接无法像普通链接那样使用，`-no-del` 禁用 rsync 的删除及移除源文件选项。`ssh-ed25519` 是公钥行的开头，`standby-deploy` 是注释。用 Dash 可以避免执行强制命令前加载 Bash 启动文件。主站要使用自己的密钥和部署目录。如果用此密钥发起普通 SSH 登录时，`rrsync` 提示需要传输命令，说明限制已生效。[Debian SSH 公钥配置](https://manpages.debian.org/bookworm/openssh-server/authorized_keys.5.en.html) · [rrsync 手册](https://manpages.debian.org/bookworm/rsync/rrsync.1.en.html)

在每台 VPS 的**可信服务商控制台或已验证的管理员 SSH 会话**中，运行 `sudo awk '{print $1, $2}' /etc/ssh/ssh_host_ed25519_key.pub`。`awk` 按空白字符拆分主机公钥行，输出前两个字段，即密钥类型和 Base64 值。保存这两个字段，供该源站的 GitHub 主机密钥 Secret 使用。主机密钥让运行器确认 VPS 的身份，自动化部署密钥让 VPS 确认运行器的身份。[第 13 章的 SSH 主机密钥](./13_ssh_key_login.md)

## 14.6 将同一次构建发布到两个源站 {#_14-6-publish-the-same-build-to-both-origins}

打开仓库根目录下的 `.github/workflows/deploy.yml`。构建任务在 `VitePress/` 中运行 `npm ci` 和 `npm run docs:build`，然后将 `VitePress/docs/.vitepress/dist/` 上传为 `vitepress-site`。主站和备用站的部署任务分别下载同一份构建产物。如果要改造原来的单源站配置，请修改现有工作流，让每次推送只触发一次构建。[第 11 章的构建命令](./11_vitepress_deploy.md#_11-5-the-github-actions-workflow) · [GitHub Actions 工作流构建产物](https://docs.github.com/en/actions/tutorials/store-and-share-data)

### 配置并测试源站部署任务 {#configure-and-test-the-origin-jobs}

按[第 11 章的 GitHub Secret 设置步骤](./11_vitepress_deploy.md#_11-4-configure-github-secrets-securely)操作，使用各源站任务引用的准确 `secrets.…` 名称。每项任务使用四个输入。

| 输入 | 值 |
| --- | --- |
| VPS 主机 | 能直接连接这台服务器的公网 IP 或 SSH 主机名 |
| SSH 端口 | 该服务器配置的端口 |
| 部署密钥 | 该服务器 `blogdeploy` 账户的完整私钥，包含 OpenSSH 起止标记和换行 |
| 主机密钥 | 从可信会话复制的主机公钥的两个字段 |

如果主站的地址和端口 Secret 仍然指向同一台服务器，就继续使用它们。每个源站分别使用自己的部署密钥和固定的主机密钥。运行器本地 SSH 配置中的 `User blogdeploy` 指定受限账户。`BatchMode yes` 禁用交互式提示，`StrictHostKeyChecking yes` 要求主机密钥与任务预先写入 `known_hosts` 的对应别名条目一致。工作流随后用以下命令上传。[OpenSSH 客户端配置](https://man.openbsd.org/ssh_config)

```bash
rsync -rtz --delay-updates --itemize-changes \
  -e "ssh -F '$RUNNER_TEMP/origin-ssh.conf'" "$SITE_PATH/" origin:./
```

`-rtz` 组合了三个选项。`-r` 复制子目录，`-t` 保留修改时间，`-z` 压缩传输数据。`--delay-updates` 将更新文件留到传输的最后阶段再就位。`--itemize-changes` 在任务日志中逐项列出改动。

`-e` 指定 rsync 使用的 SSH 命令。SSH 的 `-F` 指向运行器临时目录 `$RUNNER_TEMP` 下的配置文件。`"$SITE_PATH/"` 末尾的斜杠表示发送构建产物目录中的内容。`origin:./` 通过 SSH 别名连接，将文件写入服务端 `rrsync` 命令指定的目录。[rsync 传输选项](https://download.samba.org/pub/rsync/rsync.1) · [OpenSSH 命令选项](https://man.openbsd.org/ssh)

在 GitHub 中打开 **Actions → Deploy VitePress to VPS（部署 VitePress 到 VPS）→ Run workflow（运行工作流）**。使用默认分支，选择对应**备用站**的部署目标。确认构建和所选部署任务均成功，再选 **both（两者）** 同时测试两个任务。推送到 `main` 时，也会部署主站。备用站手动部署成功后，前往 **Settings（设置）→ Secrets and variables（密钥和变量）→ Actions → Variables（变量）**，将备用站推送条件中引用的变量设为 `true`，启用该站的推送部署。[手动运行 GitHub 工作流](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

### 让已有主站改用受限部署 {#move-the-existing-primary-onto-restricted-deployment}

如果主站已在提供博客服务，先用预备目录测试部署，再更改 nginx 或撤销旧密钥。

1. 在主站创建一个位于现有 Web 根目录之外的预备目录。将其所有权交给 `blogdeploy`，并将新密钥的权限范围限制在该目录。保留原 nginx 根目录和旧部署凭据，以便回滚。
2. 在 Actions 中固定主站 SSH 主机密钥，让主站任务使用 `blogdeploy`，将一份构建产物上传到预备目录。在服务器上，将 `candidate=/var/www/primary-blog-candidate` 改成自己的路径。运行 `sudo -u www-data test -r "$candidate/index.html"` 和 `sudo -u www-data test -r "$candidate/guide/getting_started.html"`。按[第 5 章的读取权限检查方法](./05_xray.md#_5-2-confirm-the-service-account-and-configuration-permissions)，以 Debian 的 nginx 工作进程账户 `www-data` 执行检查。
3. 备份当前生效的 nginx 配置，仅将博客的 `root` 改为预备目录。如果源站仍通过 HTTP-01 Web 根目录方式续期，请确保更改后验证路径仍可访问。运行 `sudo nginx -t && sudo systemctl reload nginx`。验证期间保留旧根目录和备份。如果需要回滚，请恢复原配置，检查语法，然后重载。[第 14.2 节的检查与重载步骤](#_14-2-configure-the-standby-nginx-site)
4. 用下方命令直接检查主站首页和一个已知的无扩展名页面。如果公网主机名已经由 Cloudflare 提供访问，也按通常方式通过 Cloudflare 请求这两个 URL。确认返回 `200` 和预期内容。
5. 新的部署通过后，再撤销之前的部署密钥。在已验证的管理员会话中，用 `ssh-keygen -lf ~/.ssh/authorized_keys` 列出已授权密钥的指纹。按[第 13 章的指纹选项](./13_ssh_key_login.md#install-the-public-key-on-the-vps)检查该账户主目录中的密钥列表。如果旧密钥授权给了其他账户，请检查该账户的文件。根据旧版 Actions 运行器日志中的指纹找到对应条目。先备份密钥列表，再只删除匹配的条目。最后由管理员新开一个 SSH 会话，并再次手动触发仅部署主站的工作流，验证两条访问路径均可用。[第 13 章的指纹与 SSH 密钥](./13_ssh_key_login.md)

我们第一次尝试受限上传时，能够连到服务器，但未能完成 SSH 认证。[第 13 章的详细 SSH 测试](./13_ssh_key_login.md#troubleshooting)显示，服务器已接受客户端提供的公钥，但 CI 专用私钥仍有口令。在 PowerShell 中，我们将 `$DeployKey` 设为这把密钥的路径，然后运行 `ssh-keygen -p -f "$DeployKey"`。这里新增的 `ssh-keygen` 选项 `-p` 用于更改所选密钥文件的口令。输入旧口令后，我们连续按两次 Enter 将新口令留空，并用更新后的私钥替换 GitHub Secret。下一次部署通过了认证。[OpenSSH ssh-keygen 选项](https://man.openbsd.org/ssh-keygen)

### 验证两个源站 {#verify-both-origins}

在 **Windows PowerShell** 中输入两个源站各自的地址，分别请求首页和一个已知 VitePress 页面，后者使用无扩展名路径。如果仓库里用的是其他页面，请替换示例 `/guide/getting_started`。如果要检查更新后的内容，还要获取响应正文，确认改动后的文字确实出现。

```powershell
$SiteName = 'www.curvature.blog'
$PrimaryIp = Read-Host 'Primary origin IPv4 address'
$StandbyIp = Read-Host 'Standby origin IPv4 address'
foreach ($OriginIp in @($PrimaryIp, $StandbyIp)) {
    foreach ($Page in @('/', '/guide/getting_started')) {
        curl.exe --noproxy '*' --fail --silent --show-error --head `
            --resolve "${SiteName}:443:$OriginIp" "https://$SiteName$Page"
        if ($LASTEXITCODE -ne 0) {
            throw "Origin check failed for $OriginIp at $Page"
        }
    }
}
```

两个 `foreach` 循环对每个源站的每条路径执行前面的响应头检查。PowerShell 将本机 curl 进程的退出状态放在 `$LASTEXITCODE` 中。`-ne 0` 检查退出状态是否为非零，`throw` 在失败时中止循环，并显示出错的地址和页面。如果要检查内容，去掉 `--head`，再比对响应正文中的文字。[第 14.4 节的 HTTPS 直连检查](#_14-4-enable-https-and-verify-it-directly) · [PowerShell 自动变量](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_automatic_variables)

切换主站的文档根目录后，我们直接访问主站，确认返回 `200`，也验证了通过 Cloudflare 的公网访问。移除旧部署密钥后，新开的管理员 SSH 会话和最后一次仅部署主站的工作流也都成功。备用站此前已通过 HTTPS 直连与部署检查。
