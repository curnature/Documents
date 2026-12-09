# 7. 启用并验证 TCP BBR {#_7-enable-and-verify-tcp-bbr}

BBR 是一种 TCP 拥塞控制算法。更改设置前，先检查当前 Debian 内核提供了哪些算法。内核的审查和更新方法见[第 16 章](./16_audit_and_harden.md)。

## 7.1 检查正在运行的内核 {#_7-1-check-the-running-kernel}

`uname -r` 显示当前内核的发行版本。`sysctl` 在只收到设置名称时会读取对应的内核设置。这里查看可用的 TCP 拥塞控制算法、当前默认算法和默认队列规则。

```bash
uname -r
sudo /usr/sbin/sysctl net.ipv4.tcp_available_congestion_control
sudo /usr/sbin/sysctl net.ipv4.tcp_congestion_control net.core.default_qdisc
```

如果缺少 `/usr/sbin/sysctl`，请安装 Debian 的 `procps` 软件包。记下当前的算法和队列规则，以便需要时恢复。如果可用列表中没有 BBR，可以尝试加载模块后再检查。

```bash
sudo modprobe tcp_bbr
sudo /usr/sbin/sysctl net.ipv4.tcp_available_congestion_control
```

`modprobe tcp_bbr` 请求内核加载 BBR 模块及其依赖。看到 `bbr` 后即可继续。如果没有该模块，或者服务商的虚拟化环境不允许修改这些设置，请先确认内核和服务商是否支持。

## 7.2 应用设置并在重启后保留 {#_7-2-apply-and-persist-bbr}

创建 `/etc/sysctl.d/90-bbr.conf`，写入下面的设置。本例搭配使用 BBR 和 `fq` 队列规则。

```text
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
```

如果前面需要手动加载 `tcp_bbr`，请在 `/etc/modules-load.d/tcp-bbr.conf` 增加一行 `tcp_bbr`，让 systemd 在开机时加载模块。`sysctl -p` 从指定文件加载设置。第二条命令读回设置值。[Debian 模块加载配置](https://manpages.debian.org/bookworm/systemd/modules-load.d.5.en.html)

```bash
sudo /usr/sbin/sysctl -p /etc/sysctl.d/90-bbr.conf
sudo /usr/sbin/sysctl net.core.default_qdisc net.ipv4.tcp_congestion_control
```

预期看到 `fq` 和 `bbr`。在下一次计划重启后，再检查生效的默认值。队列规则设置只为新队列提供默认值。Linux 流量控制工具 `tc` 的 `qdisc show` 会列出各接口已使用的队列规则。如果要恢复旧设置，请移除添加的配置，并用 `sysctl -w` 和 `key=value` 参数在运行时写回已记录的值。如果添加过开机加载模块的配置，也要移除该条目。[Linux 内核 TCP sysctl 参考](https://docs.kernel.org/networking/ip-sysctl.html) · [Debian sysctl.d 参考](https://manpages.debian.org/bookworm/systemd/sysctl.d.5.en.html)
