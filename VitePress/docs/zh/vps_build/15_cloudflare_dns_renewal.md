# 15. 将 DNS 和证书续期迁移到 Cloudflare {#_15-move-dns-and-certificate-renewal-to-cloudflare}

按[第 14 章](./14_second_vitepress_origin.md)的步骤，每台 VPS 都有一份博客副本和自己的 HTTPS 证书。Porkbun 继续担任 `curvature.blog` 的注册商。Cloudflare 担任权威 DNS 提供商，并在主源站健康时把发往 `www.curvature.blog` 的公网请求转给它。主源站不可用时，由备用源站提供网站。

访客通过 HTTPS 连接 Cloudflare。随后，Cloudflare 单独与选中的 VPS 建立 HTTPS 连接，并使用该 VPS 的 nginx 证书验证源站。每台源站有自己的 Let's Encrypt 续期任务。

## 15.1 将权威 DNS 迁移到 Cloudflare {#_15-1-move-authoritative-dns-to-cloudflare}

1. 在 Porkbun 中打开**账户 → 域名管理（Account → Domain Management）**。变更前，先备份现有 DNS 记录并记下当前的名称服务器。
2. 在 Cloudflare 账户控制台中，选择**添加域名 → 连接现有域名（Add domain → Connect an existing domain）**。输入 `curvature.blog`，然后选择快速扫描 DNS、导入区域文件，或手动添加记录。在 **DNS → 记录（Records）**中将结果与原有区域逐项比对。检查现有的 `www` A 记录，以及你依赖的 AAAA、MX、TXT、CAA 等其他记录。快速扫描可能遗漏记录。
3. 迁移 DNS 时，保留现有的 `www` A 记录，将其设为**仅 DNS（DNS only）**并继续指向主源站。逐条检查导入记录的代理设置。邮件及其他需要直连的服务主机名也保持仅 DNS。
4. 如果已启用 DNSSEC，先在注册商处关闭它，等旧 DS 记录清除后再更换名称服务器。在 Porkbun 的**域名管理 → 详情 → 名称服务器（Domain Management → Details → Nameservers）**中，将原列表换成 Cloudflare 指定的两台名称服务器并保存。
5. 等待 Cloudflare 将域名状态显示为**已激活（Active）**。从自己的电脑检查名称服务器和现有博客地址。如果此前关闭了 DNSSEC，可以在区域激活后使用 Cloudflare 提供的新 DS 值重新配置。

在自己的电脑上用 Bash 运行以下 DNS 检查。

```bash
dig +short NS curvature.blog @1.1.1.1
dig +short A www.curvature.blog @1.1.1.1
```

这里使用第 14 章介绍的 `dig` 简洁输出格式。`A` 查询 `www` 的 IPv4 地址，`@1.1.1.1` 将两次查询都发给这个公共解析器。第一条应显示 Cloudflare 指定的名称服务器。只要 `www` 还是仅 DNS，第二条就应继续显示主源站的地址。[第 14 章：dig 与名称服务器记录](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns) · [BIND 的 dig 文档](https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility)

在 Windows PowerShell 中，可以用以下命令做同样的检查。

```powershell
Resolve-DnsName curvature.blog -Type NS -Server 1.1.1.1
Resolve-DnsName www.curvature.blog -Type A -Server 1.1.1.1
```

`Resolve-DnsName` 执行 DNS 查询。`-Type` 选择要查询的 DNS 记录类型，`-Server` 指定用于查询的解析器。[Microsoft Resolve-DnsName 文档](https://learn.microsoft.com/en-us/powershell/module/dnsclient/resolve-dnsname)

[将域名接入 Cloudflare](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/) · [Porkbun 名称服务器设置](https://kb.porkbun.com/article/22-how-to-change-nameservers) · [Cloudflare 名称服务器和 DNSSEC 设置](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)

## 15.2 迁移两台源站的证书续期 {#_15-2-migrate-certificate-renewal-on-both-origins}

### 为每台源站创建独立的 Cloudflare DNS 令牌 {#create-one-cloudflare-dns-token-per-origin}

在 Cloudflare 中打开个人资料，选择 **API 令牌 → 创建令牌（API Tokens → Create Token）**，然后选择**编辑区域 DNS（Edit Zone DNS）**。在**区域资源（Zone Resources）**下，选择**包含 → 特定区域 → curvature.blog（Include → Specific zone → curvature.blog）**。权限保留为**区域 → DNS → 编辑（Zone → DNS → Edit）**，API 中称为 **DNS Write**。核对摘要，创建令牌，并在 Cloudflare 显示时保存。为备用源站重复这些步骤。每台服务器使用独立的令牌，便于分别撤销或替换。

在域名的**概览（Overview）**页面，从 API 区块复制**区域 ID（Zone ID）**。两台服务器用同一个区域 ID，各自使用自己的令牌。将两组值分别存入 Bitwarden，并标记为**主源站（primary）**和**备用源站（standby）**。令牌使用[第 14 章](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)介绍的隐藏自定义字段。只在对应的服务器上输入令牌，并避免将它写进 Git、命令参数、屏幕截图或聊天中。每枚令牌都能编辑选定区域内的 DNS 记录，因此要把它当作整个区域的凭据来保护。

[Cloudflare 令牌设置](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) · [编辑区域 DNS 模板](https://developers.cloudflare.com/fundamentals/api/reference/template/)

主源站之前使用[第 3 章的 HTTP-01 网站根目录方案](./03_cert.md#_3-4-issue-certificate-using-webroot-mode)。启用负载均衡后，验证文件可能放在一台 VPS 上，而 Let's Encrypt 却连到另一台。备用源站此前使用[第 14 章的 DNS-01 方案](./14_second_vitepress_origin.md)，由原来的 DNS 提供商处理。现在两台主机都通过 `dns_cf` 插件使用 DNS-01。该插件会在 Cloudflare 区域的 `_acme-challenge` 下添加临时 TXT 记录，并在验证结束后清理它。

### 在测试环境验证 DNS-01 {#test-dns-01-against-staging}

使用现有生产证书的 Linux 账号、域名列表及排列顺序。本文的主源站由普通登录账号签发只包含 `www` 的证书，备用源站由 root 签发同时包含根域名和 `www` 的证书。在备用源站执行命令前，按[第 14 章所述进入 root 登录 shell](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)。如果 `acme.sh` 的 cron 条目使用自定义主目录或配置目录，沿用那些路径，并先找到现有 ECC 证书对应的域名配置。

| 主机 | 当前签发证书的账号 | 当前证书中的域名，按顺序列出 | 生产证书配置 |
| --- | --- | --- | --- |
| 主源站 | 第 3 章的普通账号 | `www.curvature.blog` | `$HOME/.acme.sh/www.curvature.blog_ecc/www.curvature.blog.conf` |
| 备用源站 | 第 14 章的 root 账号 | `curvature.blog`、`www.curvature.blog` | `/root/.acme.sh/curvature.blog_ecc/curvature.blog.conf` |

在正在配置的主机上，用 Bash 设置以下变量。只选一行 `cert_names`，并保留同一个终端用于后续迁移。

```bash
acme_home="$HOME/.acme.sh"
cert_names=(www.curvature.blog)               # Primary
# cert_names=(curvature.blog www.curvature.blog) # Standby, in the root shell
cert_main="${cert_names[0]}"
live_conf="$acme_home/${cert_main}_ecc/$cert_main.conf"
if test -x "$acme_home/acme.sh" && test -s "$live_conf"; then
  stage_home="$(mktemp -d)"
  stage_conf="$stage_home/${cert_main}_ecc/$cert_main.conf"
else
  printf '%s\n' 'Check the issuing account and production acme.sh paths.'
fi
```

`acme_home` 指向签发账号的安装目录。`cert_names` 是按顺序排列的证书域名列表，`${cert_names[0]}` 取出第一个名称。`live_conf` 根据这个名称找到生产 ECC 配置。`test -x` 检查客户端文件是否可执行，`test -s` 检查生产配置文件是否存在且非空。检查成功后，脚本将 `stage_home` 设为新建目录，并据此得到相应的测试配置路径。如果终端提示检查路径，先修正后再继续。[第 3 章：检查文件非空](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew) · [第 10 章：创建私有临时目录](./10_snapshot.md#_10-2-create-a-private-configuration-archive)

上面的路径检查通过后再发起测试签发。子 shell 让令牌留在本次运行的环境中。独立的配置目录将测试账号、密钥和证书与生产环境隔离。

```bash
(
  set +x
  set -eu
  umask 077
  test -d "$stage_home"
  unset CF_Key CF_Email CF_Account_ID
  unset CERT_HOME CA_HOME DOMAIN_CONF DOMAIN_PATH
  read -r -s -p 'Cloudflare token for this origin: ' CF_Token
  printf '\n'
  read -r -p 'Cloudflare Zone ID: ' CF_Zone_ID
  test -n "$CF_Token" && test -n "$CF_Zone_ID" || exit 1
  export CF_Token CF_Zone_ID
  domain_args=()
  for name in "${cert_names[@]}"; do
    domain_args+=(-d "$name")
  done
  "$acme_home/acme.sh" --home "$acme_home" --config-home "$stage_home" \
    --accountconf "$stage_home/account.conf" --server letsencrypt_test \
    --issue --dns dns_cf --keylength ec-384 "${domain_args[@]}"
)
```

1. 子 shell 使用前文介绍的私有文件设置，并关闭命令跟踪。`test -d` 检查临时目录是否存在。`unset` 清除可能干扰本次运行的 Cloudflare 凭据或 ACME 路径覆盖变量。第一处提示会隐藏输入的令牌。`test -n` 检查两项输入均非空，有一项为空时，`exit 1` 会以错误状态退出子 shell。[第 10 章：子 shell 和私有文件设置](./10_snapshot.md#_10-2-create-a-private-configuration-archive) · [第 10 章：检查输入非空](./10_snapshot.md#_10-3-restore-the-files-you-need) · [第 14 章：输入凭据](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)
2. `for` 循环构造 `domain_args`，为每个域名分别添加一个 `-d`。带引号的 `"${domain_args[@]}"` 按原顺序将每个元素作为独立参数传入。
3. `--home` 指向客户端及插件的安装目录。`--config-home` 将测试状态写入临时目录，`--accountconf` 明确指定账号配置也保存在那里。`--server letsencrypt_test` 选择测试 CA，`--dns dns_cf` 选择 Cloudflare DNS 插件。签发、域名和密钥选项沿用第 14 章的写法。[第 14 章：签发证书](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)

确认签发成功，且 TXT 记录已清理。即使生产 CA 仍保留着之前签发时的有效授权，新建的测试账号也会实际运行 DNS 钩子。测试在隔离的目录中生成一份 ECC 证书。网站继续使用原有生产证书。

[Let's Encrypt 验证方式](https://letsencrypt.org/docs/challenge-types/) · [Let's Encrypt 测试环境](https://letsencrypt.org/docs/staging-environment/) · [acme.sh 选项](https://github.com/acmesh-official/acme.sh/wiki/Options-and-Params)

### 将生产续期切换到 Cloudflare DNS-01 {#switch-production-renewal-to-cloudflare-dns-01}

设置 `CF_Zone_ID` 后，`dns_cf` 插件在创建验证记录时会把令牌和区域 ID 保存到证书的域名配置中。生产签发可能复用现有授权，因而跳过这一步。下面原地迁移的方法使用的是测试验证成功后已经保存的设置。它依赖当前插件的文件格式，只有来源、目标及预期设置均通过检查时才适用。

等正在运行的 `acme.sh` 任务完成后再更新文件。测试签发成功后，在同一个终端运行下面的命令。命令会先创建私有备份，再在验证通过后一次性替换生产配置。生产 CA、域名、续期计划、现有证书，以及安装和重载设置都会保留。

```bash
(
  set +x
  set -eu
  umask 077
  test -s "$stage_conf"
  test -s "$live_conf"
  test ! -L "$live_conf"
  LC_ALL=C grep -Iq . "$stage_conf"
  LC_ALL=C grep -Iq . "$live_conf"
  if LC_ALL=C grep -Uq $'\r' "$stage_conf" "$live_conf"; then
    printf '%s\n' 'Expected Linux text files with LF line endings.' >&2
    exit 1
  fi

  mode_pattern="Le_Webroot='dns_cf(,dns_cf)*'"
  token_pattern="CF_Token='[A-Za-z0-9_-]+'"
  zone_pattern="CF_Zone_ID='[0-9A-Fa-f]{32}'"
  live_api="Le_API='https://acme-v02.api.letsencrypt.org/directory'"
  grep -qxE "$mode_pattern" "$stage_conf"
  grep -qxE "$token_pattern" "$stage_conf"
  grep -qxE "$zone_pattern" "$stage_conf"
  grep -qxF "$live_api" "$live_conf"

  backup="$(mktemp "$live_conf.before-dns01.XXXXXX")"
  cp -- "$live_conf" "$backup"
  updated="$(mktemp "$live_conf.new.XXXXXX")"
  trap 'rm -f -- "$updated"' EXIT
  awk '!/^(Le_Webroot|CF_Token|CF_Zone_ID|CF_Account_ID)=/' \
    "$live_conf" > "$updated"
  grep -xE "$mode_pattern|$token_pattern|$zone_pattern" \
    "$stage_conf" >> "$updated"
  if ! bash -n "$updated" 2>/dev/null; then
    printf '%s\n' 'The updated ACME configuration did not pass its syntax check.' >&2
    exit 1
  fi
  chmod 600 "$backup" "$updated"
  mv -- "$updated" "$live_conf"
  printf 'Private backup: %s\n' "$backup"
  grep -E '^Le_(Webroot|API|NextRenewTimeStr)=' "$live_conf"
)
```

1. 开头检查两个文件均含有数据，并通过 `test ! -L` 排除生产路径是符号链接的情况。`LC_ALL=C` 让检查按字节处理。`grep -I` 忽略二进制输入，`-q` 只检查是否匹配，不打印匹配内容。`$'\r'` 是 Bash 表示回车符的写法。在会转换行尾的平台上，`-U` 让 grep 按原始字节读取。Debian 上的 grep 本来就这样读取。错误消息通过 `>&2` 写到标准错误。[第 14 章：检查符号链接和文件](./14_second_vitepress_origin.md#_14-2-configure-the-standby-nginx-site) · [Debian grep 选项](https://manpages.debian.org/bookworm/grep/grep.1.en.html)
2. 接下来的检查要求找到预期的钩子、令牌、区域 ID 和生产 Let's Encrypt URL。`-x` 要求整行匹配。检查过程不输出匹配结果，并用扩展正则表达式匹配已保存的 DNS 设置，用固定字符串匹配 CA URL。[第 13 章：`grep -E`](./13_ssh_key_login.md#_13-4-disable-ssh-passwords-and-test-again) · [第 13 章：`grep -F`](./13_ssh_key_login.md#_13-3-test-key-login-before-disabling-passwords)
3. 两条 `mktemp` 命令在 `live_conf` 旁创建名称唯一的文件。`cp` 将原始内容保存到备份中。子 shell 退出时，`trap … EXIT` 只清理临时编辑文件。`awk` 保留与旧 DNS 设置不匹配的行，`>` 将这些行写入临时文件。随后，`>>` 将测试配置中匹配的行追加到文件末尾。coreutils 使用 `--` 标明选项到此结束，之后是文件名。[第 3 章：临时文件与清理](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)
4. `bash -n` 检查 shell 语法，不执行配置。`2>/dev/null` 丢弃语法检查器的错误输出，防止显示令牌。检查通过后，`chmod 600` 保护两个文件，`mv` 用同一目录中通过检查的文件替换生产配置。最后的 `grep` 只显示验证方式、CA 和下次续期日期。[Bash 手册](https://manpages.debian.org/bookworm/bash/bash.1.en.html) · [第 13 章：私有文件权限](./13_ssh_key_login.md#install-the-public-key-on-the-vps)

如果检查失败，先停下来确认账号、CA 和域名路径。备份文件应私下保存。确认结果后，删除之前创建的测试目录，因为其中有令牌副本和测试私钥。输出中的 `Le_API` 应显示生产 Let's Encrypt URL。`Le_Webroot` 应只包含 `dns_cf`，单域名时出现一次，多域名时可能重复出现。

### 检查现有的计划任务和安装钩子 {#check-the-existing-scheduler-and-install-hook}

- 在原来的签发账号下运行 `crontab -l`，查找指向该账号生产目录的 `acme.sh --cron` 条目。运行 `systemctl is-active cron`，确认输出为 `active`。[第 3 章：检查 cron 条目](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) · [第 2 章：查看服务状态](./02_nginx.md#_2-1-install-nginx-and-verify-default-page)
- 在本机运行 `grep -E '^Le_Real(Key|FullChain)Path=' "$live_conf"` 检查原有安装路径。表达式按行首匹配私钥和证书链路径。确认 nginx 使用的是这些文件，并且签发账号有权限替换它们。`grep -q '^Le_ReloadCmd=' "$live_conf"` 用于检查是否保存了重载钩子，不会打印钩子内容。普通账号使用第 3 章限定用途的非交互式 sudo 规则，root 账号则可以直接重载 nginx。[第 3 章：nginx 重载权限](./03_cert.md#_3-7-allow-passwordless-nginx-reload-required-for-cron)
- 到达续期时间后，确认计划任务已取得新证书，且 nginx 正在提供该证书。用正确的 HTTPS 主机名分别直连每台源站检查，因为经 Cloudflare 访问时看到的是 Cloudflare 的边缘证书。

两台源站都通过了测试签发。我们也检查了它们的生产续期设置和 cron 条目。到达各自计划的续期时间时，再验证首次生产环境计划续期和 nginx 重载。

[Cloudflare DNS 钩子源码](https://github.com/acmesh-official/acme.sh/blob/master/dnsapi/dns_cf.sh) · [acme.sh 续期与安装实现](https://github.com/acmesh-official/acme.sh/blob/master/acme.sh)

## 15.3 配置主源站优先的故障切换 {#_15-3-configure-primary-first-failover}

### 创建 HTTPS 监控和两个源站池 {#create-the-https-monitor-and-two-pools}

分别对两台源站重复[第 14 章的直连 HTTPS 测试](./14_second_vitepress_origin.md#_14-4-enable-https-and-verify-it-directly)。使用各 VPS 自己的地址和 `www.curvature.blog` 主机名，让 TLS 验证 Cloudflare 将看到的证书。两台都返回 `200` 后再继续。

在 Cloudflare 控制台中打开该域名的**负载均衡（Load Balancing）**。如果这是你的第一个负载均衡器，启用前先查看该附加服务的条款。

1. 在**监控 → 创建监控（Monitors → Create monitor）**中，选择 **HTTPS**、方法 **GET**、路径 `/` 和端口 `443`。将请求的 **Host** 头设为 `www.curvature.blog`，预期状态码设为 `200`。保持不跟随重定向，并开启证书验证。Cloudflare 会将该 Host 值用于 TLS SNI，因此即使端点填写的是 IP 地址，也能验证正确的证书。
2. 在**源站池 → 创建源站池（Pools → Create pool）**中创建 `blog-primary`，将主源站 IP 设为唯一端点。为源站池关联 HTTPS 监控，将**健康阈值（Health Threshold）**设为 `1`，选择合适的健康检查区域并保存。
3. 创建 `blog-standby`，只填入备用源站 IP，并使用相同的监控和阈值。查看两个源站池的**健康状态（Health）**和**端点健康状态（Endpoint Health）**。等首次探测结果出来并确认两个池均健康，再把公网流量导向它们。

[Cloudflare 监控与源站池设置](https://developers.cloudflare.com/load-balancing/get-started/quickstart/#confirm-pool-health) · [Cloudflare TLS 健康检查行为](https://developers.cloudflare.com/load-balancing/troubleshooting/common-error-codes/#tls-unrecognized-name-error)

### 在 www 上启用代理负载均衡 {#put-the-proxied-load-balancer-on-www}

在 **SSL/TLS** 中，确认 `www.curvature.blog` 的边缘证书已激活，并为到源站的连接选择**完全（严格）（Full (strict)）**。这样 Cloudflare 会验证源站证书。如果对整个区域启用此模式，先检查区域内其他已代理主机名的证书。需要直连某台 VPS 的客户端应使用该 VPS 的直连 IP 或单独的仅 DNS 主机名。

1. 在**负载均衡（Load Balancing）**中，选择**创建负载均衡器 → 公共负载均衡器（Create load balancer → Public load balancer）**。输入 `www.curvature.blog`，将云朵开关设为**已代理（Proxied）**。
2. 先添加 `blog-primary`，再添加 `blog-standby`。将 `blog-standby` 选为**后备池（Fallback Pool）**，关闭**流量调度（Traffic Steering）**以按顺序进行故障切换，并保持这个静态站点的会话亲和性关闭。主源站不可用且备用池健康时，流量会正常切换到备用池。指定后备池后，即使两个池均不健康，Cloudflare 最后也会尝试使用它。
3. 再检查一遍源站池和监控，然后选择**保存并部署（Save and Deploy）**。访问 `https://www.curvature.blog/` 和一个博客子页面。确认公网响应正常，再进行第 15.5 节的受控测试。

保留指向主源站的原 `www` A 记录，并保持仅 DNS。对同一主机名，启用的负载均衡记录优先。如果要回滚且主源站健康，禁用负载均衡器即可恢复使用原来的记录。切换或回滚时，给缓存中的 DNS 响应留出过期时间。

[完全（严格）模式](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) · [Cloudflare 主备配置示例](https://developers.cloudflare.com/load-balancing/load-balancers/common-configurations/) · [DNS 记录优先级和回滚](https://developers.cloudflare.com/load-balancing/load-balancers/dns-records/)

## 15.4 将根域名重定向到 www {#_15-4-redirect-the-bare-domain-to-www}

重定向由 Cloudflare 处理，因此即使主 VPS 离线，根域名仍可访问。如果根域名只用于重定向，在 **DNS → 记录（Records）**中创建名为 `@` 的**已代理（Proxied）** A 记录，使用文档专用地址 `192.0.2.1`。Cloudflare 会直接返回重定向，无需联系源站。如果根域名已经为其他应用提供服务，替换记录前先核对现有配置。

在**规则 → 概览 → 创建规则 → 重定向规则（Rules → Overview → Create rule → Redirect Rule）**中，选择**通配符模式（Wildcard pattern）**，按下表填写。`http*` 中的第一个通配符匹配可选的 `s`，第二个通配符捕获域名后第一条斜杠之后的内容。

| 字段 | 值 |
| --- | --- |
| 请求 URL | `http*://curvature.blog/*` |
| 目标 URL | `https://www.curvature.blog/${2}` |
| 状态码 | 测试时用 `302`，通过后改为 `301` |
| 保留查询字符串 | 启用 |

选择**部署（Deploy）**。如果通配符编辑器警告 `http` 的代理状态，先确认实际域名的 `@` 记录已开启代理，再选择**忽略并继续部署规则（Ignore and deploy rule anyway）**。

在自己的电脑上，选择博客上确实存在的一个子页面，加上查询字符串进行测试。以下命令跟随重定向，并显示每一步响应的响应头。

::: code-group

```bash [Bash]
curl -sSIL 'http://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
curl -sSIL 'https://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
```

```powershell [PowerShell]
curl.exe -sSIL 'http://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
curl.exe -sSIL 'https://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
```

:::

这些测试结合前面介绍的 HEAD 请求和重定向选项，显示根域名及目标地址的响应头。将 URL 加入引号，可使查询字符串保留在同一个参数中。[第 2 章：curl `-sS`](./02_nginx.md#_2-1-install-nginx-and-verify-default-page) · [第 3 章：跟随重定向](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) · [第 4 章：HEAD 请求](./04_https.md#_4-5-verify-tls-1-3-http-2-in-practice)

先确认返回 `302`，且 `Location` 指向 `https://www.curvature.blog` 并保留原路径和查询字符串，随后应返回 `200`。两项测试通过后，改为 `301` 并再测一次。浏览器可能会缓存永久重定向。启用永久规则后，我们确认先返回了 `301`，随后带着原查询字符串访问并得到了 `200`。

[Cloudflare 根域名到 www 的重定向](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/) · [重定向设置和缓存行为](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/) · [Cloudflare 仅重定向域名的 DNS 设置](https://developers.cloudflare.com/fundamentals/manage-domains/redirect-domain/)

## 15.5 验证故障切换和恢复 {#_15-5-test-failover-and-recovery}

1. 在两台源站上打开 nginx 访问日志。如果博客的 nginx `server` 块使用了与 Debian 默认值不同的日志路径，使用实际路径。分别在两台 VPS 上运行 `sudo tail -n0 -F /var/log/nginx/access.log`。`-n0` 跳过已有行，`-F` 按文件名持续跟踪，即使日志轮转替换了文件也能继续。结束时按 **Ctrl+C**。[Debian tail 手册](https://manpages.debian.org/bookworm/coreutils/tail.1.en.html) · [nginx access_log 指令](https://nginx.org/en/docs/http/ngx_http_log_module.html#access_log)
2. 从自己的电脑请求公网 `www` URL，在主源站日志中找到此次请求的唯一标记。每次请求都用新标记。
3. 在 Cloudflare 的**负载均衡 → 源站池（Load Balancing → Pools）**中，关闭 `blog-primary` 的**已启用（Enabled）**开关，保持备用池启用。用新标记再次请求同一公网 URL，确认返回 `200`，并在备用源站日志中找到对应请求。
4. 将主源站池的**已启用（Enabled）**开关重新打开。等它恢复到**健康（Healthy）**，再用第三个标记验证请求确实回到主源站。

每次测试都从自己的电脑运行一次。

::: code-group

```bash [Bash]
read -r -p 'Probe label (baseline, standby, or restored): ' probe
curl -sS -D - -o /dev/null \
  "https://www.curvature.blog/?failover_probe=${probe}-$(date +%s)"
```

```powershell [PowerShell]
$Probe = Read-Host 'Probe label (baseline, standby, or restored)'
$Stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
curl.exe -sS -D - -o NUL "https://www.curvature.blog/?failover_probe=${Probe}-$Stamp"
```

:::

两个示例都在请求 URL 中加入标签和时间戳。Bash 的 `$(date +%s)` 插入自 Unix 纪元以来的秒数。PowerShell 的 `ToUnixTimeMilliseconds()` 则提供毫秒数。curl 新增的 `-D` 选项将响应头写入文件，参数为 `-` 时将它们输出到终端。正文仍用第 9 章的方法丢弃。[第 9 章：curl 输出选项](./09_fallbacks.md#_9-1-stage-nginx-on-loopback) · [第 9 章：Windows 输入与 NUL](./09_fallbacks.md#_9-2-verify-both-services-through-xray-on-4433) · [第 14 章：Bash 输入提示](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns) · [Debian date 文档](https://manpages.debian.org/bookworm/coreutils/date.1.en.html)

第一次输入 `baseline`，第二次输入 `standby`，第三次输入 `restored`。如果 `cf-cache-status` 显示 `HIT`，Cloudflare 可能直接从边缘缓存返回了响应。测试时使用可以绕过缓存规则的 URL，并在源站日志中查找相应标记。我们在演练中看到，Cloudflare 从主源站切到备用源站并切回后，两台源站的日志都记录了返回 `200` 的探测请求。

[Cloudflare 计划内端点切换](https://developers.cloudflare.com/load-balancing/additional-options/planned-maintenance/#immediate-rotation)

手动切换源站池的演练确认了两台源站都能提供博客，恢复后流量也会回到主源站。还可以安排一次独立的维护演练，验证由健康监控触发的自动切换。保持两个池启用，在计划的维护窗口内暂停主源站的 HTTPS 服务，并等监控将它标记为不健康。用同样的方法检查源站日志，恢复端点后再确认主源站变为健康并重新处理请求。由健康监控触发的切换仍待验证。
