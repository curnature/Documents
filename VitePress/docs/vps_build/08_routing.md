# 8. Configure Xray routing and DNS

Start from a working profile from [Chapter 6](./06_reality.md). Inbounds accept client connections. Outbounds define how selected traffic leaves Xray. Routing rules are evaluated in order, with the first match selecting an outbound. In this example, unmatched traffic uses the first outbound, which makes a direct connection from the VPS. [Xray routing reference](https://xtls.github.io/en/config/routing.html)

## 8.1 Add a routing policy

Merge these top-level fields into your existing configuration alongside `inbounds`. Replace `YOUR_DOH_HOST` with the hostname of your chosen DNS-over-HTTPS resolver. Check its documented URL path and change `/dns-query` if required. If an outbound already exists, reuse its tag or update the rules that reference it.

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

The rule rejects requests that match Xray's private-address list. `IPIfNonMatch` lets Xray resolve a destination hostname and retry IP matching when the first pass finds no rule. The direct outbound can resolve that hostname again when it connects. If you need to enforce the restriction for every outgoing connection, also apply an OS egress policy to the Xray service. [Xray routing reference](https://xtls.github.io/en/config/routing.html) · [Freedom outbound](https://xtls.github.io/en/config/outbounds/freedom.html)

The `https+local` resolver is used by Xray on the VPS. Its own endpoint hostname is initially resolved by the system, and this setting applies to lookups that use Xray's DNS module. Client and system-wide DNS have their own settings. [Xray DNS reference](https://xtls.github.io/en/config/dns.html)

If your deployment needs more restrictive rules, put specific blocks before broader rules. For example, a domain rule with `geosite:category-ads-all` can block an ads category when that entry exists in the installed data. A rule matching the `bittorrent` protocol requires inbound sniffing and only covers traffic Xray recognizes. Use the same block outbound for either optional rule. See [Chapter 16](./16_audit_and_harden.md) for maintaining routing data and host-level controls. [Xray geodata reference](https://xtls.github.io/en/config/geodata.html)

## 8.2 Verify the change

Keep a private copy of the last working configuration. Use [the Xray config test and restart in Chapter 5](./05_xray.md#_5-3-validate-and-restart). From an existing client, confirm a known public HTTPS destination still works. If you have an internal test destination you control, verify that the private-address policy rejects it. If the service fails to start, use the journal command in that section to look for a missing routing data file, an unknown tag, or a JSON error, then restore the working configuration if needed.
