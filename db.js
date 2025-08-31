// db.js
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

const CONFIG_DIR = "/etc/vpn-manager";
if (!fs.existsSync(CONFIG_DIR)) fs.mkdirSync(CONFIG_DIR, { recursive: true });

const DB_FILE = path.join(CONFIG_DIR, "vpn.db");
const db = new Database(DB_FILE);

db.exec(`
CREATE TABLE IF NOT EXISTS tunnels (
  id TEXT PRIMARY KEY,
  name TEXT,
  type TEXT,
  status TEXT,
  meta TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)
`);

export const insertTunnel = db.prepare(
  "INSERT INTO tunnels (id, name, type, status, meta) VALUES (?, ?, ?, ?, ?)"
);
export const updateTunnel = db.prepare(
  "UPDATE tunnels SET status=?, meta=? WHERE id=?"
);
export const deleteTunnel = db.prepare("DELETE FROM tunnels WHERE id=?");
export const getTunnel = db.prepare("SELECT * FROM tunnels WHERE id=?");
export const getAllTunnels = db.prepare("SELECT * FROM tunnels");

export default db;
