# 15. Move DNS and certificate renewal to Cloudflare

[Chapter 14](./14_second_vitepress_origin.md) puts a copy of the blog and its own HTTPS certificate on each VPS. Porkbun remains the registrar for `curvature.blog`. Cloudflare becomes the authoritative DNS provider and sends public requests for `www.curvature.blog` to the primary origin while it is healthy. The standby serves the site when the primary is unavailable.

Visitors connect to Cloudflare over HTTPS. Cloudflare then opens a separate HTTPS connection to the selected VPS, using that VPS's nginx certificate. Each origin has its own Let's Encrypt renewal job.

## 15.1 Move authoritative DNS to Cloudflare

1. In Porkbun, open **Account → Domain Management**. Save a copy of the current DNS records and note the current nameservers before changing either.
2. In the Cloudflare account dashboard, choose **Add domain → Connect an existing domain**. Enter `curvature.blog` and choose the DNS quick scan, import a zone file, or add the records yourself. In **DNS → Records**, compare the result against your old zone. Check the existing `www` A record and any AAAA, MX, TXT, CAA, or other records you rely on. A quick scan can miss records.
3. During the DNS move, keep the existing `www` A record **DNS only** and pointing to the primary. Check the proxy setting on the imported records individually. Keep mail and other direct service hostnames DNS only.
4. If DNSSEC is currently enabled, disable it at the registrar and allow the old DS record to clear before changing nameservers. In Porkbun **Domain Management → Details → Nameservers**, replace the old list with the two nameservers assigned by Cloudflare and save.
5. Wait for the Cloudflare domain to show **Active**. Check the nameservers and the existing blog address from your computer. If you disabled DNSSEC, you can configure it again using Cloudflare's new DS values once the zone is active.

Run these DNS checks from Bash on your workstation.

```bash
dig +short NS curvature.blog @1.1.1.1
dig +short A www.curvature.blog @1.1.1.1
```

This uses the compact `dig` format from Chapter 14. `A` requests the IPv4 address for `www` and `@1.1.1.1` sends both queries to that public resolver. The first output should show Cloudflare's assigned nameservers. The second should still show the primary's address while `www` is DNS only. [Chapter 14: dig and nameserver records](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns) · [BIND dig reference](https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility)

On Windows, the same checks work from PowerShell with these commands.

```powershell
Resolve-DnsName curvature.blog -Type NS -Server 1.1.1.1
Resolve-DnsName www.curvature.blog -Type A -Server 1.1.1.1
```

`Resolve-DnsName` performs the query. `-Type` selects which DNS record to request, and `-Server` tells it which resolver to ask. [Microsoft Resolve-DnsName reference](https://learn.microsoft.com/en-us/powershell/module/dnsclient/resolve-dnsname)

[Cloudflare domain onboarding](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/) · [Porkbun nameserver instructions](https://kb.porkbun.com/article/22-how-to-change-nameservers) · [Cloudflare nameserver and DNSSEC steps](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)

## 15.2 Migrate certificate renewal on both origins

### Create one Cloudflare DNS token per origin

In Cloudflare, open your profile, select **API Tokens → Create Token**, and choose **Edit Zone DNS**. Under **Zone Resources**, select **Include → Specific zone → curvature.blog**. Keep the permission at **Zone → DNS → Edit** (called **DNS Write** in the API). Review the summary, create the token, and save it when Cloudflare displays it. Repeat for the standby. Use a separate token per server so that you can revoke and replace either token independently.

In the domain's **Overview** page, copy the **Zone ID** from the API section. Both servers use the same Zone ID and each uses its own token. Store the two pairs in separate Bitwarden entries labeled **primary** and **standby**. Use the hidden custom fields from [Chapter 14](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns) for the tokens. Enter the tokens only on their intended servers, and keep them out of Git, command arguments, screenshots, and chat. Each token can edit DNS records in the selected zone, so treat it as a credential for the entire zone.

[Cloudflare token setup](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) · [Edit Zone DNS template](https://developers.cloudflare.com/fundamentals/api/reference/template/)

The primary used [Chapter 3's HTTP-01 webroot setup](./03_cert.md#_3-4-issue-certificate-using-webroot-mode). Behind a load balancer, that challenge file can be on one VPS while Let's Encrypt connects to the other. The standby used [Chapter 14's DNS-01 setup](./14_second_vitepress_origin.md) with the old DNS provider. Now both hosts use DNS-01 with the `dns_cf` plugin. It adds a temporary TXT record under `_acme-challenge` in the Cloudflare zone and cleans it up after validation.

### Test DNS-01 against staging

Use the same Linux account and the same list and order of domain names as the existing production certificate. In this setup the primary used an ordinary login account for a `www`-only certificate, and the standby used root for an apex certificate with `www` included. On the standby, enter a [root login shell as in Chapter 14](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns) before running the commands. If your `acme.sh` cron line uses a custom home or configuration directory, use those paths and locate its existing ECC domain configuration before proceeding.

| Host | Existing issuing account | Existing certificate names, in order | Production certificate configuration |
| --- | --- | --- | --- |
| Primary | Normal account from Chapter 3 | `www.curvature.blog` | `$HOME/.acme.sh/www.curvature.blog_ecc/www.curvature.blog.conf` |
| Standby | Root account from Chapter 14 | `curvature.blog`, `www.curvature.blog` | `/root/.acme.sh/curvature.blog_ecc/curvature.blog.conf` |

In Bash, set the following on the host you are working on. Use one `cert_names` line. Keep the same terminal open for the migration step.

```bash
acme_home="$HOME/.acme.sh"
cert_names=(www.curvature.blog)               # Primary
# cert_names=(curvature.blog www.curvature.blog) # Standby, in the root shell
cert_main="${cert_names[0]}"
live_conf="$acme_home/${cert_main}_ecc/$cert_main.conf"
if test -x "$acme_home/acme.sh" && test -s "$live_conf"; then
  stage_home="$(mktemp -d)"
  stage_conf="$stage_home/${cert_main}_ecc/$cert_main.conf"
else
  printf '%s\n' 'Check the issuing account and production acme.sh paths.'
fi
```

`acme_home` points to the issuing account's installation. `cert_names` is the ordered list of certificate names, and `${cert_names[0]}` takes its first entry. `live_conf` uses that name to find the production ECC configuration. `test -x` checks that the client is executable and `test -s` checks that the live config exists and contains data. The success branch sets `stage_home` to a fresh directory and derives the matching staging config path. If the screen asks you to check the paths, fix those before continuing. [Chapter 3: Non-empty file check](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew) · [Chapter 10: Create a private temporary directory](./10_snapshot.md#_10-2-create-a-private-configuration-archive)

Run the staging request only after the paths above check out. The subshell keeps your token out of your ongoing shell environment. The separate config home keeps the test account, keys, and certificates away from the production ones.

```bash
(
  set +x
  set -eu
  umask 077
  test -d "$stage_home"
  unset CF_Key CF_Email CF_Account_ID
  unset CERT_HOME CA_HOME DOMAIN_CONF DOMAIN_PATH
  read -r -s -p 'Cloudflare token for this origin: ' CF_Token
  printf '\n'
  read -r -p 'Cloudflare Zone ID: ' CF_Zone_ID
  test -n "$CF_Token" && test -n "$CF_Zone_ID" || exit 1
  export CF_Token CF_Zone_ID
  domain_args=()
  for name in "${cert_names[@]}"; do
    domain_args+=(-d "$name")
  done
  "$acme_home/acme.sh" --home "$acme_home" --config-home "$stage_home" \
    --accountconf "$stage_home/account.conf" --server letsencrypt_test \
    --issue --dns dns_cf --keylength ec-384 "${domain_args[@]}"
)
```

1. The subshell uses the private file and trace settings covered earlier. `test -d` checks that the scratch directory exists. The `unset` lines clear any inherited Cloudflare credentials or ACME path overrides that could interfere with this run. The first prompt also hides the token. `test -n` checks that both values are nonempty, and `exit 1` ends the subshell with an error if either is blank. [Chapter 10: Subshell and private file settings](./10_snapshot.md#_10-2-create-a-private-configuration-archive) · [Chapter 10: Nonempty input](./10_snapshot.md#_10-3-restore-the-files-you-need) · [Chapter 14: Enter credentials](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)
2. The `for` loop builds `domain_args` with a separate `-d` for each name. Quoted `"${domain_args[@]}"` passes every element as its own argument and keeps the order.
3. `--home` points to the installed client and plugins. `--config-home` saves staging state under the temporary directory, and `--accountconf` explicitly puts its account configuration there. `--server letsencrypt_test` selects the test CA, and `--dns dns_cf` uses the Cloudflare DNS plugin. The issue, domain, and key flags follow Chapter 14. [Chapter 14: Certificate issue](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns)

Look for successful issuance and TXT record cleanup. A fresh staging account exercises the DNS hook even when the production CA still has a valid authorization from an earlier issuance. The test creates an ECC certificate in the isolated directory. Keep serving the existing production certificate.

[Let's Encrypt challenge types](https://letsencrypt.org/docs/challenge-types/) · [Let's Encrypt staging environment](https://letsencrypt.org/docs/staging-environment/) · [acme.sh options](https://github.com/acmesh-official/acme.sh/wiki/Options-and-Params)

### Switch production renewal to Cloudflare DNS-01

With `CF_Zone_ID` set, the `dns_cf` plugin saves the token and Zone ID in the certificate's domain configuration when it creates the challenge record. A production issuance can reuse an existing authorization and skip that plugin step. The in-place migration below uses the settings that a successful staging challenge already saved. It depends on the current plugin's file format and only applies when the source, destination, and expected settings pass the checks.

Wait until any running `acme.sh` job finishes before updating the file. Run this in the same terminal after the successful staging issue. It makes a private backup and replaces the production configuration in one step after validation. The live CA, names, renewal schedule, existing certificate and install/reload settings are preserved.

```bash
(
  set +x
  set -eu
  umask 077
  test -s "$stage_conf"
  test -s "$live_conf"
  test ! -L "$live_conf"
  LC_ALL=C grep -Iq . "$stage_conf"
  LC_ALL=C grep -Iq . "$live_conf"
  if LC_ALL=C grep -Uq $'\r' "$stage_conf" "$live_conf"; then
    printf '%s\n' 'Expected Linux text files with LF line endings.' >&2
    exit 1
  fi

  mode_pattern="Le_Webroot='dns_cf(,dns_cf)*'"
  token_pattern="CF_Token='[A-Za-z0-9_-]+'"
  zone_pattern="CF_Zone_ID='[0-9A-Fa-f]{32}'"
  live_api="Le_API='https://acme-v02.api.letsencrypt.org/directory'"
  grep -qxE "$mode_pattern" "$stage_conf"
  grep -qxE "$token_pattern" "$stage_conf"
  grep -qxE "$zone_pattern" "$stage_conf"
  grep -qxF "$live_api" "$live_conf"

  backup="$(mktemp "$live_conf.before-dns01.XXXXXX")"
  cp -- "$live_conf" "$backup"
  updated="$(mktemp "$live_conf.new.XXXXXX")"
  trap 'rm -f -- "$updated"' EXIT
  awk '!/^(Le_Webroot|CF_Token|CF_Zone_ID|CF_Account_ID)=/' \
    "$live_conf" > "$updated"
  grep -xE "$mode_pattern|$token_pattern|$zone_pattern" \
    "$stage_conf" >> "$updated"
  if ! bash -n "$updated" 2>/dev/null; then
    printf '%s\n' 'The updated ACME configuration did not pass its syntax check.' >&2
    exit 1
  fi
  chmod 600 "$backup" "$updated"
  mv -- "$updated" "$live_conf"
  printf 'Private backup: %s\n' "$backup"
  grep -E '^Le_(Webroot|API|NextRenewTimeStr)=' "$live_conf"
)
```

1. The first tests require both files to contain data and reject a symbolic link at the production path with `test ! -L`. `LC_ALL=C` gives the checks a byte-oriented locale. `grep -I` ignores binary input and `-q` checks for a match without printing it. `$'\r'` is Bash's notation for a carriage return. `-U` asks grep to read bytes verbatim on platforms that translate line endings. On Debian, grep already reads the input this way. The error message goes to standard error via `>&2`. [Chapter 14: Symlink and file checks](./14_second_vitepress_origin.md#_14-2-configure-the-standby-nginx-site) · [Debian grep options](https://manpages.debian.org/bookworm/grep/grep.1.en.html)
2. The next checks require the expected hook, a token, a Zone ID, and the live Let's Encrypt URL. `-x` requires a match on the entire line. The quiet checks use extended patterns for the saved DNS settings and a fixed string for the CA URL. [Chapter 13: `grep -E`](./13_ssh_key_login.md#_13-4-disable-ssh-passwords-and-test-again) · [Chapter 13: `grep -F`](./13_ssh_key_login.md#_13-3-test-key-login-before-disabling-passwords)
3. The two `mktemp` commands make uniquely named files next to `live_conf`. `cp` saves the original contents to the backup. `trap … EXIT` schedules removal of only the temporary edit file when the subshell exits. `awk` passes through the lines that do not match the old DNS settings, and `>` writes them into the temporary file. The matching lines from staging are appended using `>>`. The coreutils delimiter `--` marks the end of options before filenames. [Chapter 3: Temporary files and cleanup](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user)
4. `bash -n` checks shell syntax without running the configuration. `2>/dev/null` discards the parser's error output so it cannot display a token. After the check, `chmod 600` protects both files and `mv` replaces the production config using the validated file from the same directory. The final `grep` displays only the validation method, CA and next renewal date. [Bash manual](https://manpages.debian.org/bookworm/bash/bash.1.en.html) · [Chapter 13: Private file modes](./13_ssh_key_login.md#install-the-public-key-on-the-vps)

If a check fails, stop and verify the correct account, CA, and domain paths. Keep the backup private. After checking the result, remove the staging directory you created because it contains a token copy and staging private keys. The printed `Le_API` line should show the live Let's Encrypt URL and `Le_Webroot` should contain only `dns_cf`, once or repeated for multiple names.

### Check the existing scheduler and install hook

- Under the original issuing account, run `crontab -l` and look for `acme.sh --cron` pointing to that account's production home. Run `systemctl is-active cron` and look for `active`. [Chapter 3: Inspect the cron entry](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) · [Chapter 2: Check a service's state](./02_nginx.md#_2-1-install-nginx-and-verify-default-page)
- Inspect the existing install paths locally with `grep -E '^Le_Real(Key|FullChain)Path=' "$live_conf"`. The expression selects the private-key and certificate-chain paths at the start of their lines. Check that these are the files nginx uses and that this account can replace them. `grep -q '^Le_ReloadCmd=' "$live_conf"` checks for a saved reload hook without printing it. The normal account uses the narrow non-interactive sudo rule from Chapter 3, while the root account can reload nginx directly. [Chapter 3: Nginx reload permission](./03_cert.md#_3-7-allow-passwordless-nginx-reload-required-for-cron)
- After the renewal is due, confirm that the scheduler obtained a new certificate and nginx is presenting that certificate. Check each origin directly with the correct HTTPS hostname, since a request through Cloudflare shows Cloudflare's edge certificate.

Staging issuance succeeded on both origins, and we checked their live renewal settings and cron entries. Verify the first scheduled production renewal and nginx reload when each certificate comes due.

[Cloudflare DNS hook source](https://github.com/acmesh-official/acme.sh/blob/master/dnsapi/dns_cf.sh) · [acme.sh renewal and install implementation](https://github.com/acmesh-official/acme.sh/blob/master/acme.sh)

## 15.3 Configure primary-first failover

### Create the HTTPS monitor and two pools

Repeat the [direct HTTPS test from Chapter 14](./14_second_vitepress_origin.md#_14-4-enable-https-and-verify-it-directly) against both origins. Use each VPS's own address and the `www.curvature.blog` hostname so TLS verifies the certificate Cloudflare will see. Continue when both return `200`.

In the Cloudflare dashboard, open **Load Balancing** for the domain. If this is your first load balancer, review the add-on terms before enabling it.

1. Under **Monitors → Create monitor**, choose **HTTPS**, method **GET**, path `/`, and port `443`. Set the **Host** request header to `www.curvature.blog` and the expected status to `200`. Leave redirect following off and certificate verification on. Cloudflare uses that Host value for TLS SNI, so it can validate the correct certificate even though the endpoints are IP addresses.
2. Under **Pools → Create pool**, create `blog-primary` with only the primary IP as its endpoint. Attach the HTTPS monitor, set **Health Threshold** to `1`, pick a suitable health check region, and save.
3. Create `blog-standby` with only the standby IP and the same monitor and threshold. Check **Health** and **Endpoint Health** for both pools. Wait for the first probe results and confirm both are healthy before directing public traffic to them.

[Cloudflare monitor and pool setup](https://developers.cloudflare.com/load-balancing/get-started/quickstart/#confirm-pool-health) · [Cloudflare TLS health check behavior](https://developers.cloudflare.com/load-balancing/troubleshooting/common-error-codes/#tls-unrecognized-name-error)

### Put the proxied load balancer on www

In **SSL/TLS**, verify the edge certificate for `www.curvature.blog` is active and select **Full (strict)** for origin connections. This makes Cloudflare validate the origin's certificate. If applying the mode zone-wide, first check the certificates on any other proxied hostnames in the zone. Clients that need a direct connection to a specific VPS should already use a direct IP or a separate DNS-only hostname.

1. On **Load Balancing**, select **Create load balancer → Public load balancer**. Enter `www.curvature.blog` and set the cloud to **Proxied**.
2. Add `blog-primary` first and `blog-standby` second. Select `blog-standby` as the **Fallback Pool**, set **Traffic Steering** to **Off** for ordered failover, and leave session affinity off for this static site. The standby receives normal failover traffic when it is healthy and the primary is unavailable. The fallback designation also makes it the last resort if both pools are unhealthy.
3. Review the pools and monitor one last time, then select **Save and Deploy**. Visit `https://www.curvature.blog/` and a nested blog page. Check the public response and then perform the controlled test in section 15.5.

Keep the original DNS-only `www` A record pointing to the primary. The active load-balancer record takes precedence for the same hostname. If you need to roll back and the primary is healthy, disable the load balancer to serve the existing record again. Allow for cached DNS answers during cutover or rollback.

[Full (strict) mode](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) · [Cloudflare active/passive example](https://developers.cloudflare.com/load-balancing/load-balancers/common-configurations/) · [DNS record priority and rollback](https://developers.cloudflare.com/load-balancing/load-balancers/dns-records/)

## 15.4 Redirect the bare domain to www

This setup uses a redirect at Cloudflare so the bare domain works even when the primary VPS is offline. In **DNS → Records**, use a **Proxied** A record named `@` with the documentation address `192.0.2.1` for an apex that only redirects. The redirect answers at Cloudflare before any origin is needed. If the apex already serves another application, review that setup before replacing its records.

In **Rules → Overview → Create rule → Redirect Rule**, select **Wildcard pattern** and use the following values. The second wildcard capture is everything after the first slash because the first wildcard accounts for the optional `s` in `http*`.

| Field | Value |
| --- | --- |
| Request URL | `http*://curvature.blog/*` |
| Target URL | `https://www.curvature.blog/${2}` |
| Status code | `302` during testing, then `301` |
| Preserve query string | Enabled |

Select **Deploy**. If the wildcard editor warns about proxying `http`, confirm that the `@` record for your actual domain is proxied, then choose **Ignore and deploy rule anyway**.

From your computer, test a nested page that exists on your blog, with a query string. These commands follow redirects and show the headers from each response.

::: code-group

```bash [Bash]
curl -sSIL 'http://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
curl -sSIL 'https://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
```

```powershell [PowerShell]
curl.exe -sSIL 'http://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
curl.exe -sSIL 'https://curvature.blog/vps_build/14_second_vitepress_origin?check=1'
```

:::

These tests combine the earlier HEAD and redirect options to show the response headers at both the apex and the destination. The quoted URLs keep the query as part of the same argument. [Chapter 2: curl `-sS`](./02_nginx.md#_2-1-install-nginx-and-verify-default-page) · [Chapter 3: Follow redirects](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) · [Chapter 4: HEAD requests](./04_https.md#_4-5-verify-tls-1-3-http-2-in-practice)

Look for a `302` with a `Location` on `https://www.curvature.blog` that keeps the path and query string, followed by `200`. Once both tests pass, switch to `301` and repeat them. Browsers can cache a permanent redirect. After enabling the permanent rule, we verified a `301` followed by `200` with the original query string.

[Cloudflare apex-to-www redirect](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/) · [Redirect settings and cache behavior](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/) · [Cloudflare redirect-only DNS guidance](https://developers.cloudflare.com/fundamentals/manage-domains/redirect-domain/)

## 15.5 Test failover and recovery

1. Open the nginx access log on both origins, using the path for the blog's nginx server block if it differs from the Debian default. On each VPS, run `sudo tail -n0 -F /var/log/nginx/access.log`. `-n0` skips older lines and `-F` keeps watching the filename even if log rotation replaces the file. Press **Ctrl+C** when finished. [Debian tail manual](https://manpages.debian.org/bookworm/coreutils/tail.1.en.html) · [nginx access_log directive](https://nginx.org/en/docs/http/ngx_http_log_module.html#access_log)
2. From your workstation, make a request through the public `www` URL and find its unique marker in the primary log. Use a fresh marker for each request.
3. In Cloudflare **Load Balancing → Pools**, turn off the **Enabled** switch for `blog-primary`. Keep the standby pool enabled. Request the same public URL with a new marker and confirm `200` and a matching request in the standby log.
4. Turn **Enabled** back on for the primary pool. Wait for it to return to Healthy, then verify a request with a third marker reaches the primary again.

Run this from your computer once per test request.

::: code-group

```bash [Bash]
read -r -p 'Probe label (baseline, standby, or restored): ' probe
curl -sS -D - -o /dev/null \
  "https://www.curvature.blog/?failover_probe=${probe}-$(date +%s)"
```

```powershell [PowerShell]
$Probe = Read-Host 'Probe label (baseline, standby, or restored)'
$Stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
curl.exe -sS -D - -o NUL "https://www.curvature.blog/?failover_probe=${Probe}-$Stamp"
```

:::

Both examples append a label and a timestamp to the request URL. Bash `$(date +%s)` inserts seconds since the Unix epoch. PowerShell's `ToUnixTimeMilliseconds()` supplies milliseconds. The new curl option `-D` writes the response headers to a file. Its `-` argument sends them to the terminal instead. The body goes to the same discard destination used in Chapter 9. [Chapter 9: curl output options](./09_fallbacks.md#_9-1-stage-nginx-on-loopback) · [Chapter 9: Windows input and NUL](./09_fallbacks.md#_9-2-verify-both-services-through-xray-on-4433) · [Chapter 14: Bash prompts](./14_second_vitepress_origin.md#_14-3-issue-the-initial-certificate-through-porkbun-dns) · [Debian date reference](https://manpages.debian.org/bookworm/coreutils/date.1.en.html)

Enter `baseline` on the first run, `standby` on the second, and `restored` on the third. If `cf-cache-status` shows `HIT`, Cloudflare may have served the response at the edge. Use a URL that bypasses your cache rules for this test and look for its marker in the origin log. In our drill, both origins logged successful `200` probes as Cloudflare switched from primary to standby and back.

[Cloudflare planned endpoint rotation](https://developers.cloudflare.com/load-balancing/additional-options/planned-maintenance/#immediate-rotation)

The pool-switch drill verifies that either origin can serve the blog and that traffic returns to the primary. A separate maintenance drill can confirm monitor-driven failover. Keep both pools enabled, take the primary web endpoint out of service during a planned window, and wait for the monitor to mark it unhealthy. Use the same origin-log checks, restore the endpoint, and confirm that the primary becomes healthy and serves requests again. That monitor-driven drill is a follow-up check.
