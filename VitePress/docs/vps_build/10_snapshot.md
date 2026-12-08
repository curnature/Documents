# 10. Back up and restore VPS configuration

Take a provider snapshot if available before a kernel upgrade or a service change that could interrupt access. A private configuration archive is useful when you need to compare files or recover one service. Keep it outside the web root and Git working tree.

## 10.1 Choose what to save

| Component | Files to locate |
| --- | --- |
| nginx | `/etc/nginx/`, any TLS key and certificate files stored elsewhere, and the site files if they cannot be rebuilt from version control. |
| Xray | Actual config directory, data files, and relevant systemd unit and drop-ins. Note the installed core version and where to obtain the matching binary for a version rollback. |
| SSH and firewall | Effective SSH configuration and drop-ins, authorized public keys for the accounts you manage, and the live firewall rules or persistent configuration. Include SSH host keys only if you need to recover the same host identity. |
| Certificate renewal | Production `acme.sh` home, certificate install paths, and scheduler. Note whether the job belongs to root or to an ordinary account. |
| External settings | Note provider firewall rules and Cloudflare origin settings separately because those are stored outside the VPS. Keep tokens and private keys in protected storage. |

Use the paths from the active service configurations. A file under `sites-enabled` is often a symlink, so capturing all of `/etc/nginx/` saves both the link and its target when the site is stored in that tree.

## 10.2 Create a private configuration archive

Run the following in Bash from a root shell on the VPS. The example list fits a VPS that runs the blog and Xray with the standard paths. Remove paths that are absent. Add the issuing account's production ACME directory and crontab, any `authorized_keys` files you manage, and other files needed to recover this host. Use paths relative to `/` without a leading slash.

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

Check for a successful completion before relying on the archive. The checksum helps verify the file after transfer. TLS private keys, Xray credentials, DNS API tokens, and SSH host keys may be inside, so protect the archive as you would those credentials. Keep an encrypted copy in a trusted backup location separate from the VPS. [GNU tar privacy and archive handling](https://www.gnu.org/software/tar/manual/tar.pdf#page=198)

For an off-server copy, use your usual verified SSH connection and SFTP or `scp`. If your SSH login is an ordinary account, have `sudo` place a temporary copy and its checksum in a mode `700` directory owned by that account. Keep the copied files mode `600`. Verify the transferred copy before removing the temporary transfer files. Keep root SSH login and your existing SSH port policy as configured. [OpenSSH scp manual](https://man.openbsd.org/scp)

## 10.3 Restore the files you need

1. Open the provider console or keep a direct SSH session available. For a blog origin, confirm the other origin can serve the site before making service changes.
2. Locate a known backup for this VPS. Check the saved checksum, list the archive privately, and extract into an empty root-only directory to inspect the files first. Run this from a root Bash shell and enter the directory holding the archive and its checksum.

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

3. Compare the saved files with the live ones. Save copies of the files you are about to replace, restore the required files with their intended ownership and modes, then validate the affected service. For nginx use `sudo nginx -t`. For SSH use `sudo sshd -t` and verify a fresh login while keeping your current session open. For Xray use the config test in Chapter 5 under the effective service account.
4. Reload or restart the affected service and check its actual behavior. For a web origin, verify direct HTTPS and the Cloudflare health monitor. Confirm the original ACME account still has access to the install paths and can run its reload hook. Keep SSH host keys and per-node Xray credentials distinct when provisioning another VPS. [Chapter 5: Xray service](./05_xray.md) · [Chapter 13: SSH login](./13_ssh_key_login.md) · [Chapter 15: Certificate renewal](./15_cloudflare_dns_renewal.md)

A configuration archive supports selective recovery. Use the provider's snapshot or rescue console to recover a VPS that cannot boot.
