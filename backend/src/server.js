const express = require("express");
const cors = require("cors");

const { initDatabase } = require("./database");
const {
  getMap,
  getSectors,
  getSectorSpots,
  getFreeSpots,
  getTurnoverReport
} = require("./parkingService");

const { getIncidents } = require("./incidentService");
const { getRecommendation } = require("./recommendationService");
const { startMqttClient } = require("./mqttClient");

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

function normalizeSectorId(value) {
  return String(value || "").trim().toUpperCase();
}

app.get("/", (req, res) => {
  res.json({
    name: "Estacionamento Inteligente MQTT + HTTP",
    status: "online",
    endpoints: [
      "/api/v1/map",
      "/api/v1/sectors",
      "/api/v1/sectors/:sectorId/spots",
      "/api/v1/sectors/:sectorId/free-spots?limit=10",
      "/api/v1/reports/turnover?sectorId=A&from=...&to=...",
      "/api/v1/incidents?status=open",
      "/api/v1/recommendation?fromSector=A"
    ]
  });
});

app.get("/api/v1/map", async (req, res) => {
  try {
    const data = await getMap();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/v1/sectors", async (req, res) => {
  try {
    const data = await getSectors();
    res.json({
      ts: new Date().toISOString(),
      sectors: data
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/v1/sectors/:sectorId/spots", async (req, res) => {
  try {
    const sectorId = normalizeSectorId(req.params.sectorId);
    const spots = await getSectorSpots(sectorId);

    res.json({
      sectorId,
      total: spots.length,
      spots
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/v1/sectors/:sectorId/free-spots", async (req, res) => {
  try {
    const sectorId = normalizeSectorId(req.params.sectorId);
    const limit = Number(req.query.limit || 10);
    const spots = await getFreeSpots(sectorId, limit);

    res.json({
      sectorId,
      limit,
      total: spots.length,
      spots
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/v1/reports/turnover", async (req, res) => {
  try {
    const sectorId = normalizeSectorId(req.query.sectorId || "A");
    const { from, to } = req.query;

    const report = await getTurnoverReport(sectorId, from, to);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/v1/incidents", async (req, res) => {
  try {
    const { status } = req.query;
    const incidents = await getIncidents(status);

    res.json({
      ts: new Date().toISOString(),
      total: incidents.length,
      incidents
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/v1/recommendation", async (req, res) => {
  try {
    const fromSector = normalizeSectorId(req.query.fromSector || "A");
    const recommendation = await getRecommendation(fromSector);

    res.json(recommendation);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

async function startServer() {
  await initDatabase();

  startMqttClient();

  app.listen(port, () => {
    console.log(`API HTTP rodando na porta ${port}`);
    console.log(`Acesse: http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error("Erro ao iniciar API:", error);
  process.exit(1);
});
