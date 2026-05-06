const { run, get, all } = require("./database");

function nowIso() {
  return new Date().toISOString();
}

async function getOpenIncident(type, spotId) {
  return get(
    `
    SELECT id, type, spotId, status
    FROM incidents
    WHERE type = ?
      AND spotId = ?
      AND status = 'open'
    LIMIT 1
    `,
    [type, spotId]
  );
}

async function createIncident({ type, severity, sectorId, spotId, evidence }) {
  const existing = await getOpenIncident(type, spotId);

  if (existing) {
    return {
      created: false,
      incidentId: existing.id,
      reason: "Incidente já estava aberto"
    };
  }

  const result = await run(
    `
    INSERT INTO incidents (
      tsOpen,
      tsClose,
      type,
      severity,
      sectorId,
      spotId,
      evidenceJson,
      status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      nowIso(),
      null,
      type,
      severity,
      sectorId,
      spotId,
      JSON.stringify(evidence),
      "open"
    ]
  );

  console.log(`Incidente detectado: ${type} na vaga ${spotId}`);

  return {
    created: true,
    incidentId: result.lastID,
    type,
    spotId
  };
}

async function detectIncidentsForEvent(event) {
  const lastEvents = await all(
    `
    SELECT eventId, ts, sectorId, spotId, state
    FROM spot_events
    WHERE spotId = ?
    ORDER BY ts DESC
    LIMIT 8
    `,
    [event.spotId]
  );

  if (lastEvents.length < 4) {
    return [];
  }

  const createdIncidents = [];

  const recentStates = lastEvents.map((item) => item.state);

  const transitions = [];

  for (let index = 1; index < recentStates.length; index++) {
    if (recentStates[index] !== recentStates[index - 1]) {
      transitions.push({
        from: recentStates[index],
        to: recentStates[index - 1]
      });
    }
  }

  if (transitions.length >= 5) {
    const incident = await createIncident({
      type: "FLAPPING",
      severity: "HIGH",
      sectorId: event.sectorId,
      spotId: event.spotId,
      evidence: {
        reason: "Muitas trocas rápidas de estado nos últimos eventos",
        lastEvents
      }
    });

    createdIncidents.push(incident);
  }

  const lastSixEvents = lastEvents.slice(0, 6);

  if (lastSixEvents.length >= 6) {
    const allOccupied = lastSixEvents.every((item) => item.state === "OCCUPIED");
    const allFree = lastSixEvents.every((item) => item.state === "FREE");

    if (allOccupied) {
      const incident = await createIncident({
        type: "STUCK_OCCUPIED",
        severity: "MEDIUM",
        sectorId: event.sectorId,
        spotId: event.spotId,
        evidence: {
          reason: "Sensor enviou vários eventos consecutivos como ocupado",
          lastEvents: lastSixEvents
        }
      });

      createdIncidents.push(incident);
    }

    if (allFree) {
      const incident = await createIncident({
        type: "STUCK_FREE",
        severity: "MEDIUM",
        sectorId: event.sectorId,
        spotId: event.spotId,
        evidence: {
          reason: "Sensor enviou vários eventos consecutivos como livre",
          lastEvents: lastSixEvents
        }
      });

      createdIncidents.push(incident);
    }
  }

  return createdIncidents;
}

async function getIncidents(status) {
  const params = [];
  let filter = "";

  if (status) {
    filter = "WHERE status = ?";
    params.push(status);
  }

  return all(
    `
    SELECT
      id,
      tsOpen,
      tsClose,
      type,
      severity,
      sectorId,
      spotId,
      evidenceJson,
      status
    FROM incidents
    ${filter}
    ORDER BY tsOpen DESC
    `,
    params
  );
}

module.exports = {
  detectIncidentsForEvent,
  getIncidents
};
