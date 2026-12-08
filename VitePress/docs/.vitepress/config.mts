import { defineConfig } from 'vitepress'
import mathjax3 from 'markdown-it-mathjax3'

export default defineConfig({
  base: '/',

  title: 'Documents',
  description: 'My notes and docs',

  markdown: {
    math: true,
    config: (md) => {
      md.use(mathjax3)
    }
  },

  themeConfig: {
    nav: [
      { text: 'Home', link: '/' },
      { text: 'GitHub', link: 'https://github.com/curnature/Documents' }
    ],

    sidebar: [
      {
        text: 'Start here',
        items: [{ text: 'Getting started', link: '/guide/getting_started' }]
      },
      
      {
        text: 'Physics',
        link: '/physics/'
      },
      
      {
        text: 'Math',
        link: '/math/',
        collapsed: true,
        items: [
          {text: 'Arnold ODE CH1', link: '/math/arnold_ode_01'}
        ]
      },

      {
        text: 'Notes',
        link: '/reading/',
        collapsed: true,
        items: [
          {text: '美国反对美国', link: '/reading/01_us_against_us'}
        ]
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
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/curnature' }
    ]
  }
})
