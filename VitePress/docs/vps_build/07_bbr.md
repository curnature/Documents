# 7. Enable and verify TCP BBR

BBR is a TCP congestion-control algorithm. Check which algorithms the running Debian kernel offers before changing settings. Use [Chapter 16](./16_audit_and_harden.md) to audit or update the kernel.

## 7.1 Check the running kernel

```bash
uname -r
sudo /usr/sbin/sysctl net.ipv4.tcp_available_congestion_control
sudo /usr/sbin/sysctl net.ipv4.tcp_congestion_control net.core.default_qdisc
```

If `/usr/sbin/sysctl` is missing, install the Debian `procps` package. Note the current algorithm and queue discipline so you can restore them. If BBR is missing from the available list, try loading the module and check again:

```bash
sudo modprobe tcp_bbr
sudo /usr/sbin/sysctl net.ipv4.tcp_available_congestion_control
```

Proceed if `bbr` appears. If the module is missing or the provider's virtualization prevents modifying these settings, check the kernel and provider support before continuing.

## 7.2 Apply and persist BBR

Create `/etc/sysctl.d/90-bbr.conf` with these settings. This example uses the `fq` queue discipline with BBR:

```text
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
```

If you had to load `tcp_bbr` manually, add a line containing `tcp_bbr` to `/etc/modules-load.d/tcp-bbr.conf` so systemd loads it at boot. Apply the sysctl file and check the effective defaults:

```bash
sudo /usr/sbin/sysctl -p /etc/sysctl.d/90-bbr.conf
sudo /usr/sbin/sysctl net.core.default_qdisc net.ipv4.tcp_congestion_control
```

Expect `fq` and `bbr`. Check the effective defaults again after the next planned reboot. The queue discipline setting is a default for new queues. Use `tc qdisc show` to inspect queues already attached to interfaces. To revert, remove the settings you added, restore the values recorded in section 7.1 with `sysctl -w`, and remove the module-load entry if you added it. [Linux kernel TCP sysctl reference](https://docs.kernel.org/networking/ip-sysctl.html) · [Debian sysctl.d reference](https://manpages.debian.org/bookworm/systemd/sysctl.d.5.en.html)
