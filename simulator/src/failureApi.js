const express = require("express");
const {
  setFailure,
  clearFailure,
  forceFillSector,
  clearForcedSector,
  failures
} = require("./simulator");

const app = express();
const port = process.env.SIMULATOR_API_PORT || 4000;

app.use(express.json());

const allowedFailureTypes = ["stuck_occupied", "stuck_free", "flapping"];

app.get("/", (req, res) => {
  res.json({
    name: "Parking Simulator Failure API",
    status: "online",
    endpoints: [
      "GET /simulator/failures",
      "POST /simulator/failures",
      "DELETE /simulator/failures/:spotId",
      "POST /simulator/sectors/:sectorId/fill",
      "DELETE /simulator/sectors/:sectorId/fill"
    ]
  });
});

app.get("/simulator/failures", (req, res) => {
  const items = Array.from(failures.entries()).map(([spotId, type]) => ({
    spotId,
    type
  }));

  res.json({
    total: items.length,
    failures: items
  });
});

app.post("/simulator/failures", (req, res) => {
  const { spotId, type } = req.body;

  if (!spotId || !type) {
    return res.status(400).json({
      error: "Informe spotId e type",
      example: {
        spotId: "A-07",
        type: "flapping"
      }
    });
  }

  if (!allowedFailureTypes.includes(type)) {
    return res.status(400).json({
      error: "Tipo de falha inválido",
      allowedFailureTypes
    });
  }

  setFailure(String(spotId).toUpperCase(), type);

  res.json({
    message: "Falha configurada",
    spotId: String(spotId).toUpperCase(),
    type
  });
});

app.delete("/simulator/failures/:spotId", (req, res) => {
  const spotId = String(req.params.spotId || "").toUpperCase();

  clearFailure(spotId);

  res.json({
    message: "Falha removida",
    spotId
  });
});

app.post("/simulator/sectors/:sectorId/fill", (req, res) => {
  const sectorId = String(req.params.sectorId || "").toUpperCase();
  const occupiedCount = Number(req.body.occupiedCount || 28);

  const result = forceFillSector(sectorId, occupiedCount);

  res.json({
    message: "Setor ocupado artificialmente para teste de recomendação",
    ...result
  });
});

app.delete("/simulator/sectors/:sectorId/fill", (req, res) => {
  const sectorId = String(req.params.sectorId || "").toUpperCase();

  const result = clearForcedSector(sectorId);

  res.json(result);
});

app.listen(port, () => {
  console.log(`API de falhas do simulador rodando na porta ${port}`);
});
