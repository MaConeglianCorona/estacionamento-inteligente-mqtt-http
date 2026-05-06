const mqtt = require("mqtt");
const { v4: uuidv4 } = require("uuid");

const brokerUrl = process.env.MQTT_URL || "mqtt://localhost:1883";

const sectors = ["A", "B", "C"];
const SIMULATION_INTERVAL_MS = 1000; // 1 segundo = 1 minuto simulado

const spots = [];
const failures = new Map();
const forcedOccupied = new Set();

for (const sectorId of sectors) {
  for (let number = 1; number <= 30; number++) {
    const spotId = `${sectorId}-${String(number).padStart(2, "0")}`;

    spots.push({
      sectorId,
      spotId,
      state: "FREE",
      occupiedUntilTick: null,
      lastChangeTick: 0
    });
  }
}

let tick = 0;

const client = mqtt.connect(brokerUrl, {
  clientId: "parking-simulator",
  clean: true,
  reconnectPeriod: 2000
});

function nowIso() {
  return new Date().toISOString();
}

function getHourInSimulatedDay() {
  return Math.floor((tick / 60) % 24);
}

function getArrivalProbability(hour) {
  if (hour >= 7 && hour <= 9) return 0.18;
  if (hour >= 17 && hour <= 19) return 0.12;
  if (hour >= 10 && hour <= 16) return 0.06;
  return 0.02;
}

function getDepartureProbability(hour) {
  if (hour >= 16 && hour <= 20) return 0.12;
  if (hour >= 11 && hour <= 15) return 0.05;
  return 0.02;
}

function getRandomStayMinutes() {
  return Math.floor(30 + Math.random() * 330);
}

function publishGatewayStatus() {
  for (const sectorId of sectors) {
    const payload = {
      ts: nowIso(),
      sectorId,
      status: "online",
      source: "gateway"
    };

    client.publish(
      `campus/parking/sectors/${sectorId}/gateway/status`,
      JSON.stringify(payload),
      { qos: 1, retain: true }
    );
  }
}

function publishSpotEvent(spot, state, source = "sensor") {
  const payload = {
    eventId: uuidv4(),
    ts: nowIso(),
    sectorId: spot.sectorId,
    spotId: spot.spotId,
    state,
    source
  };

  client.publish(
    `campus/parking/sectors/${spot.sectorId}/spots/${spot.spotId}/events`,
    JSON.stringify(payload),
    { qos: 1, retain: false }
  );

  console.log(`[${spot.sectorId}] ${spot.spotId} -> ${state}`);
}

function updateNormalSpot(spot, hour) {
  if (forcedOccupied.has(spot.spotId)) {
    if (spot.state !== "OCCUPIED") {
      spot.state = "OCCUPIED";
      publishSpotEvent(spot, "OCCUPIED", "gateway");
    }

    return;
  }

  if (spot.state === "FREE") {
    const arrivalProbability = getArrivalProbability(hour);

    if (Math.random() < arrivalProbability) {
      spot.state = "OCCUPIED";
      spot.occupiedUntilTick = tick + getRandomStayMinutes();
      spot.lastChangeTick = tick;
      publishSpotEvent(spot, "OCCUPIED");
    }

    return;
  }

  if (spot.state === "OCCUPIED") {
    const shouldLeaveByTime = spot.occupiedUntilTick !== null && tick >= spot.occupiedUntilTick;
    const shouldLeaveByProbability = Math.random() < getDepartureProbability(hour);

    if (shouldLeaveByTime || shouldLeaveByProbability) {
      spot.state = "FREE";
      spot.occupiedUntilTick = null;
      spot.lastChangeTick = tick;
      publishSpotEvent(spot, "FREE");
    }
  }
}

function updateFailureSpot(spot, failureType) {
  if (failureType === "stuck_occupied") {
    spot.state = "OCCUPIED";
    publishSpotEvent(spot, "OCCUPIED", "sensor");
    return;
  }

  if (failureType === "stuck_free") {
    spot.state = "FREE";
    publishSpotEvent(spot, "FREE", "sensor");
    return;
  }

  if (failureType === "flapping") {
    spot.state = spot.state === "FREE" ? "OCCUPIED" : "FREE";
    publishSpotEvent(spot, spot.state, "sensor");
  }
}

function simulationTick() {
  tick++;

  const hour = getHourInSimulatedDay();

  for (const spot of spots) {
    const failureType = failures.get(spot.spotId);

    if (failureType) {
      updateFailureSpot(spot, failureType);
      continue;
    }

    updateNormalSpot(spot, hour);
  }

  if (tick % 15 === 0) {
    publishGatewayStatus();
  }
}

function setFailure(spotId, type) {
  failures.set(spotId, type);
  console.log(`Falha configurada: ${spotId} -> ${type}`);
}

function clearFailure(spotId) {
  failures.delete(spotId);
  console.log(`Falha removida: ${spotId}`);
}

function forceFillSector(sectorId, occupiedCount = 28) {
  const normalizedSector = String(sectorId || "").toUpperCase();
  const count = Math.min(Number(occupiedCount) || 28, 30);

  const sectorSpots = spots
    .filter((spot) => spot.sectorId === normalizedSector)
    .slice(0, count);

  for (const spot of sectorSpots) {
    forcedOccupied.add(spot.spotId);
    spot.state = "OCCUPIED";
    spot.occupiedUntilTick = null;
    spot.lastChangeTick = tick;
    publishSpotEvent(spot, "OCCUPIED", "gateway");
  }

  console.log(`Setor ${normalizedSector} forçado para ${count}/30 vagas ocupadas.`);

  return {
    sectorId: normalizedSector,
    occupiedCount: count,
    occupancyRate: Number((count / 30).toFixed(2))
  };
}

function clearForcedSector(sectorId) {
  const normalizedSector = String(sectorId || "").toUpperCase();

  for (const spot of spots.filter((item) => item.sectorId === normalizedSector)) {
    forcedOccupied.delete(spot.spotId);
  }

  console.log(`Ocupação forçada removida do setor ${normalizedSector}.`);

  return {
    sectorId: normalizedSector,
    message: "Ocupação forçada removida"
  };
}

client.on("connect", () => {
  console.log(`Simulador conectado ao broker MQTT: ${brokerUrl}`);
  console.log("Simulando 90 sensores e 3 gateways.");
  console.log("Tempo simulado: 1 segundo = 1 minuto.");

  publishGatewayStatus();

  setInterval(simulationTick, SIMULATION_INTERVAL_MS);
});

client.on("error", (error) => {
  console.error("Erro no simulador MQTT:", error.message);
});

module.exports = {
  setFailure,
  clearFailure,
  forceFillSector,
  clearForcedSector,
  spots,
  failures,
  forcedOccupied
};
