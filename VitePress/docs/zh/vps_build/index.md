## 概览 {#overview}

这组笔记从一台 Debian 12 VPS 起步，逐步搭建 HTTPS 博客和 Xray 服务。示例使用 `curvature.blog`，以**主站**和**备用站**区分服务器角色，服务器地址、SSH 端口和凭据则用占位符表示。

- 从本页和[第 1 章](./01_users.md)开始，设置账户和 SSH 访问，并准备软件包。
- 使用 [nginx](./02_nginx.md)、[HTTPS](./04_https.md) 和 [VitePress 部署流程](./11_vitepress_deploy.md)搭建博客。
- 按[第 5 章](./05_xray.md)安装 Xray，再按[第 6 章](./06_reality.md)建立首次客户端连接。
- 按[第 14 章](./14_second_vitepress_origin.md)为博客新增备用源站。后续的安全更新和防火墙调整见[第 16 章](./16_audit_and_harden.md)。

Xray 的配置参考了 [Project X 指南](https://xtls.github.io/document/)。

## 如何阅读命令示例 {#how-to-read-the-commands}

- 使用每个示例上方指定的 Shell。大部分 Bash 命令在 Debian VPS 上执行，也有些在你自己的电脑上执行，正文会注明。PowerShell 命令在 Windows 的 PowerShell 中执行。
- 执行前，把 `YOUR_SERVER_IP` 之类的占位符替换为自己的值，并保留外层引号。在 Bash 中，行尾的 `\` 将下一行接到当前命令上。PowerShell 用行尾的反引号实现同样的效果。续行符要放在行的末尾。
- 命令名在最前面，后面是选项和文件名、主机名之类的参数。许多工具的选项区分大小写。`-p` 这样的短选项在不同命令中可能有不同的含义。
- `sudo` 以提升后的权限运行它后面的命令，通常以 `root` 身份执行。有时需要输入你自己账户的密码。如果已进入 root Shell，就按该环境下的命令示例操作，省略 `sudo`。

[Bash 手册](https://manpages.debian.org/bookworm/bash/bash.1.en.html) · [PowerShell 命令解析](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_parsing) · [Debian sudo 手册](https://manpages.debian.org/bookworm/sudo/sudo.8.en.html)

## 初始化与基本安全加固 {#provisioning-and-baseline-hardening}

先使用服务商控制台。设置从自己电脑登录的方式时，控制台可以作为恢复入口。

## 0.1 登录前的准备 {#_0-1-prepare-before-login}

找到 VPS 的地址、服务商提供的首次登录说明，以及浏览器控制台或恢复控制台。将登录凭据保存到密码管理器。在另开一个 SSH 会话并确认 `sudo` 可用之前，保持控制台开启。

如果这是博客的第一个源站，到[验证 nginx 域名解析](./02_nginx.md#_2-4-verify-domain-works-common-pitfall)时，再确认域名应解析到哪个地址。新增备用站时，按[第 14 章](./14_second_vitepress_origin.md)先直接测试备用站的地址，再调整公网流量的路由。

## 0.2 首次登录与系统更新 {#_0-2-first-login-and-system-update}

在服务商控制台中按说明登录。看到 `root` 提示符后，刷新软件包索引，并在确认前查看将要进行的升级。如果你已用管理员账户登录，请在两条命令前都加上 `sudo`。

```bash
apt update && apt upgrade
```

`apt update` 从已配置的软件源刷新 Debian 软件包索引。`apt upgrade` 根据该索引安装可用更新。Bash 中的 `&&` 表示前一条命令成功后，才执行后一条命令。[Debian APT 手册](https://manpages.debian.org/bookworm/apt/apt.8.en.html)

通过[第 16 章的软件包与内核检查](./16_audit_and_harden.md#_16-1-check-what-is-running-and-exposed)，确认新内核是否已安装并可在重启后使用。

## 0.3 创建非 root 管理员账户 {#_0-3-create-a-non-root-admin-user}

创建一个管理员账户，将它添加到 Debian 的 `sudo` 组，并通过 `sudo` 验证新账户的密码。[第 1 章的账户设置](./01_users.md#_1-1-create-a-non-root-user)

## 0.4 SSH 加固检查清单 {#_0-4-ssh-hardening-checklist}

安装 SSH 公钥，然后新开会话，确认只用密钥就能登录，再禁用 SSH 密码认证和 root 直接登录。两次测试时都保留原会话。[第 13 章的 SSH 密钥登录](./13_ssh_key_login.md)

如果选择自定义 SSH 端口，请单独测试这个改动，测试期间保留原端口。[第 1 章的 SSH 端口设置](./01_users.md#_1-2-switch-ssh-login-port)

## 0.5 检查防火墙与服务商规则 {#_0-5-firewall-provider-rule-check}

检查服务商防火墙和 Debian 主机防火墙。入站流量只开放当前会话使用的 SSH 端口和这台 VPS 上的服务所需的端口。[第 16 章带定时回滚的防火墙设置](./16_audit_and_harden.md#_16-3-add-a-host-firewall-with-timed-rollback)

## 0.6 遇到的常见问题与处理办法 {#_0-6-common-problems-we-encountered-and-fix}

- **SSH 拒绝连接或连接超时。** 在服务商控制台中检查监听情况和已开放的端口。如果能连到 SSH 服务但密钥被拒绝，请检查密钥路径、所有者和权限。[SSH 故障排查](./13_ssh_key_login.md#troubleshooting) · [监听与防火墙检查](./16_audit_and_harden.md#verify-ssh-access-and-listeners)
- **系统启动后仍在运行较旧的内核。** 将运行中的内核版本与已安装的内核镜像及内核元软件包作比较。[第 16 章的内核检查](./16_audit_and_harden.md#_16-1-check-what-is-running-and-exposed)
- **Shell 在搜索路径中找不到 `sysctl`。** 使用完整路径，或者安装提供该命令的 Debian 软件包。[第 7 章](./07_bbr.md)

## 0.7 本阶段的最终检查清单 {#_0-7-a-quick-final-checklist-for-this-stage}

- 新开的 SSH 会话可以用管理员密钥登录，且管理员可以运行 `sudo`。
- SSH 服务的生效配置已禁用 root 直接登录和密码登录。
- 已按第 16 章核对当前的软件包、运行中的内核和已开放的入站端口。
- 服务商控制台可用于恢复。
