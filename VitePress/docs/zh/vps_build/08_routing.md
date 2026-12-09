# 8. 配置 Xray 路由和 DNS {#_8-configure-xray-routing-and-dns}

从[第 6 章](./06_reality.md)中已经测试可用的配置开始。入站配置负责接受客户端连接，出站配置决定选中的流量如何离开 Xray。路由按顺序检查规则，使用第一条匹配规则指定的出站。在本例中，未匹配的流量使用第一个出站，由 VPS 直接连接目标。[Xray 路由参考](https://xtls.github.io/en/config/routing.html)

## 8.1 添加路由策略 {#_8-1-add-a-routing-policy}

把下面的顶层字段与现有配置合并，与 `inbounds` 同层。将 `YOUR_DOH_HOST` 替换为所选 DNS-over-HTTPS 解析器的主机名。查看解析器文档，在需要时修改 `/dns-query` 路径。如果已有相同用途的出站，沿用其标签，或者更新引用该标签的规则。

```json
{
  "dns": {
    "servers": ["https+local://YOUR_DOH_HOST/dns-query"]
  },
  "outbounds": [
    {
      "tag": "direct",
      "protocol": "freedom"
    },
    {
      "tag": "block",
      "protocol": "blackhole"
    }
  ],
  "routing": {
    "domainStrategy": "IPIfNonMatch",
    "rules": [
      {
        "type": "field",
        "ip": ["geoip:private"],
        "outboundTag": "block"
      }
    ]
  }
}
```

这条规则拒绝匹配 Xray 私有地址列表的请求。使用 `IPIfNonMatch` 时，如果第一轮未匹配任何规则，Xray 可以解析目标主机名，再按 IP 重新匹配。直接出站在连接时可能再次解析同一个主机名。如果需要对每一个出站连接强制执行限制，请同时为 Xray 服务设置操作系统层面的出站流量规则。[Xray 路由参考](https://xtls.github.io/en/config/routing.html) · [Freedom 出站](https://xtls.github.io/en/config/outbounds/freedom.html)

Xray 在 VPS 上使用 `https+local` 解析器。该解析器自身的主机名最初由系统解析。这项设置适用于通过 Xray DNS 模块发起的查询。客户端和操作系统分别有自己的 DNS 配置。[Xray DNS 参考](https://xtls.github.io/en/config/dns.html)

如果部署需要更严格的规则，请把具体的屏蔽规则放在范围较宽的规则之前。比如，当已安装的数据包含 `geosite:category-ads-all` 时，可以用对应的域名规则屏蔽广告分类。匹配 `bittorrent` 协议的规则需要启用入站流量识别（sniffing），也只覆盖 Xray 能识别的流量。这两种可选规则都可使用同一个屏蔽出站。路由数据维护和主机级控制见[第 16 章](./16_audit_and_harden.md)。[Xray 地理数据参考](https://xtls.github.io/en/config/geodata.html)

## 8.2 验证更改 {#_8-2-verify-the-change}

私下保留一份上次可用的配置。按[第 5 章](./05_xray.md#_5-3-validate-and-restart)测试配置并重启 Xray。通过已有客户端访问一个已知的公网 HTTPS 地址，确认仍然可用。如果你控制一个内部测试地址，也可以确认私有地址规则会拒绝访问。如果服务无法启动，请使用该节的日志命令检查是否缺少路由数据、引用了未知标签，或者存在 JSON 错误。必要时恢复可用配置。
