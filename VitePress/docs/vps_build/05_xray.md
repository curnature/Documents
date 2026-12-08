# 5. Install Xray and check the service

Use a Debian SSH session with sudo access. This chapter installs the systemd service on a new VPS. Use the maintenance procedure in [Chapter 16](./16_audit_and_harden.md) for an existing installation.

## 5.1 Install from the official source

Install `curl` and `ca-certificates` with APT if needed. Download the [official XTLS installer](https://github.com/XTLS/Xray-install), review the downloaded script, then run it:

```bash
curl -fL -o xray-install.sh https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh
```

```bash
sudo bash xray-install.sh install
/usr/local/bin/xray version
```

On a default single-file installation, the binary is `/usr/local/bin/xray`, the configuration is `/usr/local/etc/xray/config.json`, and optional routing data is under `/usr/local/share/xray/`. Inspect the unit if your installation uses other locations or a configuration directory.

## 5.2 Confirm the service account and configuration permissions

The current installer creates a dedicated `xray` system account and sets it on the service. Verify the effective unit, including any local drop-ins:

```bash
getent passwd xray
systemctl show xray -p User -p Group -p ExecStart -p DropInPaths
```

For this single-file setup, give the service read access to its configuration and keep editing privileges with the administrator:

```bash
sudo chown root:xray /usr/local/etc/xray /usr/local/etc/xray/config.json
sudo chmod 0750 /usr/local/etc/xray
sudo chmod 0640 /usr/local/etc/xray/config.json
sudo -u xray test -r /usr/local/etc/xray/config.json
```

An older installation may use a different service account. To migrate it, create a dedicated system account and group if they are absent, then set `User=xray` and `Group=xray` under `[Service]` using `sudo systemctl edit xray`. Review access to every configured file before switching the service user, including certificate paths, routing data, and any writable log directory. For a legacy installation, follow the backup and one-server-at-a-time procedure in [Chapter 16](./16_audit_and_harden.md).

## 5.3 Validate and restart

After editing the configuration, use the service account to test it. If the unit uses `-confdir`, use the same directory in the test.

```bash
sudo -u xray /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json &&
  sudo systemctl restart xray &&
  systemctl is-active xray
```

Use `sudo journalctl -u xray -n 50 --no-pager` to investigate a failed start. The example in [Chapter 6](./06_reality.md) disables access logging and leaves error output in the journal. For an existing config with explicit file logging, check the paths named under `log`. Keep service logs and private configuration out of published notes. [Xray logging documentation](https://xtls.github.io/en/config/log.html)
