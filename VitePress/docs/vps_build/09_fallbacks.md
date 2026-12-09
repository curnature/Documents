# 9. Share HTTPS port 443 with nginx

This layout uses one public TCP listener for a VPS that runs both Xray and the blog. Xray listens on port `443`. Normal browser and Cloudflare HTTPS connections go to nginx, which serves the site on `127.0.0.1:8443`. Authenticated Xray clients use the same public port and their own client profile.

A restart of the public listener can briefly interrupt access to this origin. On a VPS in the blog's Cloudflare pair, verify the other origin is healthy before taking this one out of rotation. Start with a working HTTPS site and a tested Xray profile on `4433`. [Chapter 4: HTTPS](./04_https.md) · [Chapter 6: Xray client and server setup](./06_reality.md) · [Chapter 15: Cloudflare failover](./15_cloudflare_dns_renewal.md)

## 9.1 Stage nginx on loopback

Keep the current public nginx listener while preparing and testing the loopback listener. Open a direct SSH session, keep provider console access available, and save private copies of the active nginx and Xray configuration files. Identify the processes that currently own the relevant ports.

```bash
sudo ss -ltnp '( sport = :443 or sport = :4433 or sport = :8443 )'
```

Use the [same port filter as Chapter 2](./02_nginx.md#_2-5-common-problems-we-encountered-and-fix). Here `or` joins three port matches and the parentheses group them into one filter. [Debian ss filters](https://manpages.debian.org/bookworm/iproute2/ss.8.en.html)

In the existing nginx HTTPS server block for `www.curvature.blog`, add a second listener for loopback. On Debian 12's nginx 1.22, it looks like this when the site uses HTTP/2.

```nginx
listen 127.0.0.1:8443 ssl http2;
```

Keep the existing server name, certificate, document root, and route settings. Use the HTTP/2 syntax appropriate for your nginx version. Test and reload nginx, then make an HTTPS request on the VPS.

```bash
sudo nginx -t && sudo systemctl reload nginx &&
  curl --noproxy '*' -fsS --connect-to www.curvature.blog:443:127.0.0.1:8443 \
    -o /dev/null -w 'HTTP %{http_code}\n' https://www.curvature.blog/
```

The [nginx syntax check and reload](./04_https.md#_4-4-test-nginx-config-and-reload) must both pass before curl runs. Keep the [HTTP check options from Chapter 2](./02_nginx.md#_2-4-verify-domain-works-common-pitfall) and add these options.

- `--connect-to HOST:PORT:NEW_HOST:NEW_PORT` matches the URL's host and port, then opens the connection to the new host and port. Here it connects to `127.0.0.1:8443` while still requesting `www.curvature.blog` and verifying the certificate for that name.
- The [output option `-o`](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) now points to `/dev/null` to discard the response body. `-w 'HTTP %{http_code}\n'` prints the HTTP status after the request and ends the line with `\n`.

Expect `HTTP 200`. Check the homepage and a nested page to confirm nginx is serving VitePress. [nginx HTTP/2](https://nginx.org/en/docs/http/ngx_http_v2_module.html) · [curl options](https://curl.se/docs/manpage.html#--connect-to)

## 9.2 Verify both services through Xray on 4433

Keep Xray on `4433` and update only the target of its existing REALITY inbound. Merge these settings into `streamSettings.realitySettings`, keeping your existing client credentials and server names. Use `target` with the current configuration syntax and replace the older `dest` entry if present. `xver: 0` uses a plain connection to nginx without a PROXY protocol header.

```json
{
  "target": "127.0.0.1:8443",
  "xver": 0
}
```

Use the local address explicitly. The public blog hostname can resolve to Cloudflare or back to the public listener. Keep the client TLS server name as `www.curvature.blog` and confirm that the nginx certificate is valid for it. [Project X REALITY configuration](https://xtls.github.io/en/config/transports/reality.html#realityobject)

[Validate and restart Xray](./05_xray.md#_5-3-validate-and-restart). Look for `Configuration OK` and `active`. From Bash on your workstation, test normal HTTPS through Xray on `4433`, using the origin's directly reachable IPv4 address. The source must be allowed by the host and provider firewall rules for that port.

```bash
read -r -p 'Origin IPv4 address: ' origin_ip
curl --noproxy '*' -fsS --connect-to "www.curvature.blog:443:${origin_ip}:4433" \
  -o /dev/null -w 'HTTP %{http_code}\n' https://www.curvature.blog/
```

Use the [Bash prompt from Chapter 3](./03_cert.md#_3-1-install-acme-sh-under-a-normal-user) to store the address in `origin_ip`. This time `--connect-to` uses that address and the public test port `4433`. Braces around `${origin_ip}` mark the end of the variable name inside the quoted argument.

For the same test in Windows PowerShell, use the following commands.

```powershell
$OriginIp = Read-Host 'Origin IPv4 address'
curl.exe --noproxy '*' -fsS --connect-to "www.curvature.blog:443:${OriginIp}:4433" -o NUL -w 'HTTP %{http_code}\n' https://www.curvature.blog/
```

`Read-Host` shows the prompt and stores the entered address in `$OriginIp`. With `curl.exe` on Windows, `NUL` discards the body like `/dev/null` does on Debian. [PowerShell Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host)

Expect `200` with normal certificate verification. Also reconnect with the existing authenticated Xray client profile on `4433` and load a page. Continue after both tests pass. [Xray configuration test](https://xtls.github.io/en/document/command.html)

## 9.3 Move the public listener to Xray

1. Confirm the other origin is healthy and take this origin out of Cloudflare rotation if applicable. Verify that Xray's effective service account can bind `443`. The standard installer unit grants `CAP_NET_BIND_SERVICE` to its dedicated user.
2. Change the Xray inbound port from `4433` to `443` and test the updated config. Keep its target at `127.0.0.1:8443`. Delay the restart until nginx has released the public port.
3. Remove the public `443` listeners from the nginx site configuration on this origin, keeping the loopback listener. Check other enabled nginx server blocks for public `443` listeners too. Follow [the nginx check and reload](./04_https.md#_4-4-test-nginx-config-and-reload). Confirm with `sudo ss -ltnp 'sport = :443'` that there is no conflicting listener before restarting Xray. This filter now checks only port `443`. A graceful reload allows nginx workers to finish existing connections and a failed reload can leave the previous configuration active.
4. Restart Xray and check its status as shown in [Chapter 5](./05_xray.md#_5-3-validate-and-restart). Confirm Xray owns public TCP `443` and nginx still listens on `127.0.0.1:8443`. If a service fails, check `sudo journalctl -u xray -b -n 40 --no-pager` or the nginx journal for the original error. The added `-b` limits the log to this boot. Treat configuration excerpts and log identifiers as private.
5. Repeat the direct HTTPS test from your workstation, now mapping `www.curvature.blog:443` to the origin's `443`. Check a nested page as well. In a copy of the existing client profile, change the connection port to `443` and verify authenticated browsing. Use the origin's direct address or DNS-only hostname for that profile. [Chapter 12: Node profiles](./12_scaling.md)
6. Re-enable the origin in Cloudflare after direct tests pass. Wait for the monitor to show **Healthy** before repeating the failover check. Remove any temporary `4433` firewall rule after migrating the client profile.

[nginx reload behavior](https://nginx.org/en/docs/control.html#reconfiguration) · [Xray's systemd service](https://github.com/XTLS/Xray-install/blob/main/install-release.sh) · [Chapter 15: Failover checks](./15_cloudflare_dns_renewal.md)

## 9.4 Roll back if a service fails

Keep the second blog origin available while you recover this VPS. Stop Xray first so nginx can reclaim `443`. Restore the saved nginx configuration, validate it, reload it, and verify direct blog HTTPS. Restore the saved Xray configuration for `4433`, then test it, start it, and verify the original client profile. Return the origin to public rotation after the blog check passes.
