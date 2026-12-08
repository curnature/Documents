# 14. Add a new server as a second VitePress origin

An origin is a server that holds and serves the site's files. Keep the primary VPS serving `www.curvature.blog` while you set up a standby with its own HTTPS certificate and a copy of the same VitePress build. Test each origin directly before following [Chapter 15](./15_cloudflare_dns_renewal.md) to move public routing to Cloudflare.

The examples use `curvature.blog` and `www.curvature.blog`. If you are following along for another site, use your own names, VPS addresses, and SSH ports. `blogdeploy` is a local account reserved for deployment.

## 14.1 Prepare the standby VPS

Open the new Debian VPS and keep its browser console available. Follow [the first-login steps](./index.md#_0-2-first-login-and-system-update), then [create a non-root administrator](./01_users.md#_1-1-create-a-non-root-user) using the `sudo` group method. Use [Chapter 13](./13_ssh_key_login.md) to install and test your administrator's SSH key before disabling password login.

Keep the standby's current SSH port open as described in the [firewall checklist](./index.md#_0-5-firewall-provider-rule-check). Keep the site's public DNS pointing to the primary at this stage.

## 14.2 Configure the standby nginx site

[Install nginx](./02_nginx.md#_2-1-install-nginx-and-verify-default-page), then follow [the server block procedure](./02_nginx.md#_2-3-add-a-server-block-for-your-domain) with these changes on the **standby Debian VPS**:

- Create `/var/www/standby-blog` with `sudo install -d -m 755 /var/www/standby-blog` and put a short test page in its `index.html`. Use this directory for the `root` directive.
- Put the `server { … }` block in `/etc/nginx/sites-available/standby-blog`. The Debian package includes enabled sites inside the existing `http` block, so the standalone file starts with `server`. Use `server_name curvature.blog www.curvature.blog;` and `index index.html;`.
- Follow the [clean-URL setup](./11_vitepress_deploy.md#_11-7-fix-nginx-404-errors-for-clean-urls) for `location /`. The nginx lookup should include `$uri.html` so it can serve a generated `.html` page for an extensionless request. Keep VitePress's [root base setting](./11_vitepress_deploy.md#_11-1-update-vitepress-config-for-root-hosting).

Enable your site and check the test page. On a fresh VPS, the first command disables the Debian welcome-site symlink if present.

```bash
if [ -L /etc/nginx/sites-enabled/default ]; then
  sudo unlink /etc/nginx/sites-enabled/default
fi
sudo ln -s /etc/nginx/sites-available/standby-blog /etc/nginx/sites-enabled/standby-blog
sudo nginx -t && sudo systemctl reload nginx
curl --noproxy '*' --fail --show-error -H 'Host: www.curvature.blog' http://127.0.0.1/
```

The response should contain the test page. The `Host` header lets you check this nginx block before the site's DNS sends visitors to the standby.

## 14.3 Issue the initial certificate through Porkbun DNS

[Chapter 3](./03_cert.md#_3-4-issue-certificate-using-webroot-mode) obtains the primary's first certificate with an HTTP challenge. The standby uses Let's Encrypt **DNS-01** to prove control with temporary DNS TXT records while visitors still go to the primary. We used Porkbun because it hosted authoritative DNS at this stage. Check with `dig +short NS curvature.blog`, available in Debian's `dnsutils` package. If Cloudflare already hosts your DNS, create a Cloudflare token and get the Zone ID as shown in [Chapter 15](./15_cloudflare_dns_renewal.md#create-one-cloudflare-dns-token-per-origin). [Let's Encrypt DNS challenge](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge)

In the **Porkbun dashboard in your browser**:

1. Open **Account → API Access**. Create an API key with a descriptive name, restrict it to your domain, and allow DNS record management. Use a manage-without-purchases permission profile if there is no DNS-only option.
2. Keep the confirmation page open until you have saved both the **API Key** and the **Secret Key**. Porkbun shows the secret value once.
3. Open **Account → Domain Management**. Expand **Details** for your domain and turn on **API Access** for that domain. [Porkbun API setup](https://kb.porkbun.com/article/190-getting-started-with-the-porkbun-api).

In the **Bitwarden desktop app or web vault on your own computer**, create a **Secure Note** with an identifying name. Under **Custom fields**, choose **Hidden** and add a field named `PORKBUN_API_KEY` with the API Key as its value. Add another **Hidden** field named `PORKBUN_SECRET_API_KEY` with the Secret Key as its value, then save. You can copy either value from the saved item's field controls when needed. The notes area can hold the domain name and the purpose of the key. [Bitwarden custom fields](https://bitwarden.com/help/custom-fields/).

On the **standby Debian VPS**, install the prerequisites with `sudo apt install ca-certificates curl cron dnsutils openssl` and start cron with `sudo systemctl enable --now cron`. Enter `sudo -i` and wait for the root prompt. Follow [the acme.sh installation](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) from this root shell. The standby uses `/root/.acme.sh/acme.sh` directly, and root's renewal job can write the nginx certificate and reload the service. There is no sudoers change for this setup.

Still at the **root prompt**, run the following. Copy and paste the appropriate credential at each prompt, then press Enter. The prompts hide the values.

```bash
umask 077
set +x
DOMAIN=curvature.blog
read -r -s -p 'Porkbun API key: ' PORKBUN_API_KEY
printf '\n'
read -r -s -p 'Porkbun secret API key: ' PORKBUN_SECRET_API_KEY
printf '\n'
export PORKBUN_API_KEY PORKBUN_SECRET_API_KEY
/root/.acme.sh/acme.sh --issue --server letsencrypt --dns dns_porkbun \
  --keylength ec-384 -d "$DOMAIN" -d "www.$DOMAIN"
unset PORKBUN_API_KEY PORKBUN_SECRET_API_KEY
```

For initial issuance on Cloudflare DNS, use `CF_Token` and `CF_Zone_ID` in the same `read` and `export` pattern. Change the issue command to `--dns dns_cf` and keep `--server letsencrypt`. Unset those variables when issuance finishes. Chapter 15's migration procedure applies when a production certificate already exists. [acme.sh Cloudflare DNS plugin](https://github.com/acmesh-official/acme.sh/blob/master/dnsapi/dns_cf.sh)

Expect successful validation of both names. If validation fails, check authoritative nameservers and the key's DNS permissions. For Porkbun, also confirm the per-domain API switch. The plugin saves credentials under acme.sh's private configuration directory so cron can renew later. [acme.sh Porkbun DNS plugin](https://github.com/acmesh-official/acme.sh/blob/master/dnsapi/dns_porkbun.sh)

Use [the certificate installation and renewal procedure](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew) with the paths and root-owned files below. Run this only after issuance succeeds, in the same root shell. acme.sh preserves the ownership and mode of existing destination files.

```bash
cert_dir=/etc/nginx/cert
install -d -o root -g root -m 755 "$cert_dir"
test -e "$cert_dir/standby-blog.key" \
  || install -o root -g root -m 600 /dev/null "$cert_dir/standby-blog.key"
test -e "$cert_dir/standby-blog.fullchain.pem" \
  || install -o root -g root -m 644 /dev/null "$cert_dir/standby-blog.fullchain.pem"
/root/.acme.sh/acme.sh --install-cert -d "$DOMAIN" --ecc \
  --key-file "$cert_dir/standby-blog.key" \
  --fullchain-file "$cert_dir/standby-blog.fullchain.pem" \
  --reloadcmd '/usr/sbin/nginx -t && /usr/bin/systemctl reload nginx'
openssl x509 -in "$cert_dir/standby-blog.fullchain.pem" \
  -noout -issuer -dates -ext subjectAltName
crontab -l
exit
```

Check the validity dates, both names in the Subject Alternative Name list, and root's `acme.sh --cron` entry. The install command saves the nginx paths and the reload hook for future renewals. [acme.sh certificate installation](https://github.com/acmesh-official/acme.sh#3-install-the-issued-cert-to-apachenginx-etc).

## 14.4 Enable HTTPS and verify it directly

Use [the HTTP redirect and HTTPS virtual-host layout](./04_https.md#_4-2-the-complete-https-server-block) in the standby's `/etc/nginx/sites-available/standby-blog` file. Keep the HTTP redirect's port 80 and `return 301 https://$host$request_uri;`. Use the settings below in the HTTPS block, keeping the clean-URL `location` from section 14.2.

| Setting | Standby value |
| --- | --- |
| `server_name`, in both blocks | `curvature.blog www.curvature.blog` |
| `root` and `index` | `/var/www/standby-blog` and `index.html` |
| `ssl_certificate` | `/etc/nginx/cert/standby-blog.fullchain.pem` |
| `ssl_certificate_key` | `/etc/nginx/cert/standby-blog.key` |
| `ssl_protocols` | `TLSv1.3` |
| HTTPS listener and HTTP/2 | `listen 443 ssl http2;` on the Debian 12 nginx 1.22 series. On nginx 1.25.1 or later, use `listen 443 ssl;` and `http2 on;` as separate lines. |

Run `sudo nginx -v` if you need to check which syntax applies. [nginx HTTP/2 reference](https://nginx.org/en/docs/http/ngx_http_v2_module.html). Then [test and reload nginx](./04_https.md#_4-4-test-nginx-config-and-reload) and allow inbound HTTPS in the provider and Debian firewalls if enabled.

For [the TLS check](./04_https.md#_4-5-verify-tls-1-3-http-2-in-practice), run this from **Windows PowerShell**. `--resolve` sets the IP for this request while preserving the HTTP and TLS hostname. It leaves public DNS alone.

```powershell
$StandbyIp = Read-Host 'Standby origin IPv4 address'
foreach ($SiteName in @('curvature.blog', 'www.curvature.blog')) {
    curl.exe --noproxy '*' --fail --silent --show-error --head --tlsv1.3 --tls-max 1.3 `
        --resolve "${SiteName}:443:$StandbyIp" "https://$SiteName/"
}
```

Expect a `200` with certificate validation on for both names. An HTTP/2-capable client should show `HTTP/2 200`. If `curl.exe -V` lacks `HTTP2`, use a client that supports it and pass `--http2`. A timeout can mean a firewall rule or listener is missing. A certificate name error calls for checking the hostname, certificate SAN list, and nginx certificate paths. [curl command-line options](https://curl.se/docs/manpage.html).

## 14.5 Restrict the deployment account and pin the host key

Use a separate `blogdeploy` user and a separate GitHub Actions Ed25519 key on each origin. On a fresh standby, run:

```bash
sudo apt install rsync
command -v rrsync
sudo adduser --disabled-password --gecos '' --shell /bin/dash blogdeploy
sudo install -d -o blogdeploy -g blogdeploy -m 700 /home/blogdeploy/.ssh
sudo touch /home/blogdeploy/.ssh/authorized_keys
sudo chown blogdeploy:blogdeploy /home/blogdeploy/.ssh/authorized_keys \
  /var/www/standby-blog /var/www/standby-blog/index.html
sudo chmod 600 /home/blogdeploy/.ssh/authorized_keys
```

Use [Chapter 13's key-generation steps](./13_ssh_key_login.md) on your computer with a different filename for each origin's deployment key. Give it a recognizable comment such as `standby-deploy`. Press Enter at both passphrase prompts for the automation key so GitHub Actions can load it unattended.

Install the public half in the deployment account's `authorized_keys` with the [Chapter 13 permissions](./13_ssh_key_login.md#install-the-public-key-on-the-vps). On the target server, open `sudo nano /home/blogdeploy/.ssh/authorized_keys` and add one line with the forced command below. Use the `rrsync` path printed above and replace the sample `ssh-ed25519 …` part with the complete public key line.

```text
restrict,command="/usr/bin/rrsync -wo -munge -no-del /var/www/standby-blog" ssh-ed25519 REPLACE_WITH_PUBLIC_KEY standby-deploy
```

For the primary, use its own key and its own deployment directory. `restrict` disables terminal allocation and forwarding. The forced command limits the key to rsync uploads under the selected root. `-munge` neutralizes transferred symbolic links and `-no-del` disallows rsync's delete options. Dash avoids Bash startup files before the forced command. If you test this key with ordinary SSH and `rrsync` says it expects an rsync command, the restriction is taking effect. [Debian SSH authorized keys](https://manpages.debian.org/bookworm/openssh-server/authorized_keys.5.en.html) · [rrsync manual](https://manpages.debian.org/bookworm/rsync/rrsync.1.en.html)

From each **trusted provider console or verified admin SSH session**, run `sudo awk '{print $1, $2}' /etc/ssh/ssh_host_ed25519_key.pub`. Save the two output fields, `ssh-ed25519` and the base64 value, for that origin's GitHub host-key secret. The host key identifies the VPS to the runner. The automation key identifies the runner to the VPS.

## 14.6 Publish the same build to both origins

Open `.github/workflows/deploy.yml` at the repository root. The build job runs `npm ci` and `npm run docs:build` in `VitePress/` and uploads `VitePress/docs/.vitepress/dist/` as `vitepress-site`. The primary and standby jobs each download this one artifact. When adapting the original single-origin configuration, edit the existing workflow so each push starts only one build.

### Configure and test the origin jobs

Follow [Chapter 11's GitHub secret steps](./11_vitepress_deploy.md#_11-4-configure-github-secrets-securely), using the exact `secrets.…` names referenced in each origin job. Each job uses four inputs:

| Input | Value |
| --- | --- |
| VPS host | Public IP or a direct SSH hostname for that server |
| SSH port | The port configured on that server |
| Deploy key | The whole private key for that server's `blogdeploy` account, with both OpenSSH markers and line breaks |
| Host key | The two public server-key fields copied from the trusted session |

Reuse the primary address and port secrets when they still point to the same server. Each origin gets its own deploy key and host-key pin. The workflow creates a runner-local SSH config with `User blogdeploy`, `BatchMode yes`, `StrictHostKeyChecking yes`, and an alias-specific `known_hosts` entry. It then uploads with:

```bash
rsync -rtz --delay-updates --itemize-changes \
  -e "ssh -F '$RUNNER_TEMP/origin-ssh.conf'" "$SITE_PATH/" origin:./
```

Here `origin` stands for the alias in that job's SSH config, and the source's trailing slash sends the contents of the build directory. The server-side `rrsync` command determines the root of `./`.

In GitHub, open **Actions → Deploy VitePress to VPS → Run workflow**. Use the default branch and select the target corresponding to **standby**. Check that the build and selected deployment job pass. Then select **both** to test the two jobs together. The primary also deploys on pushes to `main`. Once standby's manual deployment succeeds, go to **Settings → Secrets and variables → Actions → Variables** and set the variable referenced in the standby push condition to `true` to enable its push deployment. [GitHub manual workflow runs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

### Move the existing primary onto restricted deployment

When the primary is already serving the blog, stage the deployment before changing nginx or revoking its old key.

1. On the primary, create a candidate web root outside the current one. Give `blogdeploy` ownership of the candidate and scope its fresh key to that directory. Keep the previous nginx root and old deployment credentials available for rollback.
2. Pin the primary SSH host key in Actions, update the primary job to use `blogdeploy`, and send one artifact into the candidate. On the server, verify that nginx's Debian worker account can read the candidate `index.html` and a real nested `.html` page. For example, set `candidate=/var/www/primary-blog-candidate` to your own path, then run `sudo -u www-data test -r "$candidate/index.html"` and `sudo -u www-data test -r "$candidate/guide/getting_started.html"`. Each exits with status `0` when readable.
3. Back up the active nginx configuration and change only the blog `root` to the candidate path. If the origin still uses an HTTP-01 webroot certificate renewal, keep its challenge location reachable through the change. Run `sudo nginx -t && sudo systemctl reload nginx`. Keep the old root and backup while verifying. If you need to roll back, restore the previous config, test it, then reload.
4. Check the homepage and a known extensionless page directly at the primary using the commands below. If Cloudflare is already serving the public hostname, also request both URLs normally through Cloudflare. Confirm `200` and the expected content.
5. Retire the previous deployment key after the new deployment passes. From the verified admin session, list the authorized key fingerprints with `ssh-keygen -lf ~/.ssh/authorized_keys` and identify the old automation key by the fingerprint from the previous Actions runner log. Back up that account's `authorized_keys`, then remove only the matching key entry. Open a fresh human admin SSH session and dispatch another primary-only deployment to verify both access paths.

Our first restricted upload reached the server but could not complete SSH authentication. A local `ssh -v` test showed that the server accepted the offered public key. The dedicated CI private key still had a passphrase. In PowerShell, we set `$DeployKey` to the path of that automation key and ran `ssh-keygen -p -f "$DeployKey"`. We entered the old passphrase and pressed Enter twice for a blank new one, then replaced the GitHub secret with the updated private key. The next deployment authenticated.

### Verify both origins

From **Windows PowerShell**, supply each origin's address and request the homepage and a known VitePress page using its extensionless path. Change the sample `/guide/getting_started` if your repository uses another page. During a content test, fetch the page body too and check for the changed text.

```powershell
$SiteName = 'www.curvature.blog'
$PrimaryIp = Read-Host 'Primary origin IPv4 address'
$StandbyIp = Read-Host 'Standby origin IPv4 address'
foreach ($OriginIp in @($PrimaryIp, $StandbyIp)) {
    foreach ($Page in @('/', '/guide/getting_started')) {
        curl.exe --noproxy '*' --fail --silent --show-error --head `
            --resolve "${SiteName}:443:$OriginIp" "https://$SiteName$Page"
        if ($LASTEXITCODE -ne 0) {
            throw "Origin check failed for $OriginIp at $Page"
        }
    }
}
```

We verified direct `200` responses on the primary after switching its document root and checked the public Cloudflare route. A fresh admin SSH login and the final primary-only run also succeeded after removal of the old deploy key. The standby had already passed its direct HTTPS and deployment checks.
