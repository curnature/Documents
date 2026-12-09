# 5. Install Xray and check the service

Use a Debian SSH session with sudo access. This chapter installs the systemd service on a new VPS. Use the maintenance procedure in [Chapter 16](./16_audit_and_harden.md) for an existing installation.

## 5.1 Install from the official source

Install `curl` and `ca-certificates` with APT if needed. Download the [official XTLS installer](https://github.com/XTLS/Xray-install), review the downloaded script, then run it:

```bash
curl -fL -o xray-install.sh https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh
```

This uses the [installer download options from Chapter 3](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user). Here progress and errors are visible, and the destination is a local file named `xray-install.sh`.

```bash
sudo bash xray-install.sh install
/usr/local/bin/xray version
```

`bash xray-install.sh install` runs the downloaded script with its `install` action. The Xray `version` subcommand reports the installed binary version.

On a default single-file installation, the binary is `/usr/local/bin/xray`, the configuration is `/usr/local/etc/xray/config.json`, and optional routing data is under `/usr/local/share/xray/`. Inspect the unit if your installation uses other locations or a configuration directory.

## 5.2 Confirm the service account and configuration permissions

The current installer creates a dedicated `xray` system account and sets it on the service. Verify the effective unit, including any local drop-ins:

```bash
getent passwd xray
systemctl show xray -p User -p Group -p ExecStart -p DropInPaths
```

`getent passwd xray` looks up the service account in the system account database. `systemctl show` prints the effective unit properties. Each `-p` selects one property, including the start command and any drop-in files that extend the unit. [systemctl manual](https://manpages.debian.org/bookworm/systemd/systemctl.1.en.html)

For this single-file setup, give the service read access to its configuration and keep editing privileges with the administrator:

```bash
sudo chown root:xray /usr/local/etc/xray /usr/local/etc/xray/config.json
sudo chmod 0750 /usr/local/etc/xray
sudo chmod 0640 /usr/local/etc/xray/config.json
sudo -u xray test -r /usr/local/etc/xray/config.json
```

`chown root:xray` sets root as owner and `xray` as the group. Use the [file modes from Chapter 3](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step) to read these settings. Mode `0750` lets the service group read and traverse the directory. Mode `0640` gives the group read-only access to the file. `sudo -u xray` runs the check as the service user. `test -r` succeeds if that user can read the file.

An older installation may use a different service account. To migrate it, create a dedicated system account and group if they are absent. Run `sudo systemctl edit xray` to open an editor for a unit drop-in, then set `User=xray` and `Group=xray` under `[Service]`. Review access to every configured file before switching the service user, including certificate paths, routing data, and any writable log directory. For a legacy installation, follow the backup and one-server-at-a-time procedure in [Chapter 16](./16_audit_and_harden.md). [systemd execution settings](https://manpages.debian.org/bookworm/systemd/systemd.exec.5.en.html)

## 5.3 Validate and restart

After editing the configuration, use the service account to test it. Xray `run -test` checks the configuration and exits. `-config` selects a file. If the unit uses `-confdir` to load several files from a directory, use that same directory in the test. [Xray configuration loading modes](https://github.com/XTLS/Xray-install#configuration-loading-modes-and-multiple-instances)

```bash
sudo -u xray /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json &&
  sudo systemctl restart xray &&
  systemctl is-active xray
```

`systemctl restart` starts the service again with the saved configuration. Use [the service status check from Chapter 2](./02_nginx.md#_2-1-install-nginx-and-verify-default-page) to confirm it is active.

Use `sudo journalctl -u xray -n 50 --no-pager` to investigate a failed start. `-u` selects the service unit, `-n 50` shows the last 50 entries, and `--no-pager` prints them directly in the terminal. The example in [Chapter 6](./06_reality.md) disables access logging and leaves error output in the journal. For an existing config with explicit file logging, check the paths named under `log`. Keep service logs and private configuration out of published notes. [Xray logging documentation](https://xtls.github.io/en/config/log.html)
