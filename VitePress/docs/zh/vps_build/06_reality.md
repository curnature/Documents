# 6. 测试使用 REALITY 和 Vision 的 VLESS 服务 {#_6-test-a-vless-service-with-reality-and-vision}

先按照[第 5 章](./05_xray.md)检查 Xray 服务和配置文件权限。先用 TCP `4433` 测试客户端，避免移动已在 `443` 上运行的服务。按照[第 16 章](./16_audit_and_harden.md)检查端口占用情况和主机、服务商防火墙规则。测试期间允许计划使用的客户端访问测试端口。

## 6.1 为测试配置生成凭据 {#_6-1-generate-credentials-for-the-test-profile}

在 VPS 上通过私密会话执行以下命令。使用 OpenSSL 生成短 ID。

```bash
/usr/local/bin/xray uuid
/usr/local/bin/xray x25519
openssl rand -hex 8
```

`xray uuid` 生成 VLESS 用户的 UUID。`xray x25519` 生成服务端密钥对。在 `openssl rand` 中，`8` 表示生成八个随机字节，`-hex` 将其输出为 16 个十六进制字符。

X25519 私钥应保存在服务器上。根据应用版本，客户端可能把对应的客户端参数标为 **Public key** 或 **Password**。妥善保管客户端配置、UUID 和短 ID。如果私钥已经共享出去，请生成新的密钥对，更新服务端和客户端配置，再使用新凭据验证连接。

## 6.2 配置服务端 {#_6-2-configure-the-server}

选择由你控制、支持 TLS 1.3，并接受 `serverNames` 中名称的 TLS 服务。VPS 必须能连接到该目标，且目标的解析应独立于 Xray 监听地址。如果以后移动监听端口，请确认目标仍指向 TLS 服务。[REALITY 字段参考](https://xtls.github.io/en/config/transports/reality.html)

如果是全新安装，运行 `sudoedit /usr/local/etc/xray/config.json` 并填入下方的值。`sudoedit` 会在编辑器中打开临时副本，并以提升后的权限保存编辑结果。如果服务已经运行，请先备份配置，再把入站配置合并到正确的文件中，保留现有出站配置和路由。本例使用当前的 `users`、`method` 和 `target` 字段。旧版可用配置可能使用兼容名称 `clients`、`network` 和 `dest`。每个字段只使用一种名称，然后用已安装的 Xray 核心验证。[VLESS 入站参考](https://xtls.github.io/en/config/inbounds/vless.html) · [传输配置参考](https://xtls.github.io/en/config/transport.html)

```json
{
  "log": {
    "access": "none",
    "logLevel": "warning"
  },
  "inbounds": [
    {
      "tag": "vless-reality-vision",
      "port": 4433,
      "protocol": "vless",
      "settings": {
        "users": [
          {
            "id": "YOUR_VLESS_UUID",
            "flow": "xtls-rprx-vision"
          }
        ],
        "decryption": "none"
      },
      "streamSettings": {
        "method": "raw",
        "security": "reality",
        "realitySettings": {
          "target": "YOUR_TLS_ORIGIN_ADDRESS:443",
          "serverNames": ["YOUR_TLS_SERVER_NAME"],
          "privateKey": "YOUR_REALITY_PRIVATE_KEY",
          "shortIds": ["YOUR_REALITY_SHORT_ID"]
        }
      }
    }
  ],
  "outbounds": [
    {
      "tag": "direct",
      "protocol": "freedom"
    }
  ]
}
```

按[第 5 章](./05_xray.md#_5-3-validate-and-restart)测试配置并重启 Xray。然后用[第 2 章的套接字检查方法](./02_nginx.md#_2-5-common-problems-we-encountered-and-fix)检查 `4433`。

```bash
sudo ss -ltnp 'sport = :4433'
```

## 6.3 设置与服务端匹配的客户端参数 {#_6-3-match-the-client-settings}

在客户端创建一个 VLESS 配置，然后填写下列字段。Android 上的部分 v2rayNG 版本把 RAW 传输称为 **TCP**。

| 字段 | 值 |
| --- | --- |
| 服务器地址和端口 | `YOUR_SERVER_ADDRESS` 和 `4433` |
| UUID 和 VLESS 加密 | 服务端配置中的 UUID 和 `none` |
| 流控和传输 | `xtls-rprx-vision` 和 RAW/TCP |
| 传输安全 | REALITY |
| 服务器名称 | 与服务端 `serverNames` 中的一项完全一致 |
| 公钥或密码 | 来自同一 X25519 密钥对的客户端参数 |
| 短 ID | 与服务端匹配的短 ID |

如果客户端要求填写 TLS 指纹字段，请使用该客户端文档中的 REALITY 默认值。使用此配置连接，并打开一个已知的 HTTPS 页面。如果 TCP 连接失败，请检查监听端口和两层防火墙。如果 TCP 能连接但客户端配置无法使用，请核对 UUID、流控、传输、服务器名称、密钥对和短 ID。按照第 5 章的方法查看服务端的系统日志。

测试成功后，参考[第 9 章](./09_fallbacks.md)为博客源站共用 TCP `443`，或者按[第 12 章](./12_scaling.md)部署单独的代理节点。停用 `4433` 监听后，请移除测试端口的防火墙放行规则。
