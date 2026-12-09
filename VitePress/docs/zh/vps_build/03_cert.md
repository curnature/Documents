# 3. 使用 acme.sh 的 Web 根目录模式签发证书并设置权限 {#_3-certificates-with-acme-sh-webroot-permissions}

主源站首次签发的 Let's Encrypt 证书覆盖 `www.curvature.blog`。HTTP-01 验证会访问已经为该域名提供服务的服务器上的 80 端口。将验证文件放在 nginx 的专用路径下，这样即使更换博客的网站根目录，证书仍能续签。如果备用源站尚未被公共 DNS 指向，请使用[第 14 章的 DNS-01 配置](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)。[Let's Encrypt 验证类型](https://letsencrypt.org/docs/challenge-types/#http-01-challenge)

## 3.1 以普通用户身份安装 acme.sh {#_3-1-install-acme-sh-under-a-normal-user}

登录主源站，使用将负责续签的账户。本例使用第 1 章创建的普通管理员账户 `siteadmin`。如果已经安装了 acme.sh，请使用现有配置和 cron 定时任务所属的账户。

安装所需软件包并启动 Debian 的 cron 服务：

```bash
sudo apt install ca-certificates curl cron openssl
sudo systemctl enable --now cron
```

`ca-certificates` 提供受信任的 CA 根证书，`curl` 下载安装脚本，`cron` 执行定时任务，`openssl` 用于检查证书。`systemctl enable` 设置 cron 开机启动，`--now` 同时立即启动服务。[Debian systemctl 手册](https://manpages.debian.org/bookworm/systemd/systemctl.1.en.html)

继续在同一账户的终端中运行官方安装脚本。出现提示时，输入你的联系邮箱。

```bash
read -r -p 'Email for the ACME account: ' ACME_EMAIL
installer="$(mktemp)"
if curl -fsSL https://get.acme.sh -o "$installer" && sh "$installer" "email=$ACME_EMAIL"; then
    "$HOME/.acme.sh/acme.sh" --version
    crontab -l
else
    printf '%s\n' 'acme.sh installation failed. Check the output before continuing.' >&2
fi
rm -f -- "$installer"
```

`read -r -p` 显示提示并把输入的邮箱存入 `ACME_EMAIL`，其中 `-r` 按字面处理反斜杠。`$(mktemp)` 创建临时文件并用其路径替换命令表达式，Shell 将该路径存入 `installer`。`$installer` 和 `$ACME_EMAIL` 代入对应的值，双引号让每个值保持为一个参数。在[前面用过的 curl 选项](./02_nginx.md#_2-1-install-nginx-and-verify-default-page)基础上，`-L` 跟随重定向，`-o` 将下载的脚本保存到指定文件。`sh` 运行脚本并传入邮箱参数。

安装成功时，`--version` 显示 acme.sh 的版本，`crontab -l` 列出当前账户的定时任务。出错时，提示通过 `>&2` 写入标准错误。`rm -f` 清理临时文件，即使文件已不存在也能继续。`--` 在文件路径之前结束选项解析。cron 条目中的 `acme.sh --cron` 会检查哪些证书已到续签时间。[Bash 手册](https://manpages.debian.org/bookworm/bash/bash.1.en.html) · [Debian crontab 手册](https://manpages.debian.org/bookworm/cron/crontab.1.en.html)

确认版本检查成功，且 `crontab -l` 显示该账户每天运行 `acme.sh --cron`，再继续操作。如果你使用[备用源站](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)的 root 方案，请在 root 终端中运行安装脚本，使客户端的配置目录设为 `/root/.acme.sh`。[acme.sh 安装和 cron 文档](https://github.com/acmesh-official/acme.sh)

## 3.2 选择证书颁发机构（ZeroSSL 或 Let's Encrypt） {#_3-2-choose-ca-zerossl-vs-let-s-encrypt}

签发时传入 `--server letsencrypt`，明确选择 Let's Encrypt。如果希望该账户今后签发新证书时也默认使用 Let's Encrypt，请运行 `"$HOME/.acme.sh/acme.sh" --set-default-ca --server letsencrypt`。[acme.sh CA 选项](https://github.com/acmesh-official/acme.sh/wiki/Server)

## 3.3 准备 Web 根目录权限 {#_3-3-prepare-webroot-permissions-crucial-step}

首次配置时，在签发账户的终端中使用 `sudo` 创建验证目录。签发账户在其中写入令牌文件，由 nginx 读取并对外提供。

```bash
challenge_dir=/var/lib/acme-http/.well-known/acme-challenge
sudo install -d -o "$(id -un)" -g "$(id -gn)" -m 755 "$challenge_dir"
```

`install -d` 创建目录。`-o` 使用 `id -un` 返回的当前用户名设置所有者，`-g` 使用 `id -gn` 返回的当前组名设置所属组，`-m 755` 按所有者、所属组和其他用户的顺序设置权限。对目录来说，`7` 允许读取、写入及访问目录内的路径，`5` 允许读取及访问目录内的路径。[Debian install 手册](https://manpages.debian.org/bookworm/coreutils/install.1.en.html) · [id 手册](https://manpages.debian.org/bookworm/coreutils/id.1.en.html)

在[第 2 章](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)配置且正在使用的 **HTTP** `server` 块中，在现有 `location /` 旁添加以下规则：

```nginx
location ^~ /.well-known/acme-challenge/ {
    root /var/lib/acme-http;
    try_files $uri =404;
}
```

这条前缀规则从单独的目录提供验证 URL。`^~` 使这条规则在它是最长匹配前缀时优先于正则表达式规则。nginx 将请求 URI 拼接到 `root` 指定的目录下，找不到令牌文件时返回 `404`。[nginx location 匹配规则](https://nginx.org/en/docs/http/ngx_http_core_module.html#location)

按[检查并重新加载 nginx 的步骤](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)操作。使用签发账户创建临时测试文件，并打印其公开访问地址：

```bash
sudo nginx -t && sudo systemctl reload nginx
probe="$(mktemp "$challenge_dir/webroot-check.XXXXXXXX")"
printf '%s\n' 'acme webroot ready' > "$probe"
chmod 644 "$probe"
printf 'http://www.curvature.blog/.well-known/acme-challenge/%s\n' "$(basename "$probe")"
```

`mktemp` 用唯一后缀替换末尾的 `X` 字符。`> "$probe"` 将消息写入该文件。`chmod 644` 允许所有者读写文件，所属组和其他用户可读取文件。`basename` 提取用于拼接 URL 的文件名。[Debian mktemp 手册](https://manpages.debian.org/bookworm/coreutils/mktemp.1.en.html) · [chmod 手册](https://manpages.debian.org/bookworm/coreutils/chmod.1.en.html)

在你的电脑上打开打印出的 URL，确认页面显示 `acme webroot ready`。然后回到同一 Debian 终端，使用 `rm -- "$probe"` 删除测试文件。网站根目录的其他内容可以保留原有的所有权和权限。[nginx 请求路由](https://nginx.org/en/docs/http/request_processing.html)

## 3.4 使用 Web 根目录模式签发证书 {#_3-4-issue-certificate-using-webroot-mode}

确认公共 DNS 指向的地址可以通过 TCP 80 端口访问这台服务器。如果存在 AAAA 记录，还要确认 IPv6 地址能提供同一验证文件。如果同时发布了两种地址，Let's Encrypt 会优先尝试 IPv6。[防火墙检查清单](./index.md#_0-5-firewall-provider-rule-check) · [Let's Encrypt 的 IPv6 验证规则](https://letsencrypt.org/docs/ipv6-support/)

继续使用同一签发账户运行：

```bash
"$HOME/.acme.sh/acme.sh" --issue --server letsencrypt --keylength ec-384 \
  -d www.curvature.blog --webroot /var/lib/acme-http
```

`--issue` 申请证书。`--keylength ec-384` 选择 384 位椭圆曲线密钥，`-d` 指定要验证的 DNS 名称。`--webroot` 告诉 acme.sh 将 HTTP-01 验证文件写到哪个目录。[acme.sh 命令选项](https://github.com/acmesh-official/acme.sh/wiki/Options-and-Params)

确认 `www.curvature.blog` 的证书签发成功。如果验证失败，先检查第 3.3 节的公开测试 URL。如果 Cloudflare 负载均衡器可能把验证请求发给任一台 VPS，请采用[第 15 章的 DNS-01 迁移方案](./15_cloudflare_dns_renewal.md#_15-2-migrate-certificate-renewal-on-both-origins)。

## 3.5 准备证书目录 {#_3-5-prepare-cert-directory}

首次安装时，为证书设置固定的安装路径，并将文件所有权交给签发账户，方便 cron 定时更新。私钥仅允许该账户和 root 读取。下面的命令会保留已有的证书文件。

```bash
cert_dir=/etc/nginx/cert
issuing_user="$(id -un)"
issuing_group="$(id -gn)"
sudo mkdir -p "$cert_dir"
test -e "$cert_dir/www.curvature.blog.key" \
  || sudo install -o "$issuing_user" -g "$issuing_group" -m 600 /dev/null "$cert_dir/www.curvature.blog.key"
test -e "$cert_dir/www.curvature.blog.fullchain.cer" \
  || sudo install -o "$issuing_user" -g "$issuing_group" -m 644 /dev/null "$cert_dir/www.curvature.blog.fullchain.cer"
```

`mkdir -p` 创建缺失的上级目录，目录已存在时也能继续。`test -e` 在文件存在时成功，因此 `||` 只会在文件缺失时执行 `install`。从 `/dev/null` 复制会创建一个空文件，并设置所选的所有者和权限。模式 `600` 允许所有者读写。[目录和文件权限](#_3-3-prepare-webroot-permissions-crucial-step)

对于已有的安装，重新使用证书之前，先检查两个证书相关文件的所有者、访问权限和路径。acme.sh 的证书安装命令会保留这些文件原有的权限模式。[acme.sh 证书安装文档](https://github.com/acmesh-official/acme.sh)

## 3.6 安装证书和私钥并配置自动续签 {#_3-6-install-cert-key-and-setup-auto-renew}

本章使用普通账户操作。先按[第 3.7 节](#_3-7-allow-passwordless-nginx-reload-required-for-cron)设置并验证重新加载 nginx 的权限，再回到签发账户的 Shell 安装 ECC 证书：

```bash
"$HOME/.acme.sh/acme.sh" --install-cert -d www.curvature.blog --ecc \
  --key-file /etc/nginx/cert/www.curvature.blog.key \
  --fullchain-file /etc/nginx/cert/www.curvature.blog.fullchain.cer \
  --reloadcmd 'sudo -n /usr/sbin/nginx -t && sudo -n /usr/bin/systemctl reload nginx'
```

`--install-cert` 将签发的证书文件复制到最终位置。`--ecc` 选择刚签发的椭圆曲线证书。`--key-file` 和 `--fullchain-file` 分别指定私钥和证书链的安装路径。`--reloadcmd` 保存引号内的命令，以便续签时执行。每条 `sudo -n` 命令在需要交互式提权时都会失败。

安装命令会保存部署路径和重新加载命令，以便续签。nginx 应引用安装到指定位置的文件。确认安装成功、私钥文件非空，并检查证书链中的主机名和有效期：

```bash
test -s /etc/nginx/cert/www.curvature.blog.key
openssl x509 -in /etc/nginx/cert/www.curvature.blog.fullchain.cer \
  -noout -dates -ext subjectAltName
```

`test -s` 检查私钥文件是否存在且包含数据，并以退出状态表示结果。`openssl x509` 使用 `-in` 读取证书。`-noout` 省略编码后的证书内容，`-dates` 显示有效期，`-ext subjectAltName` 显示证书覆盖的 DNS 名称。[OpenSSL x509 手册](https://docs.openssl.org/3.0/man1/openssl-x509/)

## 3.7 允许 cron 无需密码重新加载 nginx {#_3-7-allow-passwordless-nginx-reload-required-for-cron}

cron 无法响应 sudo 的交互式提示。在主源站上，运行 `sudo visudo -f /etc/sudoers.d/acme-nginx-reload`，添加下列规则。`-f` 让 `visudo` 编辑并检查一个独立文件。将 `siteadmin` 替换为主源站上 acme.sh 安装所属的账户名。

```text
siteadmin ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/bin/systemctl reload nginx
```

运行 `--install-cert` 前，使用该账户测试，并忽略已有的 sudo 凭据缓存。两条命令都应成功，且无需输入密码。

```bash
sudo -k -n /usr/sbin/nginx -t && sudo -k -n /usr/bin/systemctl reload nginx
```

`(root)` 让列出的两条命令以 root 身份运行，`NOPASSWD` 允许执行它们时无需密码。上述测试使用 `sudo -k` 忽略缓存凭据，以确认规则本身生效。如果备用源站上的 acme.sh 以 root 身份运行，其钩子可以直接执行这两条命令。[Debian sudoers 参考](https://manpages.debian.org/bookworm/sudo/sudoers.5.en.html)

## 3.8 再次检查私钥权限 {#_3-8-restrict-permissions-again-crucial-for-security}

运行 `sudo stat -c '%U:%G %a %n' /etc/nginx/cert/www.curvature.blog.{key,fullchain.cer}`。Bash 将花括号展开为两个文件名。在 `stat -c` 的格式字符串中，`%U:%G` 显示所有者和所属组，`%a` 显示数字形式的权限，`%n` 显示文件名。私钥权限应为 `600`，签发账户在续签时仍须能够覆盖已安装的私钥。证书链可使用 `644`。如需修正权限，请分别调整这两个文件。[Debian stat 手册](https://manpages.debian.org/bookworm/coreutils/stat.1.en.html)

## 3.9 本阶段检查清单 {#_3-9-quick-checklist-for-this-stage}

检查公开验证路径、已安装证书的主机名和有效期、非交互式重新加载，以及签发账户的 cron 条目。到定时续签时，确认已安装的证书和 nginx 实际提供的证书均已更新。接下来阅读[第 4 章](./04_https.md)。
