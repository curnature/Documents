# 16. 审查并加固 VPS {#_16-audit-and-harden-your-vps}

每次只处理一台 VPS。调整访问设置时，请保持服务商控制台和现有的 SSH 会话开启。维护博客主源站之前，按照[第 15 章](./15_cloudflare_dns_renewal.md)确认备用源站可以正常提供网站服务。每台服务器通过测试后，再维护下一台。

## 16.1 检查运行状态和对外开放的服务 {#_16-1-check-what-is-running-and-exposed}

在 **Debian SSH 会话**中运行下面的命令。查询软件包版本时，可能会发现某个包没有安装。例如，仅运行代理的服务器上可能没有 nginx 软件包。

```bash
cat /etc/os-release
dpkg --print-architecture
uname -r
uname -v
dpkg-query -W -f='${db:Status-Abbrev} ${Package} ${Version}\n' 'linux-image*'
apt-mark showhold
sudo apt update
apt-cache policy openssh-server openssl libssl3 nginx rsync unattended-upgrades
apt list --upgradable
```

- [第 13 章的 `cat` 示例](./13_ssh_key_login.md#linux-terminal)也是用来显示文件内容的。这里的 `/etc/os-release` 提供操作系统信息，`dpkg --print-architecture` 显示本机 Debian 软件包的架构。
- 除了[第 7 章中的 `uname -r`](./07_bbr.md#_7-1-check-the-running-kernel)，还可以用 `uname -v` 查看当前运行的内核构建信息。`dpkg-query -W` 列出匹配的软件包记录，`-f` 指定依次显示状态、包名和版本。带引号的 `linux-image*` 匹配模式会传给 `dpkg-query`。`apt-mark showhold` 列出被标记为保持当前版本的软件包。
- [刷新 APT 软件包列表](./index.md#_0-2-first-login-and-system-update)后，`apt-cache policy` 显示已安装版本、候选版本及其来源。`apt list --upgradable` 只列出可以升级的软件包。[Debian APT 命令参考](https://manpages.debian.org/bookworm/apt/apt.8.en.html)

确认刷新成功，且 APT 的软件源中有 `bookworm-security`。将已安装版本和候选版本的 **Debian 软件包修订号**与 [Debian 安全跟踪器](https://security-tracker.debian.org/tracker/)和 [LTS 安全公告](https://www.debian.org/lts/security/)对照。Debian 会将安全修复移植到较旧的版本，因此仅凭上游版本号无法判断 Debian 软件包是否包含某项修复。

在 `linux-image*` 的输出中找到已安装的内核元包，再用 `apt-cache policy YOUR_KERNEL_METAPACKAGE` 查看已安装版本和候选版本。不同的云镜像和架构可能使用不同的包名。带版本号的内核映像软件包更名时，元包会跟踪新的内核映像。如果只看到带版本号的映像，请先向服务商确认其镜像应该使用哪个元包，再考虑安装。将 `uname -r` 显示的运行版本与已安装的内核映像比较。如果新映像已经安装，系统却仍在运行旧版内核，请安排重启。比较版本字符串相同的构建时，请同时参考 `uname -v` 和软件包修订号。

### 验证 SSH 访问和监听端口 {#verify-ssh-access-and-listeners}

修改前，检查 SSH 配置语法和实际生效的设置。运行针对特定账户的检查时，请填入真实的管理员用户名、客户端 IP 和主机名，以及服务器端的目标 IP 和 SSH 端口。

```bash
sudo /usr/sbin/sshd -t
sudo /usr/sbin/sshd -T |
  grep -E '^(port|permitrootlogin|pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|authenticationmethods|hostbasedauthentication|gssapiauthentication) '

sudo /usr/sbin/sshd -T -C 'user=YOUR_ADMIN_USER,addr=YOUR_CLIENT_IP,host=YOUR_CLIENT_HOST,laddr=YOUR_SERVER_IP,lport=YOUR_SSH_PORT' |
  grep -E '^(permitrootlogin|pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|authenticationmethods|hostbasedauthentication|gssapiauthentication) '
```

参照[第 1 章的 SSH 语法及生效配置检查](./01_users.md#_1-2-switch-ssh-login-port)和[第 13 章的 `grep -E` 筛选方式](./13_ssh_key_login.md#_13-4-disable-ssh-passwords-and-test-again)。新增的 `sshd -C` 参数指定连接的用户、来源地址及主机名，以及本地目标地址和端口。这样，`-T` 会先应用匹配的条件配置，再打印结果。[Debian OpenSSH 配置参考](https://manpages.debian.org/bookworm/openssh-server/sshd_config.5.en.html)

如果使用 `Match` 规则，请为每个部署账户填入对应的连接参数，重复第二项检查。对于仅使用密钥的登录方式，请确认公钥认证已启用，并关闭 root 直接登录、密码认证、键盘交互式认证、基于主机的认证和 GSSAPI 认证。`AuthenticationMethods any` 表示任何已启用的认证方式均可用于登录。如果已有交互式第二因素，请按该账户适用的策略核查。收紧 SSH 设置前，按[第 13 章](./13_ssh_key_login.md)开启新的会话，测试密钥登录和 sudo。

分别检查 IPv4 和 IPv6：

```bash
sudo ss -4 -lntup
sudo ss -6 -lntup
sudo nft list ruleset
```

在[第 1 章介绍的套接字选项](./01_users.md#_1-2-switch-ssh-login-port)基础上，`-4` 和 `-6` 分别筛选指定的地址族，`-u` 将 UDP 套接字纳入结果。`nft list ruleset` 打印主机当前生效的 nftables 规则。[Debian nftables 语法参考](https://manpages.debian.org/bookworm/nftables/nft.8.en.html)

绑定到 IPv6 通配地址的套接字也可能接收 IPv4 连接。将通配地址和指定接口的绑定情况，与主机防火墙及服务商对两个地址族的入站规则逐一核对。回环地址上的监听只供本机访问。绑定通配地址本身不足以判断服务能否从公网访问。进程持有的高位 UDP 端口可能是出站套接字。添加入站规则前，先核实预期的服务和流量。如果系统缺少 `nft` 命令或规则集为空，请检查是否使用了旧版防火墙或服务商的网络过滤规则。

## 16.2 逐台更新 Debian 和 Xray {#_16-2-update-debian-and-xray-one-server-at-a-time}

1. 按[第 10 章](./10_snapshot.md)创建可恢复的备份。Xray 备份应包含当前二进制文件的版本、配置、路由数据、systemd 服务单元及其覆盖配置。请妥善保管备份。
2. 在当前维护的服务器上，按[概览](./index.md#_0-2-first-login-and-system-update)中的步骤查看并执行 `sudo apt upgrade`。如果有软件包被锁定或暂缓升级，先检查原因，再运行 `sudo apt-get -s dist-upgrade`。`dist-upgrade` 会考虑可能需要新增或移除软件包的依赖变化，`-s` 用来预览结果。如果要让新内核生效，请安排重启。修改完成后，按[第 16.5 节](#_16-5-verify-after-maintenance)测试服务。[Debian apt-get 手册](https://manpages.debian.org/bookworm/apt/apt-get.8.en.html)
3. 在运行 Xray 的服务器上，使用[第 5 章检查版本时的二进制文件路径](./05_xray.md#_5-1-install-from-the-official-source)运行 `xray version`。沿用原有的安装渠道进行更新。如果使用官方 XTLS 安装脚本，请查看选定的 [Xray 发行版本](https://github.com/XTLS/Xray-core/releases)和[安装脚本的版本及服务选项](https://github.com/XTLS/Xray-install#other-options)。保留服务账户、配置路径和 systemd 覆盖配置。

将官方安装脚本保存到本地，命名为 `install-release.sh`，然后运行 `sudo bash install-release.sh install --version YOUR_XRAY_RELEASE --no-update-service --manually-restart-later`。这里给[第 5 章的安装操作](./05_xray.md#_5-1-install-from-the-official-source)增加了三个选项。`--version` 选择发行版本，`--no-update-service` 保留当前服务单元文件，`--manually-restart-later` 由你决定何时重启服务。如果要保留现有的 GeoIP 和 GeoSite 文件，请加上 `--without-geodata`。如果路由规则使用这些文件，请另行检查其更新时间。

如果你的服务使用的是第 5 章中的账户和路径，请使用已安装的二进制文件，执行[相同的验证和重启步骤](./05_xray.md#_5-3-validate-and-restart)：

```bash
sudo -u xray /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json &&
sudo systemctl restart xray &&
systemctl is-active xray
```

从服务日志中确认正在运行的版本，并使用一个现有的客户端连接进行测试，再更新另一台服务器。

## 16.3 设置带定时回滚的主机防火墙 {#_16-3-add-a-host-firewall-with-timed-rollback}

以下示例适用于无需整合现有生效规则的主机。如果 VPS 的防火墙已经由其他工具管理，请通过该工具配置相同的放行规则。在测试新连接之前，保留服务商防火墙中的 SSH 规则。

| 服务器角色 | 需要放行的入站 TCP 端口 |
| --- | --- |
| 博客主源站或备用源站 | 实际使用的 SSH 端口。提供 HTTP 服务或使用 HTTP 验证时放行 80，提供 HTTPS 服务时放行 443 |
| 仅运行代理的 VPS | 实际使用的 SSH 端口和配置的服务端口，例如 443 |

如果需要，请安装 Debian 的 `nftables` 软件包。确认规则集为空后再使用该示例。

```bash
sudo apt install nftables
sudo nft list ruleset
systemctl is-enabled nftables.service
```

`systemctl is-enabled` 检查服务是否设置为开机启动。请记录结果，以便需要时恢复。

在下面的博客源站示例中，将 `<YOUR_SSH_PORT>` 连同尖括号一起替换为刚刚核实的 SSH 端口号。如果服务器仅用于代理，请使用 `{ $ssh_port, 443 }`。服务使用其他端口时，请替换 `443`。博客源站无需 80 端口时可删除 `80`。回环规则涵盖本地后端。如果镜像使用 DHCP，DHCP 规则允许向客户端返回响应。

```bash
sudo tee /root/vps-input.nft >/dev/null <<'NFT'
define ssh_port = <YOUR_SSH_PORT>

add table inet vps_input
flush table inet vps_input

table inet vps_input {
    chain input {
        type filter hook input priority filter; policy drop;

        iifname "lo" accept
        ct state established,related accept
        meta l4proto { icmp, ipv6-icmp } accept
        meta nfproto ipv4 udp sport 67 udp dport 68 accept
        meta nfproto ipv6 udp sport 547 udp dport 546 accept
        tcp dport { $ssh_port, 80, 443 } accept
    }
}
NFT
sudo nft -c -f /root/vps-input.nft
```

带引号的 `<<'NFT'` 会把接下来的内容传给[第 2 章用过的写文件命令](./02_nginx.md#_2-2-basic-website-file-layout)，直到 `NFT` 结束标记为止。引用标记可以原样保留 `$ssh_port`，由 nftables 根据 `define` 行展开。`nft -f` 从文件读取命令，搭配 `-c` 时执行有效性检查。

`inet` 表同时处理 IPv4 和 IPv6。输入链处理目标为本机 VPS 的流量。数据包如果没有被前面的规则接受，就会被丢弃。这些规则允许 `lo` 接口上的流量、已建立或相关的连接、ICMP 控制报文、指定的 DHCP 响应，以及上面选定的 TCP 端口。[Debian nftables 语法参考](https://manpages.debian.org/bookworm/nftables/nft.8.en.html)

只有在测试前不存在同名表时，才使用这个表名。验证通过后，启动 15 分钟的回滚定时器。配置文件会在一次操作中替换此表的规则。systemd 会在临时定时器和服务执行完后将它们卸载，以便重试时沿用原名称。

```bash
sudo systemd-run --unit=vps-input-rollback --on-active=15min --collect \
  --timer-property=AccuracySec=1s --timer-property=RemainAfterElapse=no \
  /usr/sbin/nft delete table inet vps_input &&
sudo systemctl is-active vps-input-rollback.timer &&
sudo systemctl list-timers --all vps-input-rollback.timer
```

`systemd-run` 将回滚安排为临时 systemd 单元。`--unit` 为其命名，`--on-active` 设置从激活时开始计算的延时。`--timer-property` 把 `AccuracySec` 设为一秒的调度时间窗口，并通过 `RemainAfterElapse=no` 让到期后的定时器可以卸载。即使命令执行失败，`--collect` 也允许 systemd 卸载该临时服务。选项后面的命令会删除指定的表。`list-timers --all` 也会显示未激活的定时器。[Debian systemd-run 手册](https://manpages.debian.org/bookworm/systemd/systemd-run.1.en.html) · [定时器配置](https://manpages.debian.org/bookworm/systemd/systemd.timer.5.en.html)

确认 `NEXT` 列显示的是未来的时间。回滚定时器启动后，加载测试文件：

```bash
test "$(systemctl show --property=SubState --value vps-input-rollback.timer)" = waiting &&
sudo nft -f /root/vps-input.nft
```

参照[第 5 章](./05_xray.md#_5-2-confirm-the-service-account-and-configuration-permissions)，`systemctl show` 读取所选的 `SubState` 属性。这里的 `--value` 只打印属性值。`test` 检查该值是否为 `waiting`，再由 [Shell 的成功条件](./index.md#_0-2-first-login-and-system-update)决定是否加载文件。这次 `nft -f` 会应用文件中的规则。

回滚定时器工作期间，从另一个客户端执行[第 16.5 节](#_16-5-verify-after-maintenance)中适用的检查。即使新 SSH 连接被拦截，连接跟踪也可能让原有 SSH 会话继续正常工作。如果检查失败，请保留回滚定时器，必要时使用服务商控制台。定时器到期后，先确认测试表已删除、网络连接已恢复，再修正规则并重新测试。

如果检查通过，请确认定时器还未到期。如果 `/etc/nftables.conf` 是系统默认配置或尚未使用，请将其备份，再把测试通过的文件安装为开机配置。如果该文件包含自定义启动规则，请在替换前先检查。操作过程中保持定时器开启，取消后再重启。

```bash
test "$(systemctl show --property=SubState --value vps-input-rollback.timer)" = waiting &&
sudo nft list table inet vps_input &&
if sudo test -e /etc/nftables.conf; then
    sudo cp -a /etc/nftables.conf "/etc/nftables.conf.bak.$(date +%Y%m%d-%H%M%S)"
fi &&
sudo install -m 0644 /root/vps-input.nft /etc/nftables.conf &&
sudo nft -c -f /etc/nftables.conf &&
sudo systemctl enable nftables.service &&
sudo systemctl is-enabled nftables.service
```

检查定时器和规则表后，使用[第 3 章的 `test -e`](./03_cert.md#_3-5-prepare-cert-directory)判断开机配置文件是否已存在。`cp -a` 备份该文件，并保留权限、所有者和时间戳。[第 15 章用过的 date 命令](./15_cloudflare_dns_renewal.md#_15-5-test-failover-and-recovery)在这里使用 `+%Y%m%d-%H%M%S`，把本地年、月、日、时、分、秒写入备份文件名。[第 3 章的 `install -m`](./03_cert.md#_3-5-prepare-cert-directory)会将测试通过的文件复制过去，并设置权限模式为 `0644`。验证后，直接运行 `systemctl enable` 将服务设置为开机启动。可对照[第 3 章中 `--now` 的用法](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)。

开机配置检查通过后，取消定时器，并确认刚测试的规则表仍然生效：

```bash
sudo systemctl stop vps-input-rollback.timer &&
sudo nft list table inet vps_input
```

对定时器执行 `systemctl stop` 会取消尚未触发的回滚。通过 nftables 检查确认规则表仍处于加载状态。

如果定时器到期并删除了规则表，请在重试前恢复原有的开机配置和开机启动状态。如果原先没有配置文件，请移除测试用的开机配置。重启前，先检查防火墙和连接状态。

计划重启时，保持服务商控制台可用，再运行 `sudo systemctl reboot` 重启整台 VPS。重新连接后，用 `systemctl is-active nftables.service` 和 `sudo nft list table inet vps_input` 分别检查服务和规则表，再复测访问及各项服务。今后修改规则时，可先验证再加载文件，或重新加载正在运行的服务。在 Debian 12 上，停止或重启此服务可能会清空整个规则集。[原子替换规则](https://wiki.nftables.org/wiki-nftables/index.php/Atomic_rule_replacement) · [Debian 服务定义](https://sources.debian.org/src/nftables/1.0.6-2%2Bdeb12u2/debian/nftables.service)

## 16.4 启用 Debian 自动安全更新 {#_16-4-enable-automatic-debian-security-updates}

明确指定 Debian 安全更新源，并保留手动重启。如果已经有本地的 unattended-upgrades 策略，请先协调两套设置。和上面的防火墙示例一样，带引号的 heredoc 会原样保留发行版代号宏，由读取文件的程序来展开。

```bash
sudo tee /etc/apt/apt.conf.d/52-vps-security-updates >/dev/null <<'APT'
#clear Unattended-Upgrade::Allowed-Origins;
#clear Unattended-Upgrade::Origins-Pattern;
Unattended-Upgrade::Origins-Pattern {
    "origin=Debian,codename=${distro_codename}-security,label=Debian-Security";
};
Unattended-Upgrade::Automatic-Reboot "false";
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT
sudo apt install unattended-upgrades &&
sudo unattended-upgrade --dry-run --verbose
```

`#clear` 会清除先前的更新源列表，再由新规则选中 Debian 安全更新仓库。两项 APT 定时设置的间隔都是一天。将 `Automatic-Reboot` 设为 `false` 后，重启由管理员安排。`unattended-upgrade --dry-run` 模拟软件包升级，`--verbose` 显示更多细节。[Debian APT 配置语法](https://manpages.debian.org/bookworm/apt/apt.conf.5.en.html)

在 Debian 12 上，请在模拟运行的输出中查找 `Allowed origins are: origin=Debian,codename=bookworm-security,label=Debian-Security`。如果系统已经是最新状态，可能没有可升级的软件包。确认更新策略无误后，启用并检查两个定时器：

```bash
sudo systemctl enable --now apt-daily.timer apt-daily-upgrade.timer &&
systemctl list-timers --all apt-daily.timer apt-daily-upgrade.timer --no-pager
```

这里沿用[第 3 章的服务启用选项](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)和第 16.3 节的 `list-timers` 检查。与[第 5 章的日志命令](./05_xray.md#_5-3-validate-and-restart)一样，`--no-pager` 会将输出直接打印到终端。

定时任务运行后，请在 `/var/log/unattended-upgrades/unattended-upgrades.log` 中查看结果。定时器处于活动状态，仍需检查升级策略和实际运行结果。关注内核更新并自行安排重启。继续留意其他 APT 更新，以及通过 APT 以外方式安装的软件，例如使用上游脚本安装的 Xray。[Debian unattended-upgrade 手册](https://manpages.debian.org/bookworm/unattended-upgrades/unattended-upgrade.8.en.html)

## 16.5 维护后验证 {#_16-5-verify-after-maintenance}

- **SSH**。使用 `ssh -p YOUR_SSH_PORT YOUR_ADMIN_USER@YOUR_SERVER_IP` 开启新会话，确认 `sudo -v` 能成功执行。[新会话 SSH 登录和 sudo 检查](./13_ssh_key_login.md#_13-3-test-key-login-before-disabling-passwords)
- **博客源站**。运行 `sudo nginx -t`，再通过 HTTPS 直连源站，使用每个对外提供服务的地址族测试首页和一个无扩展名 URL。如果升级 nginx 软件包后首页变了，请检查博客的 `index` 指令是否选择 `index.html`。确认公开博客可以访问，负载均衡器的健康检查也正常。[nginx 配置检查](./02_nginx.md#_2-3-add-a-server-block-for-your-domain) · [HTTPS 直连检查](./14_second_vitepress_origin.md#_14-4-enable-https-and-verify-it-directly) · [负载均衡器健康检查](./15_cloudflare_dns_renewal.md#_15-5-test-failover-and-recovery)
- **Xray**。使用 `systemctl is-active xray` 检查服务，并用已有的客户端重新连接该服务器。[Xray 服务检查](./05_xray.md#_5-3-validate-and-restart)
- **重启后**。用 `uname -r` 确认已运行计划使用的内核，查看生效的防火墙和相关服务，再重复外部连接测试。记录服务器角色、版本以及实际通过的检查。[内核版本检查](./07_bbr.md#_7-1-check-the-running-kernel)

我们在每台 VPS 加载防火墙后，确认了新的 SSH 会话，以及各自适用的 HTTPS 或 Xray 连接。仅运行代理的 VPS 也通过了重启后的防火墙检查。在两台博客源站上，我们通过模拟运行检查了自动安全更新策略，并确认两个 APT 定时器都已安排运行。
