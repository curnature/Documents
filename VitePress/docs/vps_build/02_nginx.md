# 2. nginx: HTTP site first, then HTTPS

Set up a simple site on the primary Debian VPS first. The examples use `www.curvature.blog` and `/var/www/html`. For another domain, use your own hostname and point it at the VPS. [nginx beginner's guide](https://nginx.org/en/docs/beginners_guide.html)

## 2.1 Install nginx and verify default page

Log in to the VPS as the administrator from [Chapter 1](./01_users.md#_1-1-create-a-non-root-user). Install nginx and check it from the VPS itself.

```bash
sudo apt update
sudo apt install nginx curl
systemctl is-active nginx
curl -fsS http://127.0.0.1/
```

The package install adds nginx and the `curl` HTTP client. `systemctl is-active nginx` checks whether the service is running. In `curl -fsS`, `-f` treats an HTTP error such as `404` as a failure, `-s` hides the progress meter, and `-S` keeps errors visible in silent mode. The loopback address `127.0.0.1` sends the request to the VPS itself. [curl command-line manual](https://curl.se/docs/manpage.html)

Expect `active` and a page containing `Welcome to nginx!` on a fresh install. Allow inbound HTTP on TCP port 80 in the provider firewall and on Debian if either firewall applies. Confirm that the welcome page also loads from your computer using the VPS's public address. [Firewall checklist](./index.md#_0-5-firewall-provider-rule-check)

## 2.2 Basic website file layout

In nginx, `root` names the directory holding the site's files. `index` tells nginx what file to serve for a directory request such as `/`. The Debian package creates a welcome page named `index.nginx-debian.html` in `/var/www/html`. For this site, put your own page in `index.html`.

On a fresh VPS, create a test page with:

```bash
printf '%s\n' '<!doctype html><title>Origin test</title><h1>Primary origin ready</h1>' \
  | sudo tee /var/www/html/index.html >/dev/null
```

`printf '%s\n'` prints the HTML text and a newline. `tee` reads the piped text and writes it to the named file with `sudo` privileges. `>/dev/null` discards its duplicate terminal output. [Debian tee manual](https://manpages.debian.org/bookworm/coreutils/tee.1.en.html)

If that file already holds your site, keep it and use its existing content for the checks below. [Debian nginx package setup](https://browse.dgit.debian.org/nginx.git/tree/debian/nginx-common.postinst)

## 2.3 Add a server block for your domain

Open `sudo nano /etc/nginx/sites-available/primary-blog`. `nano` opens the named file in a terminal editor. Press **Ctrl+O**, then **Enter** to save, and **Ctrl+X** to exit. On Debian, nginx includes files from `sites-enabled` in its existing `http` configuration. Enter the `server` block directly in the site file. [Debian nano manual](https://manpages.debian.org/bookworm/nano/nano.1.en.html)

```nginx
server {
    listen 80;
    server_name www.curvature.blog;
    root /var/www/html;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

`listen 80` opens the HTTP listener and `server_name` selects this site for the named request. Inside `location /`, `try_files` checks for a matching file (`$uri`) or directory (`$uri/`) under `root`. `=404` sets the response if both checks fail. [nginx core directives](https://nginx.org/en/docs/http/ngx_http_core_module.html)

Enable the site, then test and reload. On a fresh VPS, the conditional below disables the welcome-site symlink if the package enabled it.

```bash
sudo ln -s /etc/nginx/sites-available/primary-blog /etc/nginx/sites-enabled/primary-blog
if [ -L /etc/nginx/sites-enabled/default ]; then
  sudo unlink /etc/nginx/sites-enabled/default
fi
sudo nginx -t && sudo systemctl reload nginx
```

`ln -s` creates a symbolic link from the enabled path to the site file. The shell's `[ -L … ]` test checks for a symbolic link before `unlink` removes the default entry. `nginx -t` validates the configuration and checks that its referenced files can open. The same [reload pattern as SSH](./01_users.md#_1-2-switch-ssh-login-port) then applies it to nginx. [nginx command-line options](https://nginx.org/en/docs/switches.html)

For a site already configured in `/etc/nginx/nginx.conf` or another active file, edit the existing `server` block. Use `sudo nginx -T` to find which file defines it. The capital `-T` also prints the configuration files that nginx loaded. [nginx configuration structure](https://nginx.org/en/docs/beginners_guide.html#conf_structure)

## 2.4 Verify domain works (common pitfall)

From the VPS, check that the correct site responds when you supply the hostname.

```bash
curl --noproxy '*' -fsS -H 'Host: www.curvature.blog' http://127.0.0.1/
```

`--noproxy '*'` connects directly even if your shell has a proxy configured. `-H` adds the HTTP `Host` header so nginx selects the named site on the local listener. [curl command-line manual](https://curl.se/docs/manpage.html)

Expect the test page or your existing site's content. In your authoritative DNS, set the `www` A record to the primary VPS's public IPv4 address. If you also publish an AAAA record, add `listen [::]:80;` to the server block, allow IPv6 HTTP traffic in both firewalls, and test again after reloading. After the DNS change, open `http://www.curvature.blog/` from your computer.

## 2.5 Common problems we encountered (and fix)

- **The hostname shows the wrong page.** Check `server_name`, the active config in `sudo nginx -T`, and which `root` and `index` that block specifies.
- **The VPS responds locally but your computer times out.** Check the DNS address and whether both firewalls allow the public HTTP listener. Run `sudo ss -lntp 'sport = :80'` on Debian. The expression `sport = :PORT` selects sockets whose local port matches `PORT`, here `80`. The quotes pass the filter to `ss` as one argument. [Socket check options](./01_users.md#_1-2-switch-ssh-login-port)
- **The page returns `403`.** Check read access to the file and traverse permission on every parent directory. The Debian nginx worker normally runs as `www-data`.

## 2.6 Upgrade to HTTPS (high-level plan)

Once the hostname serves the right page, [issue the certificate in Chapter 3](./03_cert.md#_3-4-issue-certificate-using-webroot-mode). Use its HTTP challenge location in the port-80 block if you are renewing through HTTP-01.

## 2.7 HTTPS server block skeleton (for later)

Use [Chapter 4's HTTPS server blocks](./04_https.md#_4-2-the-complete-https-server-block) after the certificate is installed. That chapter handles the redirect and the TLS and HTTP/2 listeners.

## 2.8 Quick checklist for this stage

You should be able to request your page by hostname both locally and from your computer. Confirm `nginx -t` succeeds and that you know which site file and document root are active before moving on to HTTPS.
