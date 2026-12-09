## 1.1 Create a non-root user

From the provider console as `root`, create an administrator and add it to Debian's `sudo` group. The example uses `siteadmin`. Choose an account password when `adduser` prompts. If the package lists are stale, refresh them as shown in [the first-login guide](./index.md#_0-2-first-login-and-system-update).

```bash
apt install sudo
adduser siteadmin
usermod -aG sudo siteadmin
su - siteadmin
sudo whoami
```

`apt install sudo` installs the `sudo` package. `adduser` creates the named account and its home directory. In `usermod -aG sudo siteadmin`, `-G sudo` selects the supplementary group and `-a` appends it while preserving the account's other groups. `su - siteadmin` opens a login shell as `siteadmin`, loading that account's usual environment. `whoami` prints the effective user, so `sudo whoami` checks that the account can run a command as root. [Debian adduser](https://manpages.debian.org/bookworm/adduser/adduser.8.en.html) · [usermod](https://manpages.debian.org/bookworm/passwd/usermod.8.en.html) · [su](https://manpages.debian.org/bookworm/util-linux/su.1.en.html)

Enter the new account's password if `sudo` prompts. Expect `root`. Then add an SSH key and test a separate login. [Chapter 13 SSH key login](./13_ssh_key_login.md)

## 1.2 Switch SSH login port

Keep the provider console and your current working SSH session open. This procedure assumes Debian's `ssh.service` owns the listener. Check the existing configuration and listening ports first.

```bash
sudo /usr/sbin/sshd -T | grep '^port '
sudo ss -lntp | grep sshd
```

`sshd -T` prints the effective SSH server settings from disk. The pipe (`|`) passes output to `grep`, which keeps matching lines. In `'^port '`, `^` matches the start of a line and the space selects the `port` setting. `ss` checks live sockets. Its combined options mean listening only (`-l`), numeric addresses and ports (`-n`), TCP (`-t`), and owning processes (`-p`). Here `grep sshd` keeps the rows for the SSH daemon. [Debian sshd](https://manpages.debian.org/bookworm/openssh-server/sshd.8.en.html) · [ss](https://manpages.debian.org/bookworm/iproute2/ss.8.en.html) · [grep](https://manpages.debian.org/bookworm/grep/grep.1.en.html)

Choose an unused TCP port and allow it in the provider and host firewalls. Keep the current port allowed during the test. [Chapter 16 firewall setup](./16_audit_and_harden.md#_16-3-add-a-host-firewall-with-timed-rollback)

Edit the global settings in `/etc/ssh/sshd_config` or its existing listener drop-in. Keep the current port and add the new one on a separate `Port` line. If the old configuration uses the default port implicitly, list that port explicitly now. Replace both placeholders with numbers. A `ListenAddress` with an explicit port also needs to cover the new port. [Debian OpenSSH server configuration](https://manpages.debian.org/bookworm/openssh-server/sshd_config.5.en.html#Port)

```text
Port CURRENT_SSH_PORT
Port YOUR_SSH_PORT
```

Validate, reload, and confirm the daemon listens on both ports.

```bash
sudo /usr/sbin/sshd -t && sudo systemctl reload ssh
sudo ss -lntp | grep sshd
```

`sshd -t` validates syntax and host keys. Once it succeeds, `systemctl reload ssh` asks the running `ssh` service to reread its configuration. The final listener check confirms the result. [Debian systemctl](https://manpages.debian.org/bookworm/systemd/systemctl.1.en.html)

Open a new session on the new port and run `sudo -v`, which validates your sudo credentials without launching a command. Use the connection example from [Chapter 13](./13_ssh_key_login.md#_13-3-test-key-login-before-disabling-passwords). Update any saved clients and deployment workflow settings that use this port, then test those connections too. Once they work, remove the old listener, repeat the validation and reload, and remove the old port from both firewalls. [Debian sudo](https://manpages.debian.org/bookworm/sudo/sudo.8.en.html)

## 1.3 Disable Root Login

With a fresh admin login and working `sudo`, set `PermitRootLogin no` as part of the [SSH hardening checks in Chapter 13](./13_ssh_key_login.md#_13-4-disable-ssh-passwords-and-test-again). This setting denies SSH login as `root`. Repeat the fresh admin login test before closing the provider console.
