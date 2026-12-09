import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import mathjax3 from 'markdown-it-mathjax3'

const githubNav = { text: 'GitHub', link: 'https://github.com/curnature/Documents' }
const languageLinks = fileURLToPath(new URL('./theme/language-links.js', import.meta.url))

export default defineConfig({
  base: '/',
  srcExclude: ['vps_build/tech_notes.md'],

  title: 'Documents',
  description: 'My notes and docs',

  markdown: {
    math: true,
    config: (md) => {
      md.use(mathjax3)
    }
  },

  transformPageData(page, { siteConfig }) {
    const path = page.relativePath
    const counterpart = path.startsWith('zh/') ? path.slice(3) : `zh/${path}`
    page.frontmatter.hasLocaleCounterpart = siteConfig.pages.includes(counterpart)
  },

  vite: {
    plugins: [{
      name: 'locale-homepage-fallback',
      enforce: 'pre',
      resolveId(source, importer) {
        // Keep the desktop, overflow, and mobile controls from the default theme.
        if (source !== '../composables/langs') return
        const componentPath = importer?.replaceAll('\\', '/')
        if (componentPath?.includes('/vitepress/dist/client/theme-default/components/')) {
          return languageLinks
        }
      }
    }]
  },

  themeConfig: {
    i18nRouting: true,
    socialLinks: [
      { icon: 'github', link: 'https://github.com/curnature' }
    ]
  },

  locales: {
    root: {
      label: 'English',
      lang: 'en-US',
      themeConfig: {
        nav: [{ text: 'Home', link: '/' }, githubNav],
        sidebar: [
          {
            text: 'Start here',
            items: [{ text: 'Getting started', link: '/guide/getting_started' }]
          },
          { text: 'Physics', link: '/physics/' },
          {
            text: 'Math',
            link: '/math/',
            collapsed: true,
            items: [{ text: 'Arnold ODE CH1', link: '/math/arnold_ode_01' }]
          },
          {
            text: 'Notes',
            link: '/reading/',
            collapsed: true,
            items: [{ text: '美国反对美国', link: '/reading/01_us_against_us' }]
          },
          {
            text: 'Build a VPS server',
            link: '/vps_build/',
            collapsed: true,
            items: [
              {text: '1. Set up an admin account', link: '/vps_build/01_users'},
              {text: '2. Nginx 101', link: '/vps_build/02_nginx'},
              {text: '3. Get a certificate', link: '/vps_build/03_cert'},
              {text: '4. From HTTP to HTTPS', link: '/vps_build/04_https'},
              {text: '5. Install Xray and check the service', link: '/vps_build/05_xray'},
              {text: '6. Test a VLESS service with REALITY and Vision', link: '/vps_build/06_reality'},
              {text: '7. Enable and verify TCP BBR', link: '/vps_build/07_bbr'},
              {text: '8. Configure Xray routing and DNS', link: '/vps_build/08_routing'},
              {text: '9. Share HTTPS port 443 with nginx', link: '/vps_build/09_fallbacks'},
              {text: '10. Back up and restore VPS configuration', link: '/vps_build/10_snapshot'},
              {text: '11. Deploy VitePress with GitHub Actions', link: '/vps_build/11_vitepress_deploy'},
              {text: '12. Run Xray on multiple VPSs', link: '/vps_build/12_scaling'},
              {text: '13. Set up SSH key login', link: '/vps_build/13_ssh_key_login'},
              {text: '14. Add a new server as a second VitePress origin', link: '/vps_build/14_second_vitepress_origin'},
              {text: '15. Move DNS and certificate renewal to Cloudflare', link: '/vps_build/15_cloudflare_dns_renewal'},
              {text: '16. Audit and harden your VPS', link: '/vps_build/16_audit_and_harden'}
            ]
          }
        ]
      }
    },
    zh: {
      label: '简体中文',
      lang: 'zh-Hans',
      themeConfig: {
        nav: [{ text: '首页', link: '/zh/' }, githubNav],
        sidebar: [
          {
            text: '入门',
            items: [{ text: '入门指南', link: '/guide/getting_started' }]
          },
          { text: '物理', link: '/zh/physics/' },
          {
            text: '数学',
            link: '/zh/math/',
            collapsed: true,
            items: [{ text: 'Arnold 常微分方程 第 1 章', link: '/zh/math/arnold_ode_01' }]
          },
          {
            text: '读书笔记',
            link: '/zh/reading/',
            collapsed: true,
            items: [{ text: '美国反对美国', link: '/zh/reading/01_us_against_us' }]
          },
          {
            text: 'VPS 搭建指南',
            link: '/zh/vps_build/',
            collapsed: true,
            items: [
              {text: '1. 创建管理员账户', link: '/zh/vps_build/01_users'},
              {text: '2. nginx 入门', link: '/zh/vps_build/02_nginx'},
              {text: '3. 申请证书', link: '/zh/vps_build/03_cert'},
              {text: '4. 从 HTTP 切换到 HTTPS', link: '/zh/vps_build/04_https'},
              {text: '5. 安装 Xray 并检查服务', link: '/zh/vps_build/05_xray'},
              {text: '6. 测试使用 REALITY 和 Vision 的 VLESS 服务', link: '/zh/vps_build/06_reality'},
              {text: '7. 启用并验证 TCP BBR', link: '/zh/vps_build/07_bbr'},
              {text: '8. 配置 Xray 路由和 DNS', link: '/zh/vps_build/08_routing'},
              {text: '9. 让 Xray 和 nginx 共用 HTTPS 端口 443', link: '/zh/vps_build/09_fallbacks'},
              {text: '10. 备份和恢复 VPS 配置', link: '/zh/vps_build/10_snapshot'},
              {text: '11. 使用 GitHub Actions 部署 VitePress', link: '/zh/vps_build/11_vitepress_deploy'},
              {text: '12. 在多台 VPS 上运行 Xray', link: '/zh/vps_build/12_scaling'},
              {text: '13. 配置 SSH 密钥登录', link: '/zh/vps_build/13_ssh_key_login'},
              {text: '14. 添加第二台 VitePress 源站', link: '/zh/vps_build/14_second_vitepress_origin'},
              {text: '15. 将 DNS 和证书续期迁移到 Cloudflare', link: '/zh/vps_build/15_cloudflare_dns_renewal'},
              {text: '16. 审查并加固 VPS', link: '/zh/vps_build/16_audit_and_harden'}
            ]
          }
        ],
        langMenuLabel: '切换语言',
        darkModeSwitchLabel: '外观',
        lightModeSwitchTitle: '切换到浅色主题',
        darkModeSwitchTitle: '切换到深色主题',
        returnToTopLabel: '返回顶部',
        sidebarMenuLabel: '目录',
        outline: { label: '本页目录' },
        docFooter: { prev: '上一篇', next: '下一篇' }
      }
    }
  }
})
