// app.js
import express from "express";
import morgan from "morgan";
import router from "./routes.js";
import cors from "cors";

const app = express();

// Token pour API, par défaut "changeme-secret"
const API_TOKEN = process.env.VPN_API_TOKEN || "changeme-secret";

// Middleware
app.use(cors());
app.use(express.json());
app.use(morgan("tiny"));

// Auth middleware
app.use((req, res, next) => {
  const auth = req.headers["authorization"];
  console.log("Authorization reçu:", auth);

  // En dev, bypass auth
  if (process.env.NODE_ENV === "development") {
    return next();
  }

  if (!auth || auth !== `Bearer ${API_TOKEN}`) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }

  next();
});

// Routes API
app.use("/api/v1", router);

// Démarrage serveur
const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`✅ VPN Manager API lancé sur http://localhost:${PORT}`)
);
