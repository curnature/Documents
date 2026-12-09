# 13. Set up SSH key login

Use this chapter to sign in to a Debian VPS as a non-root administrator from Windows 11 or Linux. You will put a public key on the VPS, test the matching private key from your computer, then turn off SSH password login.

## 13.1 Prepare a non-root login

- Have the server address, current SSH port, and a non-root account with `sudo` access. The examples use `siteadmin`, `YOUR_SERVER_IP`, and `YOUR_SSH_PORT`. Replace them with the username, address, and port for your VPS. Check that your provider firewall and any Debian firewall allow the current SSH port. [Create an admin account](./01_users.md#_1-1-create-a-non-root-user) · [Check the firewall](./index.md#_0-5-firewall-provider-rule-check)
- Open the VPS provider's browser or recovery console. Keep it and any working SSH session open until a fresh login succeeds after the configuration change.
- An SSH key has two files. The `.pub` file goes in the server account's `authorized_keys`. The extensionless private key stays on the computer that generated it. Its passphrase unlocks that file on your computer. Your Debian account password still works for `sudo`.

GitHub Actions uses a dedicated deployment account and its own key. [Set up the deployment account](./14_second_vitepress_origin.md#_14-5-restrict-the-deployment-account-and-pin-the-host-key)

## 13.2 Make an SSH key in Windows/Linux and install its public half

Choose the instructions for your computer. To enable access from both Windows and Linux, generate a key on each machine and install both public lines on the VPS. Give each key a recognizable comment so you can remove an individual machine's access later.

### Windows PowerShell

Open PowerShell as your regular Windows user and run `Get-Command ssh, ssh-keygen`. It checks whether PowerShell can find the two named commands. If either is missing, install **OpenSSH Client** from Windows **Optional features**, then reopen PowerShell. [Microsoft OpenSSH key guide](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement)

```powershell
$AdminKey = Join-Path $env:USERPROFILE '.ssh\vps-admin-ed25519'
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $AdminKey) | Out-Null
ssh-keygen -t ed25519 -C 'Windows VPS admin' -f $AdminKey
```

`Join-Path` combines your Windows user-folder path (`$env:USERPROFILE`) with the chosen key filename and stores the result in `$AdminKey`. `Split-Path -Parent` gives its containing directory. `New-Item -ItemType Directory` creates that directory, `-Force` accepts an existing directory, and `| Out-Null` hides the normal listing. In `ssh-keygen`, `-t ed25519` selects the key type, `-C` adds a comment and `-f` sets the output path. [PowerShell file commands](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/new-item)

Set a passphrase when prompted. If the file already exists, decline the overwrite and choose a new filename or reuse the existing pair deliberately. Copy the public line to your clipboard for the next section.

```powershell
Get-Content -Raw -LiteralPath "$AdminKey.pub" | Set-Clipboard
```

`Get-Content -Raw` reads the file as one string. `-LiteralPath` uses the exact path without interpreting wildcard characters. `Set-Clipboard` copies the public line to your clipboard. [Microsoft Set-Clipboard reference](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/set-clipboard)

### Linux terminal

Open a terminal on your computer and run `command -v ssh ssh-keygen`. It prints how the shell finds each command. If either is missing, install your distribution's OpenSSH client. On Debian or Ubuntu, the package is `openssh-client`.

```bash
mkdir -p -m 700 "$HOME/.ssh"
admin_key="$HOME/.ssh/vps-admin-ed25519"
ssh-keygen -t ed25519 -C 'Linux VPS admin' -f "$admin_key"
```

As in [the certificate directory example](./03_cert.md#_3-5-prepare-cert-directory), `mkdir -p` accepts an existing directory. `-m 700` sets a new `.ssh` directory so only its owner can read, write, or traverse it. The same [key-generation flags](#windows-powershell) now write the pair under `$HOME`, your Linux home directory.

Set a passphrase when prompted. If the file already exists, decline the overwrite and choose a new filename or reuse the existing pair deliberately. Display the public line and copy it for the next section. [OpenSSH key generation reference](https://manpages.debian.org/bookworm/openssh-client/ssh-keygen.1.en.html)

```bash
cat "$admin_key.pub"
```

`cat` prints the public file's contents to the terminal.

### Install the public key on the VPS

In the **VPS provider console**, sign in as `siteadmin` or switch to it with `sudo -iu siteadmin`. `-i` starts a login shell and `-u siteadmin` selects the account. If you are already at a root prompt, use `su - siteadmin` as in [Chapter 1](./01_users.md#_1-1-create-a-non-root-user). Check `whoami` before you create files. It should print the admin account you intend to use.

```bash
whoami
umask 077
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"
nano "$HOME/.ssh/authorized_keys"
```

The [snapshot's permission mask](./10_snapshot.md#_10-2-create-a-private-configuration-archive) also keeps new SSH files private. `touch` creates an empty `authorized_keys` file if it is missing or updates the timestamps if it exists. The explicit `chmod` modes apply to existing paths too. Use `700` for the directory and [`600` for the file](./03_cert.md#_3-5-prepare-cert-directory). Paste the entire `ssh-ed25519 …` public key on a new line and keep existing entries. If you generated keys on both computers, paste one public key per line. [Saving a file in nano](./02_nginx.md#_2-3-add-a-server-block-for-your-domain)

```bash
stat -c '%U %a %n' "$HOME/.ssh" "$HOME/.ssh/authorized_keys"
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

Check the owner and modes with the [`stat -c` format](./03_cert.md#_3-8-restrict-permissions-again-crucial-for-security). If you previously created the directory as root, correct the ownership from a privileged session. For the example account, run `sudo chown siteadmin:siteadmin /home/siteadmin/.ssh /home/siteadmin/.ssh/authorized_keys`, then check the permissions again. Use the `user:group` form shown in [the service file ownership example](./05_xray.md#_5-2-confirm-the-service-account-and-configuration-permissions). `ssh-keygen -l` prints the fingerprint for the file selected by `-f`. Keep the server's `SHA256:…` fingerprint for the next step. [Debian OpenSSH key reference](https://manpages.debian.org/bookworm/openssh-client/ssh-keygen.1.en.html)

## 13.3 Test key login before disabling passwords

In a **new terminal on your computer**, use the command for your system. If you chose a different key filename, update its path here too. These commands open a fresh connection using public-key authentication and request the server's Ed25519 host key so you can compare it with the fingerprint from the provider console.

### Test from Windows PowerShell

```powershell
$AdminUser = 'siteadmin'
$ServerIp = 'YOUR_SERVER_IP'
$SshPort = 'YOUR_SSH_PORT'
$AdminKey = Join-Path $env:USERPROFILE '.ssh\vps-admin-ed25519'
ssh -S none -p $SshPort -i $AdminKey -o IdentitiesOnly=yes -o HostKeyAlgorithms=ssh-ed25519 -o PreferredAuthentications=publickey "$AdminUser@$ServerIp"
```

### Test from a Linux terminal

```bash
admin_user=siteadmin
server_ip=YOUR_SERVER_IP
ssh_port=YOUR_SSH_PORT
admin_key="$HOME/.ssh/vps-admin-ed25519"
ssh -S none -p "$ssh_port" -i "$admin_key" -o IdentitiesOnly=yes \
  -o HostKeyAlgorithms=ssh-ed25519 -o PreferredAuthentications=publickey \
  "$admin_user@$server_ip"
```

The switches are the same on both systems. `-S none` prevents reuse of an existing shared SSH connection. `-p` sets the server port and `-i` selects your private key file. Each `-o` supplies an SSH client setting. `IdentitiesOnly=yes` limits authentication to configured identities, `HostKeyAlgorithms=ssh-ed25519` asks the server for its Ed25519 host key, and `PreferredAuthentications=publickey` selects public-key authentication for the test. `user@address` selects the server account and the host to contact. [OpenSSH client reference](https://manpages.debian.org/bookworm/openssh-client/ssh.1.en.html) · [SSH client settings](https://manpages.debian.org/bookworm/openssh-client/ssh_config.5.en.html)

At the first connection prompt, compare the displayed fingerprint with the one from the provider console and accept only if they match. If SSH asks for the private key's passphrase, enter the one you set on your computer. After connecting, run `whoami` and `sudo -v` as in [Chapter 1](./01_users.md#_1-2-switch-ssh-login-port). Check that you are signed in as your admin account and that `sudo` succeeds. Use the Debian account password if `sudo` prompts. Test each computer you intend to use.

In the VPS session, use the SSH logs to confirm which authentication method succeeded. Look for `Accepted publickey` for your admin account at the time you just signed in.

```bash
sudo journalctl -u ssh.service --since '5 minutes ago' --no-pager | grep -F 'Accepted publickey'
```

Use the [journal filters from Chapter 5](./05_xray.md#_5-3-validate-and-restart) with the SSH unit. `--since '5 minutes ago'` limits the entries to the recent login attempt. `grep -F` keeps lines containing the literal text `Accepted publickey`. [Debian journalctl](https://manpages.debian.org/bookworm/systemd/journalctl.1.en.html)

### MobaXterm on Windows

Once the PowerShell test succeeds, you can use the same key in MobaXterm. Open **Session → SSH**, enter **Remote host** and **Port**, and select **Specify username**. Under **Advanced SSH settings**, enable **Use private key** and select the extensionless private key you created in PowerShell. Open the session, verify the host fingerprint if prompted, and run `whoami` and `sudo -v`. If the prompt shows a different host key type, get the fingerprint for that type from the provider console before accepting. [MobaXterm SSH settings](https://mobaxterm.mobatek.net/documentation.html)

## 13.4 Disable SSH passwords and test again

After the key login and `sudo` checks succeed, use the **verified VPS SSH session** to open the Debian drop-in with `sudo nano /etc/ssh/sshd_config.d/00-key-only.conf`. Keep a copy of the previous contents if that file already exists. These settings are global. Check that anyone else who needs interactive access has a working key before applying them. If the VPS already uses keyboard-interactive MFA, keep that policy and adapt this step to it.

```text
PubkeyAuthentication yes
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
```

`PubkeyAuthentication yes` allows public-key login. `PasswordAuthentication no` turns off ordinary SSH password prompts, and `KbdInteractiveAuthentication no` turns off challenge-response prompts. `PermitRootLogin no` is the [root login restriction from Chapter 1](./01_users.md#_1-3-disable-root-login).

Save, then check syntax and effective settings before you reload SSH.

```bash
sudo /usr/sbin/sshd -t
sudo /usr/sbin/sshd -T | grep -E '^(pubkeyauthentication|permitrootlogin|passwordauthentication|kbdinteractiveauthentication) '
```

These are the [SSH server checks from Chapter 1](./01_users.md#_1-2-switch-ssh-login-port). `grep -E` enables extended patterns so the parentheses and `|` select any of the four setting names at the start of a line. Check that their values match the drop-in. Debian normally loads drop-ins at the top of its main configuration, and the first applicable value wins. If a check fails, fix the configuration before reloading. Check the `Include` directive and earlier drop-ins if a value differs. If your setup has `Match` rules, pass `-C` to `sshd -T` with the relevant connection details, such as the username and client address. [Debian SSH configuration reference](https://manpages.debian.org/bookworm/openssh-server/sshd_config.5.en.html) · [Connection-specific checks](https://manpages.debian.org/bookworm/openssh-server/sshd.8.en.html)

When the checks pass, run `sudo systemctl reload ssh`. In **another new terminal**, repeat the key login and `sudo -v` from [section 13.3](#_13-3-test-key-login-before-disabling-passwords). If your usual client is MobaXterm, also open a fresh MobaXterm session. Close your original session and provider console after the fresh checks succeed. If you lose SSH access, use the provider console to undo the drop-in changes, validate with `sshd -t`, and reload the service again.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| `Connection refused` or a timeout | Confirm the server address and current SSH port. From the provider console, check `sudo systemctl status ssh` for the service state and recent messages, then confirm the port is allowed in both firewalls. |
| `Permission denied (publickey)` | Check the SSH username, the private key path on your computer, and the public line and permissions in that user's `authorized_keys`. Add `-v` for verbose SSH client output and run `sudo journalctl -u ssh -n 30` on the VPS. [Journal options](./05_xray.md#_5-3-validate-and-restart) |
| The client prompts repeatedly for the key passphrase | Check that the selected private key is the one you intended to use. Enter the passphrase you set when generating that file. If you lost it, use your existing session or provider console to authorize a new key. |
| The host fingerprint differs or SSH reports a changed key | Check the address and compare the key against the trusted provider console, including after a VPS reinstall. Update the saved key only after you confirm the new fingerprint. |
| You can sign in but `sudo` fails | Check the account's `sudo` group membership in the provider console and sign in again after a group change. A `sudo` prompt expects your Debian account password. |
