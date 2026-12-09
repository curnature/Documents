# 11. 使用 GitHub Actions 自动部署 VitePress {#_11-automating-vitepress-via-github-actions}

从仓库构建 VitePress 网站，把生成的文件发布到 `www.curvature.blog` 的主 nginx 源站。现有的 `.github/workflows/deploy.yml` 只构建一次，再让每个源站的部署作业使用同一份构建产物。如果只有一个源站，请使用主站部署作业和对应的[受限部署配置](./14_second_vitepress_origin.md#_14-5-restrict-the-deployment-account-and-pin-the-host-key)。

## 11.1 配置 VitePress 在域名根路径下托管 {#_11-1-update-vitepress-config-for-root-hosting}

如果网站部署在域名的根路径，可以在 `VitePress/docs/.vitepress/config.mts` 中设置 `base: '/'`，也可以沿用默认根路径。如果网站在 URL 的子路径下，`base` 需要与子路径对应。本仓库明确使用 `/`。[VitePress base 设置](https://vitepress.dev/reference/site-config#base)

## 11.2 生成专用的部署 SSH 密钥 {#_11-2-generate-a-dedicated-deployment-ssh-key}

按照[第 13 章的 Windows 或 Linux 步骤](./13_ssh_key_login.md#_13-2-make-an-ssh-key-in-windows-linux-and-install-its-public-half)，为 GitHub Actions 运行器生成一对独立的 Ed25519 密钥。在仓库之外为它选一个专用文件名。在两次密钥口令提示时直接按 Enter，以便自动部署时无需人工输入口令。将 `.pub` 文件中的公钥装到 VPS 的部署账户中，并将私钥填入 GitHub 的部署机密。

## 11.3 将公钥装到 VPS 并处理 E212 错误 {#_11-3-add-the-public-key-to-the-vps-and-fix-e212-error}

按[第 14 章的 `blogdeploy` 设置](./14_second_vitepress_origin.md#_14-5-restrict-the-deployment-account-and-pin-the-host-key)安装公钥，使用 `rrsync` 将权限限制在博客的部署目录内，并记录服务器的 SSH 主机公钥。

如果 Vim 报告 `E212: Can't open file for writing`，请确认部署账户的 `.ssh` 目录存在，而且所有者和权限正确。[SSH 文件所有权和权限](./13_ssh_key_login.md#install-the-public-key-on-the-vps)

## 11.4 安全地设置 GitHub Secrets {#_11-4-configure-github-secrets-securely}

在 GitHub 仓库中，打开 **Settings → Secrets and variables → Actions → Secrets → New repository secret**。在 `.github/workflows/deploy.yml` 中找到正在配置的源站作业所引用的四个 `secrets.…`。为每项保存一个机密，名称与引用完全一致。

| 输入项 | 要保存的值 |
| --- | --- |
| 主机 | 可以直接用于 SSH 的源站 IP 地址或主机名 |
| 端口 | 源站的 SSH 端口 |
| 部署密钥 | 完整的自动化部署私钥，保留两行 OpenSSH 标记和原有换行 |
| 主机公钥 | 从可信 VPS 控制台或已验证的 SSH 会话取得的 `ssh-ed25519` 类型和 Base64 公钥 |

部署作业以 `blogdeploy` 连接，并在上传前验证服务器的主机公钥。[GitHub Actions 机密文档](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)

## 11.5 运行 GitHub Actions 工作流 {#_11-5-the-github-actions-workflow}

发布前，从仓库根目录打开终端并在本地构建。使用 `.github/workflows/deploy.yml` 中指定的 Node 版本。

```bash
cd VitePress
npm ci
npm run docs:build
test -s docs/.vitepress/dist/index.html
```

进入 `VitePress` 目录后，`npm ci` 按 `package-lock.json` 中记录的版本重新安装依赖。`npm run docs:build` 运行 `package.json` 中名为 `docs:build` 的脚本。这里用[第 3 章的 `test -s` 检查](./03_cert.md#_3-6-install-cert-key-and-setup-auto-renew)确认首页文件生成成功且非空。[npm 按锁文件安装](https://docs.npmjs.com/cli/v11/commands/npm-ci/) · [GitHub Actions 工作流语法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)

构建文件输出到 `VitePress/docs/.vitepress/dist/`。工作流的 `build` 作业会把该目录上传为 `vitepress-site` 构建产物。主源站的部署作业等待 `build` 完成，下载产物，再通过验证主机公钥的 SSH 连接，将文件复制到 `rrsync` 允许的目录。[GitHub 工作流构建产物](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts)

在 GitHub 打开 **Actions → Deploy VitePress to VPS → Run workflow**，选中主源站对应的输入选项。打开运行记录，检查构建与主站部署结果。推送到 `main` 也会触发主站部署。要添加备用源站并验证两台服务器收到同一份产物，请参考[第 14 章](./14_second_vitepress_origin.md#_14-6-publish-the-same-build-to-both-origins)。

## 11.6 排查 nginx 显示错误页面 {#_11-6-fix-nginx-displaying-the-wrong-page}

如果部署成功后仍显示 Debian 默认的欢迎页面，请[查看 nginx 生效的配置](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)，找到实际使用的 `server_name` 和 `root` 所在文件。将 `root` 指向收到构建产物的目录，并设置 `index index.html;`，以便 nginx 返回 VitePress 的首页。随后[测试并重新加载 nginx](./04_https.md#_4-4-test-nginx-config-and-reload)。

## 11.7 排查无扩展名 URL 返回 404 {#_11-7-fix-nginx-404-errors-for-clean-urls}

VitePress 会将 `/vps_build/01_users` 这样的页面构建为 `vps_build/01_users.html`。要支持无扩展名的访问地址，请修改 VitePress 站点当前使用的 `location /`。

```nginx
location / {
    try_files $uri $uri/ $uri.html =404;
}
```

这条规则保留目录首页的处理方式，尝试查找生成的 HTML，并在页面不存在时返回 `404`。如果还希望 VitePress 生成的链接本身也省略扩展名，请在 nginx 规则生效后启用 `cleanUrls: true`。[nginx `try_files` 示例](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files) · [VitePress 无扩展名 URL 文档](https://vitepress.dev/reference/site-config#cleanurls)

[测试并重新加载 nginx](./04_https.md#_4-4-test-nginx-config-and-reload)，再请求 `https://www.curvature.blog/vps_build/01_users` 这样的内页。已有页面应返回 `200`，而不存在的页面应返回 `404`。

## 11.8 本阶段检查清单 {#_11-8-quick-checklist-for-this-stage}

确认构建成功，部署作业通过固定的 SSH 主机公钥验证，并且主源站返回正确的首页和一篇内页。
