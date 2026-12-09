# 11. Automating VitePress via GitHub Actions

Build the VitePress site from the repository and publish the generated files to the primary nginx origin for `www.curvature.blog`. The current `.github/workflows/deploy.yml` builds the site once and gives each origin job the same artifact. For one origin, use the primary job and its [restricted deployment setup](./14_second_vitepress_origin.md#_14-5-restrict-the-deployment-account-and-pin-the-host-key).

## 11.1 Update VitePress config for root hosting

For a site served at the root of its domain, set `base: '/'` in `VitePress/docs/.vitepress/config.mts` or keep the default root base. A project site served from a URL subdirectory requires the matching base path. In this repository the base is explicitly `/`. [VitePress base setting](https://vitepress.dev/reference/site-config#base)

## 11.2 Generate a dedicated deployment SSH key

Use the [Windows or Linux key instructions in Chapter 13](./13_ssh_key_login.md#_13-2-make-an-ssh-key-in-windows-linux-and-install-its-public-half) to generate a separate Ed25519 pair for the runner. Choose its own filename outside the repository. Press Enter at both passphrase prompts for this dedicated automation key so the runner can load it unattended. The `.pub` file goes to the deployment account on the VPS. The private key goes in its GitHub secret.

## 11.3 Add the Public Key to the VPS (and fix E212 error)

Use [Chapter 14's `blogdeploy` setup](./14_second_vitepress_origin.md#_14-5-restrict-the-deployment-account-and-pin-the-host-key) to install the public key with an `rrsync` restriction to the blog's deployment directory and record the server's SSH host key.

If Vim reports `E212: Can't open file for writing`, check that the deployment account's `.ssh` directory exists and its ownership and mode are correct. [SSH file ownership and permissions](./13_ssh_key_login.md#install-the-public-key-on-the-vps)

## 11.4 Configure GitHub Secrets securely

In the repository on GitHub, open **Settings → Secrets and variables → Actions → Secrets → New repository secret**. In `.github/workflows/deploy.yml`, find the four `secrets.…` references for the origin job you are setting up. Save one secret under each exact name.

| Input | Value |
| --- | --- |
| Host | The origin's direct SSH IP address or hostname |
| Port | The origin's SSH port |
| Deploy key | The complete private automation key, including both OpenSSH markers and the original line breaks |
| Host key | The `ssh-ed25519` type and base64 public host key obtained from the trusted VPS console or an already verified SSH session |

The job connects as `blogdeploy` and verifies the server's host key before uploading. [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)

## 11.5 The GitHub Actions Workflow

From a terminal at the repository root, build locally before publishing. Use the Node version selected in `.github/workflows/deploy.yml`.

```bash
cd VitePress
npm ci
npm run docs:build
test -s docs/.vitepress/dist/index.html
```

In the `VitePress` directory, `npm ci` makes a clean install from the versions in `package-lock.json`. `npm run docs:build` runs the script named `docs:build` in `package.json`. The `test -s` check from [Chapter 3](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew) now checks the generated home page. [npm clean installs](https://docs.npmjs.com/cli/v11/commands/npm-ci/) · [GitHub Actions workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)

The build emits the files under `VitePress/docs/.vitepress/dist/`. The workflow's `build` job uploads that directory as the `vitepress-site` artifact. The primary deployment job waits for `build`, downloads the artifact, and copies its contents over the pinned SSH connection into the directory allowed by `rrsync`. [GitHub workflow artifacts](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts)

In GitHub, open **Actions → Deploy VitePress to VPS → Run workflow** and choose the input corresponding to the primary. Open the run to check the build and primary deploy results. Pushes to `main` also trigger primary deployment. For a standby and a test of the shared artifact on both origins, follow [Chapter 14](./14_second_vitepress_origin.md#_14-6-publish-the-same-build-to-both-origins).

## 11.6 Fix Nginx displaying the wrong page

If the Debian welcome page still appears after a successful deploy, [inspect the active nginx configuration](./02_nginx.md#_2-3-add-a-server-block-for-your-domain) to find the file with the applicable `server_name` and `root`. Point `root` at the directory that received the build and set `index index.html;` so nginx serves VitePress's homepage. Then [test and reload nginx](./04_https.md#_4-4-test-nginx-config-and-reload).

## 11.7 Fix Nginx 404 errors for Clean URLs

A VitePress page such as `/vps_build/01_users` is generated as `vps_build/01_users.html`. To serve extensionless requests, update `location /` of the active VitePress site:

```nginx
location / {
    try_files $uri $uri/ $uri.html =404;
}
```

The lookup keeps directory index routes, tries the generated HTML, and returns `404` for a missing page. When you also want VitePress to generate extensionless links, enable `cleanUrls: true` in its config after the nginx rule is active. [nginx `try_files` examples](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files) · [VitePress clean URLs](https://vitepress.dev/reference/site-config#cleanurls)

[Test and reload nginx](./04_https.md#_4-4-test-nginx-config-and-reload), then request a nested page such as `https://www.curvature.blog/vps_build/01_users`. Expect `200` from an existing page and `404` from a missing one.

## 11.8 Quick checklist for this stage

Confirm that the build succeeds, the deployment job accepts the pinned host key, and the primary origin serves the correct homepage and a nested page.
