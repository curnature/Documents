# 5. 安装 Xray 并检查服务 {#_5-install-xray-and-check-the-service}

在拥有 sudo 权限的 Debian SSH 会话中操作。本章介绍如何在新的 VPS 上安装 systemd 服务。如果已经安装，请参考[第 16 章](./16_audit_and_harden.md)的维护流程。

## 5.1 从官方来源安装 {#_5-1-install-from-the-official-source}

如有需要，先用 APT 安装 `curl` 和 `ca-certificates`。下载 [XTLS 官方安装脚本](https://github.com/XTLS/Xray-install)，查看脚本内容后再运行。

```bash
curl -fL -o xray-install.sh https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh
```

这里使用[第 3 章的安装脚本下载选项](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)，下载进度和错误都会显示，脚本保存为本地文件 `xray-install.sh`。

```bash
sudo bash xray-install.sh install
/usr/local/bin/xray version
```

`bash xray-install.sh install` 运行下载的脚本，并调用其 `install` 操作。Xray 的 `version` 子命令显示已安装的程序版本。

默认的单文件安装方式会将可执行文件放在 `/usr/local/bin/xray`，配置文件放在 `/usr/local/etc/xray/config.json`，可选路由数据放在 `/usr/local/share/xray/`。如果安装时使用了其他路径或一个配置目录，请查看对应的 systemd 单元。

## 5.2 检查服务账户和配置权限 {#_5-2-confirm-the-service-account-and-configuration-permissions}

当前安装脚本会创建专用的 `xray` 系统账户，并用它运行服务。检查实际生效的服务单元，包括本地的配置片段。

```bash
getent passwd xray
systemctl show xray -p User -p Group -p ExecStart -p DropInPaths
```

`getent passwd xray` 在系统账户数据库中查找服务账户。`systemctl show` 打印单元的有效属性。每个 `-p` 选择一个属性，这里包括启动命令以及补充该单元的配置片段。[systemctl 手册](https://manpages.debian.org/bookworm/systemd/systemctl.1.en.html)

使用单文件布局时，允许服务账户读取配置文件，并由管理员保留编辑权限。

```bash
sudo chown root:xray /usr/local/etc/xray /usr/local/etc/xray/config.json
sudo chmod 0750 /usr/local/etc/xray
sudo chmod 0640 /usr/local/etc/xray/config.json
sudo -u xray test -r /usr/local/etc/xray/config.json
```

`chown root:xray` 将所有者设为 root，所属组设为 `xray`。权限数字的含义见[第 3 章的文件权限](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step)。`0750` 允许服务所属组读取并进入目录，`0640` 允许该组读取文件。`sudo -u xray` 以服务账户身份运行检查。如果该账户能读文件，`test -r` 就会成功。

旧安装可能使用其他服务账户。迁移时，如果专用系统账户和组还不存在，请先创建。运行 `sudo systemctl edit xray` 打开单元配置片段的编辑器，在 `[Service]` 下设置 `User=xray` 和 `Group=xray`。切换服务账户前，检查它对所有配置中引用的文件都有合适的访问权限，包括证书路径、路由数据和需要写入的日志目录。对旧安装，按照[第 16 章](./16_audit_and_harden.md)备份，并逐台服务器操作。[systemd 执行设置](https://manpages.debian.org/bookworm/systemd/systemd.exec.5.en.html)

## 5.3 验证并重启 {#_5-3-validate-and-restart}

编辑后，以服务账户身份测试配置。Xray 的 `run -test` 检查配置后退出。`-config` 指定一个文件。如果服务单元用 `-confdir` 从目录加载多个文件，测试时也要使用同一个目录。[Xray 配置加载方式](https://github.com/XTLS/Xray-install#configuration-loading-modes-and-multiple-instances)

```bash
sudo -u xray /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json &&
  sudo systemctl restart xray &&
  systemctl is-active xray
```

`systemctl restart` 按照已保存的配置重新启动服务。使用[第 2 章的服务状态检查](./02_nginx.md#_2-1-install-nginx-and-verify-default-page)确认服务正在运行。

如果启动失败，运行 `sudo journalctl -u xray -n 50 --no-pager` 查找原因。`-u` 选择服务单元，`-n 50` 显示最近 50 条记录，`--no-pager` 将记录直接打印到终端。[第 6 章](./06_reality.md)的示例关闭访问日志，错误信息由系统日志记录。如果现有配置把日志写入指定文件，请检查 `log` 下的路径。公开笔记中请省略服务日志和私有配置。[Xray 日志文档](https://xtls.github.io/en/config/log.html)
