# 4. nginx modern TLS settings (TLS 1.3 / HTTP2 / X25519)

Add HTTPS to the HTTP site from [Chapter 2](./02_nginx.md), using the certificate installed in [Chapter 3](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew). This example serves `www.curvature.blog`.

## 4.1 Prepare cert paths

Use the installed key and chain paths from Chapter 3 in your nginx configuration. Before reloading, check the certificate's dates and hostname and confirm the key has mode `600`. [Check the installed certificate](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew) · [Check file permissions](./03_cert.md#_3-8-restrict-permissions-again-crucial-for-security)

## 4.2 The Complete HTTPS Server Block

Replace the HTTP-only `server` block in `/etc/nginx/sites-available/primary-blog` with the two blocks below. If your site is already defined elsewhere, edit that file instead. Keep the HTTP challenge location when this host uses [HTTP-01 renewals](./03_cert.md#_3-3-prepare-webroot-permissions-crucial-step). The redirect belongs inside `location /` so nginx can serve HTTP-01 files directly over port 80. A site using DNS-01 can use the redirect without that challenge location.

```nginx
server {
    listen 80;
    server_name www.curvature.blog;

    location ^~ /.well-known/acme-challenge/ {
        root /var/lib/acme-http;
        try_files $uri =404;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name www.curvature.blog;
    root /var/www/html;
    index index.html;

    ssl_certificate /etc/nginx/cert/www.curvature.blog.fullchain.cer;
    ssl_certificate_key /etc/nginx/cert/www.curvature.blog.key;
    ssl_protocols TLSv1.3;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

`return 301` sends a permanent redirect. `$host` carries the hostname and `$request_uri` preserves the original path and query string. On the HTTPS listener, `ssl` enables TLS. `ssl_certificate` and `ssl_certificate_key` point to the certificate chain and key, and `ssl_protocols TLSv1.3` selects the TLS version. [nginx redirect directive](https://nginx.org/en/docs/http/ngx_http_rewrite_module.html#return)

- Run `sudo nginx -v` to check the version. On nginx 1.25.1 and newer, use `listen 443 ssl;` followed by a separate `http2 on;` directive. The older listen syntax in the example works on Debian's nginx 1.22 series. [nginx HTTP/2 reference](https://nginx.org/en/docs/http/ngx_http_v2_module.html)
- If DNS advertises IPv6, add the matching `listen [::]:80;` and `listen [::]:443 ssl http2;` lines, or `listen [::]:443 ssl;` with `http2 on;` on newer nginx. Ensure both firewalls allow the intended public traffic. [Firewall checklist](./index.md#_0-5-firewall-provider-rule-check)
- If multiple TLS sites share the same listener, check the default server's `ssl_protocols` because its protocol setting is used during the handshake. OpenSSL can negotiate supported key-exchange groups such as X25519 using the defaults. [nginx TLS directives](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)

If the site's active HTTP-01 setup still uses a different challenge root, keep that path in the HTTP block. Add the extensionless fallback to `location /` when the site hosts [VitePress clean URLs](./11_vitepress_deploy.md#_11-7-fix-nginx-404-errors-for-clean-urls).

## 4.3 Common problem we encountered: `no cipher match`

This error can occur if a TLS 1.3 suite such as `TLS_AES_256_GCM_SHA384` is put in `ssl_ciphers`, which selects the suites for older TLS protocol versions. The example uses nginx and OpenSSL's built-in TLS 1.3 settings. If a previous configuration added an incompatible `ssl_ciphers` line, remove it from the affected block and rerun the syntax test. [nginx OpenSSL configuration directives](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_ciphers)

## 4.4 Test nginx config and reload

Run these on the VPS using [the nginx test and reload pattern](./02_nginx.md#_2-3-add-a-server-block-for-your-domain).

```bash
sudo nginx -t && sudo systemctl reload nginx
```

For a public HTTPS origin, allow TCP 443 in the provider and Debian firewalls. Keep TCP 80 if you use the HTTP redirect or HTTP-01. Check from your computer before closing the session. [Host firewall setup](./16_audit_and_harden.md#_16-3-add-a-host-firewall-with-timed-rollback)

## 4.5 Verify TLS 1.3 + HTTP/2 in practice

From your computer, check the redirect, the certificate, and the negotiated protocol. In Windows PowerShell, use `curl.exe` in place of `curl` to select the curl executable explicitly.

```bash
curl -I http://www.curvature.blog/
curl --tlsv1.3 --tls-max 1.3 -vI https://www.curvature.blog/
```

`-I` makes a HEAD request and prints the response headers. `-v` also shows connection details, including TLS. `--tlsv1.3` requires at least TLS 1.3, and `--tls-max 1.3` caps the version at 1.3.

Expect the HTTP request to return a `301` to the HTTPS URL. The second request should validate the certificate, negotiate TLS 1.3, and return `200`. A curl build with `HTTP2` in its feature list should report `HTTP/2` and ALPN `h2`. On a site behind Cloudflare, public requests test the Cloudflare edge. To check the origin directly, use [the direct HTTPS test in Chapter 14](./14_second_vitepress_origin.md#_14-4-enable-https-and-verify-it-directly). [curl reference](https://curl.se/docs/manpage.html)

To check X25519 explicitly, use OpenSSL 3 from a machine that can reach the origin. Use the [same Bash prompt as Chapter 3](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) to enter the origin's IPv4 address or direct DNS hostname. `-servername` supplies the TLS server name, `-verify_hostname` checks that name against the certificate, and `-verify_return_error` makes verification errors fail the handshake.

```bash
read -r -p 'Origin IPv4 address or direct hostname: ' origin
openssl s_client -brief -tls1_3 -groups X25519 -connect "$origin:443" \
  -servername www.curvature.blog -verify_hostname www.curvature.blog \
  -verify_return_error </dev/null
```

`openssl s_client` opens a diagnostic TLS connection to the address and port given by `-connect`. `-brief` prints a short summary. `-tls1_3` limits the protocol to TLS 1.3, and `-groups X25519` offers that key-exchange group. `</dev/null` gives the command empty input so it can finish after the diagnostic connection.

Expect `Protocol version: TLSv1.3`, `Verification: OK`, and an X25519 temporary key in the output. [OpenSSL s_client reference](https://docs.openssl.org/3.0/man1/openssl-s_client/)

## 4.6 Quick checklist for this stage

Confirm HTTPS loads with a trusted certificate, HTTP redirects for normal requests, and the HTTP challenge URL is still reachable if you use it for renewal.
