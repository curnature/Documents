# 12. Run Xray on multiple VPSs

Add a node so that you can select a different VPS in your client without changing a working server. Give each node its own credentials and test each profile independently.

## 12.1 Pick the role of each node

| Node role | Public entry point | What to set up |
| --- | --- | --- |
| Xray-only | The node's own address and configured Xray listener. | The Xray service, its own credentials, and a TLS target you control. |
| Blog and Xray | The node's own Xray listener, plus a working nginx blog origin. | The same Xray setup and nginx HTTPS. Chapter 9 covers sharing `443` when both services use the same public address. |

Cloudflare's blog load balancer routes web requests for `www.curvature.blog` between the configured web origins. The node address in an Xray profile is the VPS's direct IP or a hostname that resolves directly to it. The TLS server name is a separate field and must match the server configuration and the certificate served by that node's target. If an Xray-only node depends on a TLS target on another host, include that dependency when planning downtime and verifying the node. [Chapter 9: Share HTTPS port 443](./09_fallbacks.md) · [Chapter 15: Blog load balancing](./15_cloudflare_dns_renewal.md) · [Project X server names and targets](https://xtls.github.io/en/config/transports/reality.html#realityobject)

## 12.2 Bring up a node with its own profile

1. Set up direct key-based SSH access and confirm you can administer the new VPS. Keep the working SSH session open while validating changes. [Chapter 13: SSH key login](./13_ssh_key_login.md)
2. Install Xray using Chapter 5 and follow Chapter 6 to generate new credentials on this node. Keep its private key on the server. In the new client profile, use this node's listener port, TLS server name, and matching credentials. [Chapter 5: Xray service](./05_xray.md) · [Chapter 6: Keys and client profile](./06_reality.md)
3. Apply the DNS and outbound routing policies you need for this node and check that its local geodata includes the rule categories you use. If it also hosts the blog, verify nginx HTTPS independently before putting the origin into rotation. [Chapter 8: Routing and DNS](./08_routing.md) · [Chapter 14: Set up a second blog origin](./14_second_vitepress_origin.md)
4. Use the [Xray configuration and service checks](./05_xray.md#_5-3-validate-and-restart), then connect with the new client profile and load a page. Give the profile a distinct label and keep it alongside the working profile for the original VPS.
5. Record each node's role, software version, and recovery steps. Apply maintenance to one node at a time and verify it before moving on. [Chapter 10: Configuration backups](./10_snapshot.md) · [Chapter 16: Audit and harden your VPS](./16_audit_and_harden.md)
