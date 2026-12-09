# 13. 设置 SSH 密钥登录 {#_13-set-up-ssh-key-login}

本章介绍如何从 Windows 11 或 Linux 以非 root 管理员身份登录 Debian VPS。先把公钥放到 VPS 上，再从你的电脑用配套的私钥测试登录，最后关闭 SSH 密码登录。

## 13.1 准备非 root 登录 {#_13-1-prepare-a-non-root-login}

- 准备好服务器地址、当前 SSH 端口和具有 `sudo` 权限的非 root 账户。示例使用 `siteadmin`、`YOUR_SERVER_IP` 和 `YOUR_SSH_PORT`，请替换为自己 VPS 的用户名、地址和端口。检查服务商防火墙以及已启用的 Debian 防火墙是否放行当前的 SSH 端口。[创建管理员账户](./01_users.md#_1-1-create-a-non-root-user) · [检查防火墙](./index.md#_0-5-firewall-provider-rule-check)
- 打开 VPS 服务商的浏览器控制台或恢复控制台。修改配置后，确认一个新会话可以登录，再关闭控制台和已有的 SSH 会话。
- 一对 SSH 密钥有两个文件。把 `.pub` 文件中的公钥放到服务器账户的 `authorized_keys` 中。没有扩展名的私钥留在生成它的电脑上，私钥口令用于在这台电脑上解锁文件。运行 `sudo` 时，仍然使用 Debian 账户密码。

GitHub Actions 使用独立的部署账户及其专用密钥。[设置部署账户](./14_second_vitepress_origin.md#_14-5-restrict-the-deployment-account-and-pin-the-host-key)

## 13.2 在 Windows 或 Linux 生成 SSH 密钥并安装公钥 {#_13-2-make-an-ssh-key-in-windows-linux-and-install-its-public-half}

根据你的电脑选择对应的步骤。如果需要同时从 Windows 和 Linux 登录，请分别在两台电脑上生成密钥，将两行公钥都装到 VPS 上。给每把密钥加上容易辨认的注释，便于日后单独撤销某台电脑的访问权限。

### Windows PowerShell {#windows-powershell}

以普通 Windows 用户身份打开 PowerShell，运行 `Get-Command ssh, ssh-keygen`，检查 PowerShell 是否能找到这两条命令。如果缺少其中一条，请从 Windows 的**可选功能（Optional features）**安装 **OpenSSH 客户端（OpenSSH Client）**，然后重新打开 PowerShell。[Microsoft OpenSSH 密钥指南](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement)

```powershell
$AdminKey = Join-Path $env:USERPROFILE '.ssh\vps-admin-ed25519'
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $AdminKey) | Out-Null
ssh-keygen -t ed25519 -C 'Windows VPS admin' -f $AdminKey
```

`Join-Path` 将 Windows 用户文件夹路径（`$env:USERPROFILE`）和选定的密钥文件名拼接起来，将结果存入 `$AdminKey`。`Split-Path -Parent` 取出文件所在的目录。`New-Item -ItemType Directory` 创建这个目录，`-Force` 允许目录已存在，`| Out-Null` 隐藏通常会显示的输出。在 `ssh-keygen` 中，`-t ed25519` 选择密钥类型，`-C` 添加注释，`-f` 指定输出路径。[PowerShell 文件命令](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/new-item)

出现提示时为私钥设置口令。如果文件已存在，拒绝覆盖，再选择新的文件名，或者确认要复用原有的密钥对。将公钥整行复制到剪贴板，供下一节使用。

```powershell
Get-Content -Raw -LiteralPath "$AdminKey.pub" | Set-Clipboard
```

`Get-Content -Raw` 将文件读成一个字符串。`-LiteralPath` 按提供的路径读取文件，不把其中的字符当作通配符。`Set-Clipboard` 将公钥复制到剪贴板。[Microsoft Set-Clipboard 参考](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/set-clipboard)

### Linux 终端 {#linux-terminal}

在自己的电脑上打开终端，运行 `command -v ssh ssh-keygen`。它会显示 Shell 如何找到每条命令。如果缺少其中一条，请安装你的发行版提供的 OpenSSH 客户端。Debian 或 Ubuntu 上的软件包名称是 `openssh-client`。

```bash
mkdir -p -m 700 "$HOME/.ssh"
admin_key="$HOME/.ssh/vps-admin-ed25519"
ssh-keygen -t ed25519 -C 'Linux VPS admin' -f "$admin_key"
```

同[证书目录的示例](./03_cert.md#_3-5-prepare-cert-directory)一样，`mkdir -p` 允许目录已存在。`-m 700` 让新建的 `.ssh` 目录仅允许所有者读、写和进入。这里使用相同的[密钥生成选项](#windows-powershell)，将密钥对写入 Linux 的主目录 `$HOME` 下。

出现提示时为私钥设置口令。如果文件已存在，拒绝覆盖，再选择新的文件名，或者确认要复用原有的密钥对。显示公钥并复制整行，供下一节使用。[OpenSSH 密钥生成参考](https://manpages.debian.org/bookworm/openssh-client/ssh-keygen.1.en.html)

```bash
cat "$admin_key.pub"
```

`cat` 将公钥文件的内容打印到终端。

### 将公钥安装到 VPS {#install-the-public-key-on-the-vps}

在 **VPS 服务商控制台**中，用 `siteadmin` 登录，或运行 `sudo -iu siteadmin` 切换到该账户。`-i` 启动登录 Shell，`-u siteadmin` 指定目标账户。如果已在 root 提示符下，可按[第 1 章](./01_users.md#_1-1-create-a-non-root-user)的方法运行 `su - siteadmin`。创建文件前先运行 `whoami`，确认它显示预期的管理员用户名。

```bash
whoami
umask 077
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"
nano "$HOME/.ssh/authorized_keys"
```

[配置备份所用的权限掩码](./10_snapshot.md#_10-2-create-a-private-configuration-archive)也能保护新建的 SSH 文件。`touch` 在文件不存在时创建一个空的 `authorized_keys` 文件，文件已存在时则更新时间戳。显式指定的 `chmod` 权限也会应用到已有的文件或目录。目录使用 `700`，文件使用 [`600`](./03_cert.md#_3-5-prepare-cert-directory)。另起一行粘贴完整的 `ssh-ed25519 …` 公钥，保留已有条目。如果两台电脑都生成了密钥，每行放一把公钥。[在 nano 中保存文件](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)

```bash
stat -c '%U %a %n' "$HOME/.ssh" "$HOME/.ssh/authorized_keys"
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

使用 [`stat -c` 的格式说明](./03_cert.md#_3-8-restrict-permissions-again-crucial-for-security)检查所有者和权限。如果之前以 root 身份创建了目录，请在有权限的会话中更正所有权。对示例账户运行 `sudo chown siteadmin:siteadmin /home/siteadmin/.ssh /home/siteadmin/.ssh/authorized_keys`，然后重新检查权限。`user:group` 的写法见[服务文件所有权示例](./05_xray.md#_5-2-confirm-the-service-account-and-configuration-permissions)。`ssh-keygen -l` 显示 `-f` 所指定文件的指纹。记下服务器的 `SHA256:…` 指纹，下一步要用到它。[Debian OpenSSH 密钥参考](https://manpages.debian.org/bookworm/openssh-client/ssh-keygen.1.en.html)

## 13.3 先测试密钥登录，再禁用密码登录 {#_13-3-test-key-login-before-disabling-passwords}

在**你电脑上的新终端**中，运行对应操作系统的命令。如果选择了不同的密钥文件名，请一并修改路径。下面的命令使用公钥认证建立一个新连接，并请求使用服务器的 Ed25519 主机密钥，以便与服务商控制台显示的指纹作比较。

### 从 Windows PowerShell 测试 {#test-from-windows-powershell}

```powershell
$AdminUser = 'siteadmin'
$ServerIp = 'YOUR_SERVER_IP'
$SshPort = 'YOUR_SSH_PORT'
$AdminKey = Join-Path $env:USERPROFILE '.ssh\vps-admin-ed25519'
ssh -S none -p $SshPort -i $AdminKey -o IdentitiesOnly=yes -o HostKeyAlgorithms=ssh-ed25519 -o PreferredAuthentications=publickey "$AdminUser@$ServerIp"
```

### 从 Linux 终端测试 {#test-from-a-linux-terminal}

```bash
admin_user=siteadmin
server_ip=YOUR_SERVER_IP
ssh_port=YOUR_SSH_PORT
admin_key="$HOME/.ssh/vps-admin-ed25519"
ssh -S none -p "$ssh_port" -i "$admin_key" -o IdentitiesOnly=yes \
  -o HostKeyAlgorithms=ssh-ed25519 -o PreferredAuthentications=publickey \
  "$admin_user@$server_ip"
```

两种系统上的选项相同。`-S none` 防止复用已有的共享 SSH 连接。`-p` 指定服务器端口，`-i` 指定私钥文件。每个 `-o` 都传入一项 SSH 客户端设置。`IdentitiesOnly=yes` 将认证限制在已配置的身份上，`HostKeyAlgorithms=ssh-ed25519` 请求使用服务器的 Ed25519 主机密钥，`PreferredAuthentications=publickey` 指定本次测试使用公钥认证。`user@address` 指明要登录的服务器账户和要连接的主机。[OpenSSH 客户端参考](https://manpages.debian.org/bookworm/openssh-client/ssh.1.en.html) · [SSH 客户端设置](https://manpages.debian.org/bookworm/openssh-client/ssh_config.5.en.html)

首次连接出现提示时，将显示的指纹与服务商控制台中的指纹作比较，确认一致后再接受。如果 SSH 提示输入私钥口令，就输入在电脑上生成私钥时设置的口令。连上后按[第 1 章](./01_users.md#_1-2-switch-ssh-login-port)的方法运行 `whoami` 和 `sudo -v`，确认登录的是管理员账户，而且 `sudo` 可以使用。如果 `sudo` 提示输入密码，请输入 Debian 账户密码。每台计划用来登录的电脑都要测试一次。

在 VPS 会话中查看 SSH 日志，确认实际使用的认证方式。在刚才登录的时段，查找管理员账户对应的 `Accepted publickey` 记录。

```bash
sudo journalctl -u ssh.service --since '5 minutes ago' --no-pager | grep -F 'Accepted publickey'
```

对 SSH 服务使用[第 5 章介绍的日志过滤选项](./05_xray.md#_5-3-validate-and-restart)。`--since '5 minutes ago'` 将日志范围限制在最近一次登录附近。`grep -F` 只保留包含字面文本 `Accepted publickey` 的行。[Debian journalctl 手册](https://manpages.debian.org/bookworm/systemd/journalctl.1.en.html)

### 在 Windows 上使用 MobaXterm {#mobaxterm-on-windows}

PowerShell 测试通过后，也可以在 MobaXterm 中使用同一把密钥。打开 **Session（会话）→ SSH**，填写 **Remote host（远程主机）**和 **Port（端口）**，并选中 **Specify username（指定用户名）**。在 **Advanced SSH settings（高级 SSH 设置）**中启用 **Use private key（使用私钥）**，选择在 PowerShell 中创建的、没有扩展名的私钥文件。打开会话，出现提示时验证主机指纹，并运行 `whoami` 和 `sudo -v`。如果提示中的主机密钥类型不同，请先在服务商控制台中查出对应类型的指纹，再决定是否接受。[MobaXterm SSH 设置](https://mobaxterm.mobatek.net/documentation.html)

## 13.4 禁用 SSH 密码登录后再次测试 {#_13-4-disable-ssh-passwords-and-test-again}

密钥登录和 `sudo` 检查成功后，在**已验证的 VPS SSH 会话**中运行 `sudo nano /etc/ssh/sshd_config.d/00-key-only.conf`，打开 Debian 的 SSH 配置片段。如果文件已存在，先备份原有内容。下列设置在全局生效。应用前，确认其他需要交互式登录的用户也有可用的密钥。如果 VPS 已通过键盘交互方式实施多因素认证，请保留原有策略，并据此调整此步骤。

```text
PubkeyAuthentication yes
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
```

`PubkeyAuthentication yes` 允许公钥登录。`PasswordAuthentication no` 关闭普通的 SSH 密码认证提示，`KbdInteractiveAuthentication no` 关闭挑战应答式提示。`PermitRootLogin no` 是[第 1 章介绍的 root 登录限制](./01_users.md#_1-3-disable-root-login)。

保存文件，然后检查语法和实际生效的设置，再重载 SSH。

```bash
sudo /usr/sbin/sshd -t
sudo /usr/sbin/sshd -T | grep -E '^(pubkeyauthentication|permitrootlogin|passwordauthentication|kbdinteractiveauthentication) '
```

这里使用[第 1 章介绍的 SSH 服务端检查命令](./01_users.md#_1-2-switch-ssh-login-port)。`grep -E` 启用扩展正则表达式，用括号和 `|` 匹配行首四个设置名中的任意一个。确认对应的值与配置片段一致。Debian 通常在主配置文件开头加载配置片段，并采用第一个适用的值。如果检查失败，请先修正配置。如果值与预期不同，请检查 `Include` 指令和更早加载的配置片段。如果设置中包含 `Match` 规则，请给 `sshd -T` 加上 `-C`，传入用户名、客户端地址等相关连接信息。[Debian SSH 配置参考](https://manpages.debian.org/bookworm/openssh-server/sshd_config.5.en.html) · [检查特定连接的设置](https://manpages.debian.org/bookworm/openssh-server/sshd.8.en.html)

检查通过后，运行 `sudo systemctl reload ssh`。在**另一个新终端**中，按[第 13.3 节](#_13-3-test-key-login-before-disabling-passwords)重新测试密钥登录和 `sudo -v`。如果你平时用 MobaXterm，也请新开一个 MobaXterm 会话测试。新会话的检查通过后，再关闭原会话和服务商控制台。如果无法通过 SSH 登录，请从服务商控制台撤销对配置片段的改动，用 `sshd -t` 验证配置后再次重载服务。

### 故障排查 {#troubleshooting}

| 现象 | 检查方法 |
| --- | --- |
| `Connection refused` 或超时 | 确认服务器地址和当前 SSH 端口。通过服务商控制台运行 `sudo systemctl status ssh`，查看服务状态和近期日志，再确认两个防火墙都开放该端口。 |
| `Permission denied (publickey)` | 检查 SSH 用户名、电脑上的私钥路径、对应用户 `authorized_keys` 中的公钥，以及文件权限。给客户端命令加上 `-v` 以查看详细输出，并在 VPS 上运行 `sudo journalctl -u ssh -n 30`。[日志选项](./05_xray.md#_5-3-validate-and-restart) |
| 客户端反复要求输入私钥口令 | 确认选中的是准备使用的私钥，输入生成该密钥时设置的口令。如果忘记了口令，请通过已有会话或服务商控制台授权一把新密钥。 |
| 主机指纹不同，或 SSH 报告主机密钥已变更 | 检查地址，并从可信的服务商控制台核对密钥。重装 VPS 后也要这样核对。确认新指纹后，再更新客户端保存的主机密钥。 |
| 可以登录，但 `sudo` 失败 | 在服务商控制台检查账户是否属于 `sudo` 组，修改分组后重新登录。`sudo` 提示输入的是 Debian 账户密码。 |
