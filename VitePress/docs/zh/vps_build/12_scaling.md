# 12. 在多台 VPS 上运行 Xray {#_12-run-xray-on-multiple-vpss}

添加节点后，可以从客户端选择另一台 VPS，无需修改已经正常运行的服务器。为每个节点使用独立的凭据，并逐个测试客户端配置。

## 12.1 确定每个节点的用途 {#_12-1-pick-the-role-of-each-node}

| 节点用途 | 公网入口 | 需要配置的内容 |
| --- | --- | --- |
| 仅运行 Xray | 节点自身的地址和配置好的 Xray 监听端口。 | Xray 服务、节点独立凭据，以及由你控制的 TLS 目标。 |
| 博客和 Xray | 节点自己的 Xray 监听端口，以及正常工作的 nginx 博客源站。 | 同样的 Xray 配置外加 nginx HTTPS。如果两种服务共用一个公网地址，第 9 章介绍如何共用 `443`。 |

Cloudflare 的博客负载均衡器在配置的 Web 源站之间转发 `www.curvature.blog` 请求。Xray 客户端配置中的节点地址使用该 VPS 的直连 IP，或直接解析到该 VPS 的主机名。TLS 服务器名称是独立字段，必须匹配节点的服务端配置和其目标返回的证书。如果只运行 Xray 的节点使用另一台服务器上的 TLS 目标，请在安排停机维护和验证节点时考虑这项依赖。[第 9 章：共用 HTTPS 端口 443](./09_fallbacks.md) · [第 15 章：博客负载均衡](./15_cloudflare_dns_renewal.md) · [Project X 服务器名称与目标](https://xtls.github.io/en/config/transports/reality.html#realityobject)

## 12.2 启用新节点并配置独立的客户端连接 {#_12-2-bring-up-a-node-with-its-own-profile}

1. 配置用密钥直连的 SSH 登录，确认可以管理这台新 VPS。在验证变更期间保留已连通的 SSH 会话。[第 13 章：SSH 密钥登录](./13_ssh_key_login.md)
2. 按第 5 章安装 Xray，按第 6 章在这个节点上生成新凭据。将私钥保存在服务器上。新建客户端配置，填入该节点的监听端口、TLS 服务器名称以及配套的凭据。[第 5 章：Xray 服务](./05_xray.md) · [第 6 章：密钥与客户端配置](./06_reality.md)
3. 为节点设置所需的 DNS 和出站路由策略，并确认本地地理数据包含所使用的规则分类。如果节点也托管博客，请先单独验证 nginx HTTPS，再把该源站加入负载均衡。[第 8 章：路由与 DNS](./08_routing.md) · [第 14 章：设置第二台博客源站](./14_second_vitepress_origin.md)
4. 进行 [Xray 配置和服务检查](./05_xray.md#_5-3-validate-and-restart)，再用新的客户端配置连接并加载一个页面。给该配置一个容易区分的名称，并与原 VPS 的可用配置一起保留。
5. 记录每个节点的用途、软件版本和恢复步骤。逐台维护，每台都验证通过后再继续。[第 10 章：配置备份](./10_snapshot.md) · [第 16 章：审查并加固 VPS](./16_audit_and_harden.md)
