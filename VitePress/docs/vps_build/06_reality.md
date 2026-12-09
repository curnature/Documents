# 6. Test a VLESS service with REALITY and Vision

First check the Xray service and configuration permissions in [Chapter 5](./05_xray.md). Start on TCP `4433` so you can test a client without moving any existing service on `443`. Check port usage and the host and provider firewall rules using [Chapter 16](./16_audit_and_harden.md). Allow the test port from your intended clients while testing.

## 6.1 Generate credentials for the test profile

Run these on the VPS in a private session. Use OpenSSL for the short ID:

```bash
/usr/local/bin/xray uuid
/usr/local/bin/xray x25519
openssl rand -hex 8
```

`xray uuid` generates the UUID for the VLESS user. `xray x25519` generates a server key pair. In `openssl rand`, `8` requests eight random bytes. `-hex` prints them as 16 hexadecimal characters.

Keep the X25519 private key on the server. Client apps label the corresponding client value **Public key** or **Password** depending on their version. Keep the client profile, UUID, and short ID private. If a private key was shared, generate a fresh pair, update the server and client profiles, and verify a connection with the new credentials.

## 6.2 Configure the server

Use a TLS endpoint you control that supports TLS 1.3 and accepts the name in `serverNames`. The destination must be reachable from the VPS and resolve independently of the Xray listener. If you move the listener later, confirm the destination still reaches the TLS service. [REALITY field reference](https://xtls.github.io/en/config/transports/reality.html)

For a new installation, run `sudoedit /usr/local/etc/xray/config.json` and fill in the values below. `sudoedit` opens a temporary copy in your editor and saves the edited file using elevated privileges. For an existing service, back up its configuration and merge the inbound in the correct file. Keep its existing outbound and routing entries. The example uses the current `users`, `method`, and `target` field names. Older working configurations may show the supported names `clients`, `network`, and `dest`. Use one name for each field and validate against the installed core. [VLESS inbound reference](https://xtls.github.io/en/config/inbounds/vless.html) · [Transport reference](https://xtls.github.io/en/config/transport.html)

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

Follow [the Xray config test and restart in Chapter 5](./05_xray.md#_5-3-validate-and-restart). Use [the socket check from Chapter 2](./02_nginx.md#_2-5-common-problems-we-encountered-and-fix) with port `4433`.

```bash
sudo ss -ltnp 'sport = :4433'
```

## 6.3 Match the client settings

In your client, create one VLESS profile and set these fields. On Android, v2rayNG calls RAW transport **TCP** in some versions.

| Field | Value |
| --- | --- |
| Server address and port | `YOUR_SERVER_ADDRESS` and `4433` |
| UUID and VLESS encryption | The server entry's UUID and `none` |
| Flow and transport | `xtls-rprx-vision` and RAW/TCP |
| Transport security | REALITY |
| Server name | The exact entry under the server's `serverNames` |
| Public key or Password | The client value from the same X25519 key pair |
| Short ID | The matching server short ID |

If your client asks for a TLS fingerprint field, use its documented REALITY default. Connect and load a known HTTPS page through the profile. If the TCP connection fails, check the listener and both firewall layers. If TCP connects but the profile fails, compare the UUID, flow, transport, server name, key pair, and short ID. Check the journal on the server as described in Chapter 5.

Once the test succeeds, use [Chapter 9](./09_fallbacks.md) for the blog origin that shares TCP `443`, or [Chapter 12](./12_scaling.md) for a separate proxy-only node. Close the test firewall rule when you retire the `4433` listener.
