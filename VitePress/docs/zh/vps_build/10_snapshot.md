# 10. 备份和恢复 VPS 配置 {#_10-back-up-and-restore-vps-configuration}

在升级内核或进行可能中断访问的服务变更之前，如果服务商支持快照，先创建一份。需要比较配置文件或恢复某项服务时，可以使用单独的私有配置归档。把归档保存在网站根目录和 Git 工作树之外。

## 10.1 选择要备份的文件 {#_10-1-choose-what-to-save}

| 组件 | 要查找的文件 |
| --- | --- |
| nginx | `/etc/nginx/`、保存在其他位置的 TLS 私钥和证书，以及无法从版本控制重建的网站文件。 |
| Xray | 实际使用的配置目录、数据文件以及相关的 systemd 单元和补充配置。记录已安装的核心版本和对应二进制文件的获取方式，便于回滚版本。 |
| SSH 和防火墙 | 生效的 SSH 配置及其补充文件、所管理账号的授权公钥，以及当前生效的防火墙规则或持久化配置。只有需要恢复同一台主机的身份时，才备份 SSH 主机密钥。 |
| 证书续期 | 生产环境的 `acme.sh` 主目录、证书安装路径及计划任务。记录任务由 root 还是普通账号运行。 |
| 外部设置 | 单独记录服务商防火墙规则和 Cloudflare 源站设置，因为它们保存在 VPS 之外。令牌和私钥应放在受保护的存储位置。 |

以正在使用的服务配置中的路径为准。`sites-enabled` 下的文件通常是符号链接。如果网站配置存放在 `/etc/nginx/` 目录树内，备份整个目录就能同时保存链接及其目标。

## 10.2 创建私有配置归档 {#_10-2-create-a-private-configuration-archive}

在 VPS 的 root Bash 会话中运行以下命令。清单适用于按默认路径部署博客和 Xray 的 VPS。删除本机不存在的路径，并添加签发证书的账号所使用的生产 ACME 目录及 crontab、你管理的所有 `authorized_keys` 文件，以及恢复这台主机所需的其他文件。所有路径均相对于 `/`，开头不带斜杠。

```bash
(
  set -eu
  umask 077
  backup_dir="$(mktemp -d /root/vps-config.XXXXXXXX)"
  archive="$backup_dir/config.tar.gz"
  paths=(
    etc/nginx
    etc/ssh
    etc/nftables.conf
    etc/systemd/system/xray.service
    etc/systemd/system/xray.service.d
    usr/local/bin/xray
    usr/local/etc/xray
    usr/local/share/xray
  )
  tar --acls --xattrs -czf "$archive" -C / -- "${paths[@]}"
  tar -tzf "$archive" >/dev/null
  (cd "$backup_dir" && sha256sum config.tar.gz > config.tar.gz.sha256)
  printf 'Backup directory: %s\n' "$backup_dir"
)
```

这段命令会创建并检查归档，最后打印归档所在的目录。

- 括号内的命令在独立的 Bash 子 shell 中运行。`set -eu` 合并了两个选项：`-e` 在命令失败且未被处理时退出，`-u` 将使用未设置的变量视为错误。`umask 077` 使新建文件和目录不向所属组和其他用户授予权限。
- 在[第 3 章创建临时文件的命令](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step)中加上 `-d`，就会创建唯一的临时目录。`archive` 在目录路径后加上归档文件名，`paths=(...)` 保存待备份的路径列表。`"${paths[@]}"` 把列表中的各项分别作为独立参数传给 `tar`。
- 在 `tar -czf` 中，`-c` 创建归档，`-z` 使用 gzip 压缩，`-f` 接收归档文件名。`--acls` 和 `--xattrs` 分别保存访问控制列表和扩展属性。`-C /` 让 `tar` 从文件系统根目录查找所列路径。`--` 标志着选项结束。
- `tar -tzf` 中的 `-t` 列出 gzip 归档中的条目。`>/dev/null` 丢弃列表，错误消息仍会显示。`cd "$backup_dir"` 在内层括号中切换到备份目录。`sha256sum` 计算归档的校验和，`> config.tar.gz.sha256` 将结果保存在归档旁边。
- 最后一条 `printf` 使用[第 2 章的格式](./02_nginx.md#_2-2-basic-website-file-layout)输出备份目录。

确认命令成功完成后再使用归档。传输后可以用校验和验证文件。归档可能包含 TLS 私钥、Xray 凭据、DNS API 令牌和 SSH 主机密钥，应当像保护这些凭据一样保护归档。把加密副本保存在 VPS 之外的可信备份位置。[GNU tar：隐私与归档处理](https://www.gnu.org/software/tar/manual/tar.pdf#page=198)

将副本转移到服务器之外时，使用平时已验证的 SSH 连接，通过 SFTP 客户端或 OpenSSH 的 `scp` 传输文件。如果通过普通账号登录 SSH，可用 `sudo` 将临时归档副本和校验和文件放到由该账号拥有、权限为 `700` 的目录中。副本文件的权限应为 `600`。验证已传输的副本后，再删除用于传输的临时文件。沿用现有的 root SSH 登录和 SSH 端口策略。[OpenSSH scp 手册](https://man.openbsd.org/scp)

## 10.3 恢复所需文件 {#_10-3-restore-the-files-you-need}

1. 打开服务商控制台，或保留一个可用的直连 SSH 会话。如果这是博客源站，变更服务前先确认另一台源站可以正常提供网站。
2. 找到这台 VPS 已知可用的备份。检查保存的校验和，私下查看归档列表，再将文件解压到仅 root 可访问的空目录中检查。在 root Bash 会话中运行以下命令，并输入存放归档及其校验和文件的目录。

   ```bash
   (
     set -eu
     umask 077
     read -r -p 'Directory holding the backup: ' backup_dir
     test -n "$backup_dir"
     (cd "$backup_dir" && sha256sum -c config.tar.gz.sha256)
     tar -tzf "$backup_dir/config.tar.gz"
     stage="$(mktemp -d /root/vps-restore.XXXXXXXX)"
     tar --acls --xattrs --no-same-owner --no-same-permissions \
       -xzf "$backup_dir/config.tar.gz" -C "$stage"
     printf 'Restore staging directory: %s\n' "$stage"
   )
   ```

   这里沿用前面的私有 shell 设置及归档选项。`test -n` 检查输入的路径是否非空。`sha256sum -c` 将保存的校验和与当前归档的校验和比较。这次会显示条目列表，方便检查归档内容。在 `tar -xzf` 中，`-x` 将归档解压到 `-C` 指定的目录。`--no-same-owner` 让解压后的文件归执行解压的账号所有，`--no-same-permissions` 则用该账号的 `umask` 限制归档中记录的权限。这两项设置让你能先在临时目录检查，再逐个恢复文件。[Debian tar 手册](https://manpages.debian.org/bookworm/tar/tar.1.en.html)

3. 将备份文件与当前使用的文件进行比较。先保存即将替换的文件副本，再恢复所需文件并设置正确的所有权和权限，最后检查受影响的服务。可以参考 [nginx 配置检查](./04_https.md#_4-4-test-nginx-config-and-reload)、[SSH 配置检查和新会话登录测试](./13_ssh_key_login.md#_13-4-disable-ssh-passwords-and-test-again)或 [Xray 配置检查](./05_xray.md#_5-3-validate-and-restart)。
4. 重新加载或重启受影响的服务，检查实际运行情况。如果是网站源站，检查直连 HTTPS 和 Cloudflare 健康监控。确认原来的 ACME 账号仍能访问证书安装路径并运行重载钩子。配置另一台 VPS 时，应为它使用独立的 SSH 主机密钥和 Xray 节点凭据。[第 5 章：Xray 服务](./05_xray.md) · [第 13 章：SSH 登录](./13_ssh_key_login.md) · [第 15 章：证书续期](./15_cloudflare_dns_renewal.md)

配置归档适合只恢复所需的文件。VPS 无法启动时，使用服务商提供的快照或救援控制台恢复。
