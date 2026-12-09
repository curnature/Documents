## Overview

These notes start with a Debian 12 VPS and build up to an HTTPS blog and an Xray service. Examples use `curvature.blog`, role names such as **primary** and **standby**, and placeholders for server addresses, SSH ports, and credentials.

- Set up the account, SSH access, and packages using this page and [Chapter 1](./01_users.md).
- Build the blog with [nginx](./02_nginx.md), [HTTPS](./04_https.md), and [VitePress deployment](./11_vitepress_deploy.md).
- Follow [Chapter 5](./05_xray.md) for Xray installation and [Chapter 6](./06_reality.md) for the first client connection.
- Use [Chapter 14](./14_second_vitepress_origin.md) for a second blog origin and [Chapter 16](./16_audit_and_harden.md) for ongoing security updates and firewall changes.

The Xray setup draws on the [Project X guides](https://xtls.github.io/document/).

## How to read the commands

- Use the shell named above each example. Most Bash blocks run on the Debian VPS. Some run on your own computer, as indicated in the surrounding text. Run PowerShell blocks in PowerShell on Windows.
- Replace values such as `YOUR_SERVER_IP` with your own values before running a command. Keep the surrounding quotes. In Bash, a trailing `\` joins the next line to the current command. PowerShell uses a trailing backtick for the same purpose. In either shell, keep the continuation character at the end of the line.
- The command name comes first, followed by options and values such as a filename or hostname. Options are case-sensitive on many tools. A short option like `-p` can mean different things in different commands.
- `sudo` runs the following command with elevated privileges, usually as `root`. It may ask for your own account password. If you are already in a root shell, the commands for that shell omit `sudo`.

[Bash manual](https://manpages.debian.org/bookworm/bash/bash.1.en.html) · [PowerShell command parsing](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_parsing) · [Debian sudo manual](https://manpages.debian.org/bookworm/sudo/sudo.8.en.html)

## Provisioning and baseline hardening

Start with the provider console so you have a recovery path while setting up access from your own computer.

## 0.1 Prepare before login

Find your VPS address, the provider's initial sign-in instructions, and the browser or recovery console. Save access credentials in your password manager. Keep the console open until you have tested a separate SSH session and `sudo`.

For a first blog origin, confirm how your domain should resolve when you reach the [nginx DNS check](./02_nginx.md#_2-4-verify-domain-works-common-pitfall). If you are adding a standby, follow [Chapter 14](./14_second_vitepress_origin.md) and test its address directly before changing public routing.

## 0.2 First login and system update

From the provider console, sign in as directed by the provider. At a `root` prompt, refresh package lists and review the proposed upgrade before confirming. If you are already signed in as an administrator, use `sudo` for both commands.

```bash
apt update && apt upgrade
```

`apt update` refreshes Debian's package lists from the configured repositories. `apt upgrade` uses those lists to install available updates. Bash's `&&` runs the second command only if the first succeeds. [Debian APT manual](https://manpages.debian.org/bookworm/apt/apt.8.en.html)

Use [Chapter 16's package and kernel checks](./16_audit_and_harden.md#_16-1-check-what-is-running-and-exposed) to decide whether a new kernel is installed and ready to boot.

## 0.3 Create a non-root admin user

Create an admin account, add it to Debian's `sudo` group, and test the new account password with `sudo`. [Chapter 1 user setup](./01_users.md#_1-1-create-a-non-root-user)

## 0.4 SSH hardening checklist

Install an SSH public key and confirm a fresh key-only login before disabling SSH passwords and direct root login. Keep the original session open during both tests. [Chapter 13 SSH key login](./13_ssh_key_login.md)

If you choose a custom SSH port, test it as a separate change while the current port is still available. [Chapter 1 SSH port setup](./01_users.md#_1-2-switch-ssh-login-port)

## 0.5 Firewall / provider rule check

Check the provider firewall and Debian's host firewall. Allow the SSH port your session uses and only the inbound ports needed by the services on that VPS. [Chapter 16 firewall setup with timed rollback](./16_audit_and_harden.md#_16-3-add-a-host-firewall-with-timed-rollback)

## 0.6 Common problems we encountered (and fix)

- **SSH refuses the connection or times out.** Use the provider console to check the listener and permitted ports. If the connection reaches SSH but the key is rejected, check the key path, owner, and permissions. [SSH troubleshooting](./13_ssh_key_login.md#troubleshooting) · [Listener and firewall checks](./16_audit_and_harden.md#verify-ssh-access-and-listeners)
- **The system boots into an older kernel.** Compare the running kernel with the installed images and the kernel metapackage. [Chapter 16 kernel checks](./16_audit_and_harden.md#_16-1-check-what-is-running-and-exposed)
- **`sysctl` is missing from the shell's path.** Use the full path or install the Debian package that provides it. [Chapter 7](./07_bbr.md)

## 0.7 A quick final checklist for this stage

- A fresh SSH connection works with the admin key, and the admin can run `sudo`.
- The SSH server's effective settings disable direct root login and password login.
- The current packages, running kernel, and allowed inbound ports match the checks in Chapter 16.
- The provider console is available for recovery.
