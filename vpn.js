// vpn.js
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import crypto from "crypto";

const CONFIG_DIR = "/etc/vpn-manager";

const runCmd = (cmd, args = [], timeout = 20000) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Timeout ${cmd} ${args.join(" ")}`));
    }, timeout);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr || `Exit code ${code}`));
    });
  });

const randomKey = () => crypto.randomBytes(32).toString("base64");
const safeName = (s) => s.replace(/[^a-zA-Z0-9_-]/g, "_");

// --- WireGuard ---
export const createWgConf = (id, cfg) => {
  const iface = safeName(cfg.name || `wg-${id}`);
  const privateKey = cfg.local?.private_key || randomKey();
  const address = cfg.local?.address;
  if (!address || !cfg.remote?.public_key || !cfg.remote?.endpoint)
    throw new Error("WireGuard: champs manquants");

  const conf = `
[Interface]
PrivateKey = ${privateKey}
Address = ${address}
ListenPort = ${cfg.listen_port || 51820}

[Peer]
PublicKey = ${cfg.remote.public_key}
${cfg.remote.preshared_key ? `PresharedKey = ${cfg.remote.preshared_key}` : ""}
Endpoint = ${cfg.remote.endpoint}
AllowedIPs = ${(cfg.remote.allowed_ips || []).join(", ")}
${cfg.remote.persistent_keepalive ? `PersistentKeepalive = ${cfg.remote.persistent_keepalive}` : ""}
`.trim();

  const filePath = path.join(CONFIG_DIR, `${iface}.conf`);
  fs.writeFileSync(filePath, conf, { mode: 0o600 });
  return { iface, filePath, privateKey };
};

// --- IPsec ---
export const createIpsecConf = (id, cfg) => {
  const name = safeName(cfg.name || `ipsec-${id}`);
  const fileBase = path.join(CONFIG_DIR, name);
  const confFile = `${fileBase}.conf`;
  const secretsFile = `${fileBase}.secrets`;

  if (!cfg.local?.id || !cfg.remote?.id || !cfg.remote?.public_ip)
    throw new Error("IPsec: champs manquants");

  const localSubs = (cfg.local.subnets || []).join(", ") || "0.0.0.0/0";
  const remoteSubs = (cfg.remote.subnets || []).join(", ") || "0.0.0.0/0";

  const ipsecConf = `
conn ${name}
  keyexchange=ikev2
  ike=${cfg.ike || "aes256gcm16-prfsha256-modp2048"}
  esp=${cfg.esp || "aes256gcm16-null"}
  left=%defaultroute
  leftid=${cfg.local.id}
  leftsubnet=${localSubs}
  right=${cfg.remote.public_ip}
  rightid=${cfg.remote.id}
  rightsubnet=${remoteSubs}
  auto=add
`.trim();

  let secrets = "";
  if (cfg.auth?.type === "psk") {
    secrets = `${cfg.local.id} ${cfg.remote.id} : PSK "${cfg.auth.psk}"`;
  } else throw new Error("IPsec: seul auth.type=psk supporté");

  fs.writeFileSync(confFile, ipsecConf, { mode: 0o600 });
  fs.writeFileSync(secretsFile, secrets, { mode: 0o600 });
  return { name, confFile, secretsFile };
};

// --- Start/Stop ---
export const startTunnel = async (tunnel) => {
  const meta = JSON.parse(tunnel.meta);
  if (tunnel.type === "wireguard") {
    await runCmd("wg-quick", ["up", meta.filePath]);
  } else {
    await runCmd("ipsec", ["reload"]);
    await runCmd("ipsec", ["up", meta.name]);
  }
};
export const stopTunnel = async (tunnel) => {
  const meta = JSON.parse(tunnel.meta);
  if (tunnel.type === "wireguard") {
    await runCmd("wg-quick", ["down", meta.filePath]);
  } else {
    await runCmd("ipsec", ["down", meta.name]);
  }
};
