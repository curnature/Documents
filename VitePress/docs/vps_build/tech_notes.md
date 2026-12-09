# Writing requirements for VPS Build

## Protect personal information

- Replace real VPS locations, IP addresses, machine names, account identifiers, custom SSH ports, and credentials with consistent placeholders such as `YOUR_IP_ADDRESS` and `YOUR_SSH_PORT`. Use role names such as **primary** and **standby** where they make the steps easier to follow. Apply the same rule to commands, configuration examples, screenshots, and pasted output.
- Keep `curvature.blog` and `www.curvature.blog` in examples that refer to the public blog.

## Write for someone following the guide on their own

- Use plain language and walk through new topics step by step. For SSH keys, Bitwarden, Cloudflare, and Porkbun, say which computer, VPS account, or dashboard the reader should use and where to click or type. Give the expected result when it helps the reader decide whether to continue.
- Explain each command and its options the first time they appear in chapter order. Include inline commands and shell syntax when it affects the result. When a similar command appears later, link back and explain only the new options or changed behavior.
- Keep configuration examples focused on the task. Link to online documentation or a template readers can learn from, preferably from the project's official documentation. A line-by-line explanation of configuration is optional.

## Give each shared procedure one home

- Document a reusable procedure once. Elsewhere, say what to do, link to the exact section, and describe only the changes needed for the current setup. Apply this to recurring nginx, HTTPS, and ACME steps as well as SSH.
- Make SSH key login a standalone guide. Cover generating a key on Windows or Linux, installing its public half on the server, and testing key login before disabling passwords. Refer back to that guide whenever another chapter needs the same steps.
- Use a better or newer method when it improves the guide. Call out even small differences from an earlier chapter, especially when they depend on a software version or server role.
