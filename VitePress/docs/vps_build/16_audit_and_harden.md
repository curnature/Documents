# 16. Audit and harden your VPS

Use this chapter on one VPS at a time. Keep the provider console and an existing SSH session open during access changes. Before maintenance on the primary blog origin, confirm the standby can serve the site as described in [Chapter 15](./15_cloudflare_dns_renewal.md). Test each server before moving on to the next.

## 16.1 Check what is running and exposed

Run these commands in a **Debian SSH session**. Package version lookups may report that a package is absent. For example, a proxy-only server may have no nginx package.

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

Check that the refresh succeeded and that APT policy lists a `bookworm-security` source. Compare installed and candidate **Debian package revisions** against the [Debian Security Tracker](https://security-tracker.debian.org/tracker/) and [LTS advisories](https://www.debian.org/lts/security/). Debian backports security fixes, so an upstream version number alone cannot tell you whether a Debian package contains a fix.

Find the installed kernel metapackage in the `linux-image*` output and check its installed and candidate versions with `apt-cache policy YOUR_KERNEL_METAPACKAGE`. Cloud images and different architectures can use different names. The metapackage tracks new kernel images as the versioned image package name changes. If you see only versioned images, confirm which metapackage your provider image expects before adding one. Compare the running release from `uname -r` with the installed images. If the replacement image is installed and the old release is still running, schedule a reboot. Use `uname -v` and the package revision when comparing builds with the same release string.

### Verify SSH access and listeners

Check SSH syntax and the effective settings before considering changes. Substitute the actual admin user, client IP and hostname, server-side destination IP, and SSH port when running the account-specific check.

```bash
sudo /usr/sbin/sshd -t
sudo /usr/sbin/sshd -T |
  grep -E '^(port|permitrootlogin|pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|authenticationmethods|hostbasedauthentication|gssapiauthentication) '

sudo /usr/sbin/sshd -T -C 'user=YOUR_ADMIN_USER,addr=YOUR_CLIENT_IP,host=YOUR_CLIENT_HOST,laddr=YOUR_SERVER_IP,lport=YOUR_SSH_PORT' |
  grep -E '^(permitrootlogin|pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|authenticationmethods|hostbasedauthentication|gssapiauthentication) '
```

Repeat the second check for any deployment account and its connection parameters if you use `Match` rules. For a key-only baseline, check that public-key authentication is enabled and direct root login, password, keyboard-interactive, host-based, and GSSAPI authentication are disabled. `AuthenticationMethods any` means any enabled method can satisfy the login. If you already require an interactive second factor, check it using the policy for that account. Follow [Chapter 13](./13_ssh_key_login.md) to test key access and sudo from a fresh session before tightening SSH.

Check IPv4 and IPv6 separately:

```bash
sudo ss -4 -lntup
sudo ss -6 -lntup
sudo nft list ruleset
```

An IPv6 wildcard socket may also accept IPv4 connections. Compare wildcard and interface binds with the host firewall and the provider's ingress rules for both address families. Loopback listeners stay local, and a wildcard bind by itself does not establish internet reachability. A high UDP port owned by a process may be an outbound socket. Verify the intended service and traffic before adding an inbound rule. If the `nft` command is missing or the ruleset is empty, check for a legacy firewall and provider filtering in use.

## 16.2 Update Debian and Xray one server at a time

1. Save a recoverable backup using [Chapter 10](./10_snapshot.md). For Xray, include the current binary version, configuration, routing data, and systemd unit and overrides. Keep the backup private.
2. On the selected server, review and apply Debian upgrades with `sudo apt upgrade`. If a package is held or kept back, inspect the hold and use `sudo apt-get -s dist-upgrade` to see the proposed additions and removals before deciding how to proceed. Schedule a reboot if a new kernel needs to take effect. Test the services in [section 16.5](#_16-5-verify-after-maintenance) after the change.
3. On a server running Xray, check the installed version with `xray version` or the full binary path from [Chapter 5](./05_xray.md). Update via the same installation channel. For installations from the official XTLS installer, review the chosen [Xray release](https://github.com/XTLS/Xray-core/releases) and the [installer's version and service options](https://github.com/XTLS/Xray-install#other-options). Preserve the service user, configuration paths, and systemd overrides.

The XTLS installer can update the binary while keeping the current unit and deferring the restart. With a local copy of the official installer, use `sudo bash install-release.sh install --version YOUR_XRAY_RELEASE --no-update-service --manually-restart-later`. Add `--without-geodata` if you are deliberately retaining existing GeoIP and GeoSite files. Check the age of those files separately if your routing rules use them.

If your service uses the account and paths from Chapter 5, test the new binary under the same account and restart once the test passes:

```bash
sudo -u xray /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json &&
sudo systemctl restart xray &&
systemctl is-active xray
```

Confirm the running version in the service log and test an existing client connection before updating another node.

## 16.3 Add a host firewall with timed rollback

These examples assume there is no active host firewall ruleset to integrate. If a firewall is already managed on the VPS, apply the same allowlist through that manager. Keep the provider's SSH rule in place until you have tested a new connection.

| Server role | Inbound TCP ports to allow |
| --- | --- |
| Primary or standby blog origin | The actual SSH port, 80 if the origin serves HTTP or uses HTTP validation, and 443 for HTTPS |
| Proxy-only VPS | The actual SSH port and the configured service port, for example 443 |

Install the Debian `nftables` package if needed and verify that the ruleset is empty before using the example.

```bash
sudo apt install nftables
sudo nft list ruleset
systemctl is-enabled nftables.service
```

Record whether the service was enabled at boot so you can restore that setting if needed.

In the following blog-origin example, replace `<YOUR_SSH_PORT>`, including the brackets, with the numeric SSH port you just verified. For a proxy-only server use `{ $ssh_port, 443 }` and replace `443` if the service uses another port. Remove `80` on a blog origin that does not need it. The loopback rule covers local backends. The DHCP rules allow replies to a DHCP client if the image uses DHCP.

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

Use this table name only if it was absent before the rollout. If validation succeeds, arm a 15-minute rollback. The file replaces rules in this table in one operation. systemd releases the temporary timer and service after they run so you can reuse their names on a retry.

```bash
sudo systemd-run --unit=vps-input-rollback --on-active=15min --collect \
  --timer-property=AccuracySec=1s --timer-property=RemainAfterElapse=no \
  /usr/sbin/nft delete table inet vps_input &&
sudo systemctl is-active vps-input-rollback.timer &&
sudo systemctl list-timers --all vps-input-rollback.timer
```

Look for a future time under `NEXT`. With the rollback armed, load the test file:

```bash
test "$(systemctl show --property=SubState --value vps-input-rollback.timer)" = waiting &&
sudo nft -f /root/vps-input.nft
```

Run the applicable checks in [section 16.5](#_16-5-verify-after-maintenance) from a separate client while the timer is armed. The original SSH session can still work through connection tracking even if new SSH connections are blocked. If a check fails, leave the timer armed and use the provider console if needed. After it expires, verify that the test table is gone and that connectivity returned before amending and repeating the test.

If the checks pass, confirm the timer still has time left. If this was a stock or unused `/etc/nftables.conf`, back it up and install the tested file as the boot configuration. Check any custom boot rules before replacing that file. Keep the timer armed through this step and wait to reboot until after canceling it.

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

After persistence checks pass, cancel the timer and confirm the tested table is still active:

```bash
sudo systemctl stop vps-input-rollback.timer &&
sudo nft list table inet vps_input
```

If the timer expired and removed the table, restore the previous boot configuration and boot enablement before retrying. If the previous file was absent, remove the test boot configuration. Verify the firewall and connectivity before rebooting.

When the server is ready for its planned reboot, run `sudo systemctl reboot` with the provider console available. After reconnecting, verify `systemctl is-active nftables.service` and `sudo nft list table inet vps_input`, then retest access and services. For later edits, validate and load the file, or reload the active service. On Debian 12, stopping or restarting the service can flush the whole ruleset. [Atomic rule replacement](https://wiki.nftables.org/wiki-nftables/index.php/Atomic_rule_replacement) · [Debian service definition](https://sources.debian.org/src/nftables/1.0.6-2%2Bdeb12u2/debian/nftables.service)

## 16.4 Enable automatic Debian security updates

Set an explicit Debian security origin and manual reboot policy. If you already have a local unattended-upgrades policy, reconcile it with these settings first. The quoted heredoc leaves the codename macro for unattended-upgrades to expand.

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

In the dry run, look for `Allowed origins are: origin=Debian,codename=bookworm-security,label=Debian-Security` on Debian 12. A current host may have no packages to upgrade. Once the policy checks out, enable and inspect the two timers:

```bash
sudo systemctl enable --now apt-daily.timer apt-daily-upgrade.timer &&
systemctl list-timers --all apt-daily.timer apt-daily-upgrade.timer --no-pager
```

After a scheduled run, check `/var/log/unattended-upgrades/unattended-upgrades.log` for the result. Active timers alone do not prove that upgrades are configured or succeeding. Monitor kernel updates and schedule reboots yourself. Continue to review other APT updates and software installed outside APT, such as Xray installed with the upstream script. [Debian unattended-upgrade manual](https://manpages.debian.org/bookworm/unattended-upgrades/unattended-upgrade.8.en.html)

## 16.5 Verify after maintenance

- **SSH**. Open a new SSH session from your normal client with `ssh -p YOUR_SSH_PORT YOUR_ADMIN_USER@YOUR_SERVER_IP`. Confirm `sudo -v` works from that session.
- **Blog origin**. Check nginx with `sudo nginx -t` and follow the [direct HTTPS check in Chapter 14](./14_second_vitepress_origin.md#_14-4-enable-https-and-verify-it-directly). Repeat for the homepage and a clean URL using each address family you serve. If the homepage changed after an nginx package upgrade, check that the blog's `index` directive selects `index.html`. Verify the public blog and load balancer health as described in [Chapter 15](./15_cloudflare_dns_renewal.md).
- **Xray**. Check `systemctl is-active xray` on servers that run it and reconnect using an existing client for that server.
- **After reboot**. Confirm the intended kernel with `uname -r`, check the active firewall and relevant services, then repeat the external checks. Record the host role, versions, and checks that actually passed.

We confirmed fresh SSH and the applicable HTTPS or Xray connections after loading the firewall on each VPS. The proxy-only VPS also passed the post-reboot firewall check. On the two blog origins, we checked the automatic security-update policy with a dry run and confirmed both APT timers were scheduled.
