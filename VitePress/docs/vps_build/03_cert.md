# 3. Certificates with acme.sh (webroot) + permissions

The primary's first Let's Encrypt certificate covers `www.curvature.blog`. Its HTTP-01 challenge starts on port 80 of the server already serving the hostname. Keep the challenge files in a dedicated nginx location so the renewal can continue when you change the blog's document root. For issuing on a standby before public DNS points at it, use [Chapter 14's DNS-01 setup](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns). [Let's Encrypt challenge types](https://letsencrypt.org/docs/challenge-types/#http-01-challenge)

## 3.1 Install acme.sh under a normal user

Sign in to the primary as the account that will run renewals. For this example it is the normal admin account from Chapter 1, `siteadmin`. For an existing installation, use the account that already owns its acme.sh configuration and cron entry.

Install the prerequisites and activate Debian's cron service:

```bash
sudo apt install ca-certificates curl cron openssl
sudo systemctl enable --now cron
```

In that same account's shell, use the official installer. Enter your contact email at the prompt.

```bash
read -r -p 'Email for the ACME account: ' ACME_EMAIL
installer="$(mktemp)"
if curl -fsSL https://get.acme.sh -o "$installer" && sh "$installer" "email=$ACME_EMAIL"; then
    "$HOME/.acme.sh/acme.sh" --version
    crontab -l
else
    printf '%s\n' 'acme.sh installation failed. Check the output before continuing.' >&2
fi
rm -f -- "$installer"
```

Continue once the version check succeeds and `crontab -l` shows a daily `acme.sh --cron` entry for this account. In the root-shell variant used by [the standby](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns), run the installer from that root shell so the client's home is `/root/.acme.sh`. [acme.sh installation and cron](https://github.com/acmesh-official/acme.sh)

## 3.2 Choose CA (ZeroSSL vs Let's Encrypt)

Pass `--server letsencrypt` at issuance to select Let's Encrypt explicitly. Run `"$HOME/.acme.sh/acme.sh" --set-default-ca --server letsencrypt` if you also want it as the account's default for future new certificates. [acme.sh CA options](https://github.com/acmesh-official/acme.sh/wiki/Server)

## 3.3 Prepare Webroot Permissions (Crucial Step)

On a fresh setup, create the challenge directory as the issuing account using `sudo`. The issuing user writes the token file there and nginx reads it.

```bash
challenge_dir=/var/lib/acme-http/.well-known/acme-challenge
sudo install -d -o "$(id -un)" -g "$(id -gn)" -m 755 "$challenge_dir"
```

In the active **HTTP** `server` block from [Chapter 2](./02_nginx.md#_2-3-add-a-server-block-for-your-domain), add this location next to the existing `location /`:

```nginx
location ^~ /.well-known/acme-challenge/ {
    root /var/lib/acme-http;
    try_files $uri =404;
}
```

Test and reload nginx. Make a temporary test file as the issuing account and print its public path:

```bash
sudo nginx -t && sudo systemctl reload nginx
probe="$(mktemp "$challenge_dir/webroot-check.XXXXXXXX")"
printf '%s\n' 'acme webroot ready' > "$probe"
chmod 644 "$probe"
printf 'http://www.curvature.blog/.well-known/acme-challenge/%s\n' "$(basename "$probe")"
```

Open the printed URL from your computer and look for `acme webroot ready`. Then remove the test file from the same Debian session with `rm -- "$probe"`. The rest of the web root can keep its existing ownership and permissions. [nginx request routing](https://nginx.org/en/docs/http/request_processing.html)

## 3.4 Issue certificate using webroot mode

Check that public DNS reaches this server on TCP port 80. If there is an AAAA record, check that the IPv6 address also serves the challenge. Let's Encrypt tries IPv6 first when both address families are published. [Firewall checklist](./index.md#_0-5-firewall-provider-rule-check) · [Let's Encrypt IPv6 behavior](https://letsencrypt.org/docs/ipv6-support/)

From the same issuing account, run:

```bash
"$HOME/.acme.sh/acme.sh" --issue --server letsencrypt --keylength ec-384 \
  -d www.curvature.blog --webroot /var/lib/acme-http
```

Expect a successful certificate issue for `www.curvature.blog`. If validation fails, start with the public test URL in section 3.3. Use [Chapter 15's DNS-01 migration](./15_cloudflare_dns_renewal.md#_15-2-migrate-certificate-renewal-on-both-origins) when a Cloudflare load balancer can send the challenge request to either VPS.

## 3.5 Prepare Cert Directory

On a fresh install, create stable destinations owned by the issuing account so cron can update them. Keep the private key readable only by that owner and root. The commands below preserve existing certificate files.

```bash
cert_dir=/etc/nginx/cert
issuing_user="$(id -un)"
issuing_group="$(id -gn)"
sudo mkdir -p "$cert_dir"
test -e "$cert_dir/www.curvature.blog.key" \
  || sudo install -o "$issuing_user" -g "$issuing_group" -m 600 /dev/null "$cert_dir/www.curvature.blog.key"
test -e "$cert_dir/www.curvature.blog.fullchain.cer" \
  || sudo install -o "$issuing_user" -g "$issuing_group" -m 644 /dev/null "$cert_dir/www.curvature.blog.fullchain.cer"
```

For an existing installation, check the ownership, access, and paths of its two certificate files before reusing them. The acme.sh installation command preserves those files' existing modes. [acme.sh certificate installation](https://github.com/acmesh-official/acme.sh)

## 3.6 Install cert/key and setup Auto-Renew

For the non-root setup in this chapter, first configure and verify [the reload permission in section 3.7](#_3-7-allow-passwordless-nginx-reload-required-for-cron). Back in the issuing account's shell, install the ECC certificate:

```bash
"$HOME/.acme.sh/acme.sh" --install-cert -d www.curvature.blog --ecc \
  --key-file /etc/nginx/cert/www.curvature.blog.key \
  --fullchain-file /etc/nginx/cert/www.curvature.blog.fullchain.cer \
  --reloadcmd 'sudo -n /usr/sbin/nginx -t && sudo -n /usr/bin/systemctl reload nginx'
```

This installs the files and saves the deployment paths and reload command for renewal. nginx should reference the installed copies. Check that the install finishes successfully, the key file is non-empty, and the chain lists the expected hostname and validity dates:

```bash
test -s /etc/nginx/cert/www.curvature.blog.key
openssl x509 -in /etc/nginx/cert/www.curvature.blog.fullchain.cer \
  -noout -dates -ext subjectAltName
```

## 3.7 Allow passwordless nginx reload (Required for Cron)

Cron cannot answer a sudo prompt. On the primary, use `sudo visudo -f /etc/sudoers.d/acme-nginx-reload`, then add the following line. Replace `siteadmin` with the account that owns the primary acme.sh installation.

```text
siteadmin ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/bin/systemctl reload nginx
```

Test from that account with an uncached sudo login before running `--install-cert`. Both commands should succeed without a password prompt.

```bash
sudo -k -n /usr/sbin/nginx -t && sudo -k -n /usr/bin/systemctl reload nginx
```

The rule grants only an nginx syntax test and reload. When acme.sh runs as root on the standby, its hook can run those commands directly. [Debian sudoers reference](https://manpages.debian.org/bookworm/sudo/sudoers.5.en.html)

## 3.8 Restrict permissions again (Crucial for Security)

Run `sudo stat -c '%U:%G %a %n' /etc/nginx/cert/www.curvature.blog.{key,fullchain.cer}`. Expect mode `600` for the key, with the issuing account still able to overwrite its installed copy at renewal. The certificate chain can be readable at `644`. Apply any permission corrections to the two files individually.

## 3.9 Quick checklist for this stage

Check the public challenge path, the installed certificate's hostname and dates, the non-interactive reload, and the issuing account's cron entry. When a scheduled renewal is due, check that the installed certificate and the certificate nginx presents both update. Continue with [Chapter 4](./04_https.md).
