// routes.js
import express from "express";
import crypto from "crypto";
import { insertTunnel, updateTunnel, deleteTunnel, getTunnel, getAllTunnels } from "./db.js";
import { createWgConf, createIpsecConf, startTunnel, stopTunnel } from "./vpn.js";

const router = express.Router();

router.post("/tunnels", (req, res) => {
  try {
    const body = req.body;
    const id = crypto.randomUUID();
    if (!["wireguard", "ipsec"].includes(body.type))
      return res.status(400).json({ success: false, error: "Type non supporté" });

    let meta;
    if (body.type === "wireguard") meta = createWgConf(id, body);
    else meta = createIpsecConf(id, body);

    insertTunnel.run(id, body.name, body.type, "configured", JSON.stringify(meta));
    res.status(201).json({ success: true, data: { id, name: body.name, type: body.type, status: "configured", meta } });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

router.post("/tunnels/:id/start", async (req, res) => {
  const t = getTunnel.get(req.params.id);
  if (!t) return res.status(404).json({ success: false, error: "Introuvable" });
  try {
    await startTunnel(t);
    updateTunnel.run("up", t.meta, t.id);
    res.json({ success: true, data: { ...t, status: "up" } });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

router.post("/tunnels/:id/stop", async (req, res) => {
  const t = getTunnel.get(req.params.id);
  if (!t) return res.status(404).json({ success: false, error: "Introuvable" });
  try {
    await stopTunnel(t);
    updateTunnel.run("down", t.meta, t.id);
    res.json({ success: true, data: { ...t, status: "down" } });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

router.get("/tunnels/:id", (req, res) => {
  const t = getTunnel.get(req.params.id);
  if (!t) return res.status(404).json({ success: false, error: "Introuvable" });
  res.json({ success: true, data: { ...t, meta: JSON.parse(t.meta) } });
});

router.get("/tunnels", (req, res) => {
  const all = getAllTunnels.all();
  res.json({ success: true, data: all.map(t => ({ ...t, meta: JSON.parse(t.meta) })) });
});

router.delete("/tunnels/:id", (req, res) => {
  const t = getTunnel.get(req.params.id);
  if (!t) return res.status(404).json({ success: false, error: "Introuvable" });
  deleteTunnel.run(req.params.id);
  res.json({ success: true, deleted: true });
});

export default router;
