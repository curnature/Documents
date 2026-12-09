## 1.1 创建非 root 用户 {#_1-1-create-a-non-root-user}

在服务商控制台以 `root` 登录，创建管理员账户并将其加入 Debian 的 `sudo` 组。这里使用 `siteadmin` 作为示例。`adduser` 提示时，为账户设置密码。如果软件包列表过旧，先按照[首次登录指南](./index.md#_0-2-first-login-and-system-update)刷新。

```bash
apt install sudo
adduser siteadmin
usermod -aG sudo siteadmin
su - siteadmin
sudo whoami
```

`apt install sudo` 安装 `sudo` 软件包。`adduser` 创建指定账户及其主目录。在 `usermod -aG sudo siteadmin` 中，`-G sudo` 指定附加组，`-a` 将新组追加到现有组列表中。`su - siteadmin` 以 `siteadmin` 身份启动登录 shell，并加载该账户通常使用的环境。`whoami` 显示当前的有效用户，因此 `sudo whoami` 可以检查该账户能否以 root 身份运行命令。[Debian adduser 手册](https://manpages.debian.org/bookworm/adduser/adduser.8.en.html) · [usermod 手册](https://manpages.debian.org/bookworm/passwd/usermod.8.en.html) · [su 手册](https://manpages.debian.org/bookworm/util-linux/su.1.en.html)

如果 `sudo` 提示输入密码，请输入新账户的密码。预期输出为 `root`。接下来添加 SSH 密钥，并从另一个终端测试登录。[第 13 章的 SSH 密钥登录步骤](./13_ssh_key_login.md)

## 1.2 更换 SSH 登录端口 {#_1-2-switch-ssh-login-port}

保留服务商控制台和当前可用的 SSH 会话。本节假定监听端口由 Debian 的 `ssh.service` 管理。先检查现有配置和正在监听的端口。

```bash
sudo /usr/sbin/sshd -T | grep '^port '
sudo ss -lntp | grep sshd
```

`sshd -T` 根据磁盘上的配置文件打印生效后的 SSH 服务端设置。管道符 `|` 把输出交给 `grep`，只保留匹配的行。在 `'^port '` 中，`^` 匹配行首，末尾的空格用于选出 `port` 设置。`ss` 检查当前的套接字。组合选项中，`-l` 只显示监听套接字，`-n` 以数字显示地址和端口，`-t` 只显示 TCP，`-p` 显示所属进程。这里的 `grep sshd` 只保留 SSH 守护进程所在的行。[Debian sshd 手册](https://manpages.debian.org/bookworm/openssh-server/sshd.8.en.html) · [ss 手册](https://manpages.debian.org/bookworm/iproute2/ss.8.en.html) · [grep 手册](https://manpages.debian.org/bookworm/grep/grep.1.en.html)

选择一个空闲的 TCP 端口，在服务商防火墙和主机防火墙中放行。测试期间继续放行当前端口。[第 16 章的防火墙设置](./16_audit_and_harden.md#_16-3-add-a-host-firewall-with-timed-rollback)

编辑 `/etc/ssh/sshd_config` 或现有的监听配置片段中的全局设置。保留当前端口，并另加一行 `Port` 指定新端口。如果旧配置隐式使用默认端口，这时也要把该端口写出来。将下面两个占位符都替换为数字。如果 `ListenAddress` 写明了端口，也要让它覆盖新端口。[Debian OpenSSH 服务端配置](https://manpages.debian.org/bookworm/openssh-server/sshd_config.5.en.html#Port)

```text
Port CURRENT_SSH_PORT
Port YOUR_SSH_PORT
```

验证配置、重新加载服务，再确认守护进程同时监听两个端口。

```bash
sudo /usr/sbin/sshd -t && sudo systemctl reload ssh
sudo ss -lntp | grep sshd
```

`sshd -t` 检查配置语法和主机密钥。检查通过后，`systemctl reload ssh` 让正在运行的 `ssh` 服务重新读取配置。最后再检查监听状态，确认变更已生效。[Debian systemctl 手册](https://manpages.debian.org/bookworm/systemd/systemctl.1.en.html)

使用新端口打开一个新会话，然后运行 `sudo -v`。这会验证你的 sudo 凭据，无需启动其他命令。连接方式见[第 13 章](./13_ssh_key_login.md#_13-3-test-key-login-before-disabling-passwords)。更新使用该端口的客户端和部署工作流设置，再逐一测试。确认都能连接后，移除旧监听配置，重新验证并加载 SSH 服务，最后从两层防火墙中移除旧端口的放行规则。[Debian sudo 手册](https://manpages.debian.org/bookworm/sudo/sudo.8.en.html)

## 1.3 禁止 root 登录 {#_1-3-disable-root-login}

确认管理员能从新会话登录且 `sudo` 正常后，按[第 13 章的 SSH 加固步骤](./13_ssh_key_login.md#_13-4-disable-ssh-passwords-and-test-again)设置 `PermitRootLogin no`。该设置禁止以 `root` 身份通过 SSH 登录。再次测试管理员登录，成功后再关闭服务商控制台。
