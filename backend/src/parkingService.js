const { run, get, all } = require("./database");
const { detectIncidentsForEvent } = require("./incidentService");

function nowIso() {
  return new Date().toISOString();
}

async function ingestSpotEvent(event) {
  if (!event || !event.eventId || !event.ts || !event.sectorId || !event.spotId || !event.state) {
    throw new Error("Evento inválido. Campos obrigatórios: eventId, ts, sectorId, spotId, state.");
  }

  if (!["FREE", "OCCUPIED"].includes(event.state)) {
    throw new Error("Estado inválido. Use FREE ou OCCUPIED.");
  }

  const existingEvent = await get(
    "SELECT eventId FROM spot_events WHERE eventId = ?",
    [event.eventId]
  );

  if (existingEvent) {
    return {
      inserted: false,
      reason: "Evento duplicado ignorado por eventId",
      eventId: event.eventId
    };
  }

  const spot = await get(
    "SELECT spotId, currentState FROM spots WHERE spotId = ?",
    [event.spotId]
  );

  if (!spot) {
    throw new Error(`Vaga não encontrada: ${event.spotId}`);
  }

  await run(
    `
    INSERT INTO spot_events (
      eventId,
      ts,
      sectorId,
      spotId,
      state,
      rawPayloadJson
    ) VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      event.eventId,
      event.ts,
      event.sectorId,
      event.spotId,
      event.state,
      JSON.stringify(event)
    ]
  );

  await run(
    `
    UPDATE spots
    SET currentState = ?,
        lastChangeTs = ?,
        lastEventId = ?
    WHERE spotId = ?
    `,
    [event.state, event.ts, event.eventId, event.spotId]
  );

  await createSectorSnapshot(event.sectorId);
  await detectIncidentsForEvent(event);

  return {
    inserted: true,
    eventId: event.eventId,
    spotId: event.spotId,
    state: event.state
  };
}

async function getMap() {
  const spots = await all(
    `
    SELECT spotId, sectorId, currentState, lastChangeTs, lastEventId
    FROM spots
    ORDER BY sectorId, spotId
    `
  );

  const sectors = ["A", "B", "C"].map((sectorId) => {
    const sectorSpots = spots.filter((spot) => spot.sectorId === sectorId);

    return {
      sectorId,
      totalSpots: sectorSpots.length,
      occupiedCount: sectorSpots.filter((spot) => spot.currentState === "OCCUPIED").length,
      freeCount: sectorSpots.filter((spot) => spot.currentState === "FREE").length,
      spots: sectorSpots
    };
  });

  return {
    ts: nowIso(),
    sectors
  };
}

async function getSectors() {
  const rows = await all(
    `
    SELECT
      sectorId,
      COUNT(*) AS totalSpots,
      SUM(CASE WHEN currentState = 'OCCUPIED' THEN 1 ELSE 0 END) AS occupiedCount,
      SUM(CASE WHEN currentState = 'FREE' THEN 1 ELSE 0 END) AS freeCount,
      MAX(lastChangeTs) AS lastUpdateTs
    FROM spots
    GROUP BY sectorId
    ORDER BY sectorId
    `
  );

  return rows.map((row) => ({
    sectorId: row.sectorId,
    totalSpots: row.totalSpots,
    occupiedCount: row.occupiedCount,
    freeCount: row.freeCount,
    occupancyRate: Number((row.occupiedCount / row.totalSpots).toFixed(2)),
    lastUpdateTs: row.lastUpdateTs
  }));
}

async function getSectorSpots(sectorId) {
  return all(
    `
    SELECT spotId, sectorId, currentState, lastChangeTs, lastEventId
    FROM spots
    WHERE sectorId = ?
    ORDER BY spotId
    `,
    [sectorId]
  );
}

async function getFreeSpots(sectorId, limit = 10) {
  return all(
    `
    SELECT spotId, sectorId, currentState, lastChangeTs
    FROM spots
    WHERE sectorId = ?
      AND currentState = 'FREE'
    ORDER BY spotId
    LIMIT ?
    `,
    [sectorId, Number(limit)]
  );
}

async function createSectorSnapshot(sectorId) {
  const sector = await get(
    `
    SELECT
      sectorId,
      COUNT(*) AS totalSpots,
      SUM(CASE WHEN currentState = 'OCCUPIED' THEN 1 ELSE 0 END) AS occupiedCount,
      SUM(CASE WHEN currentState = 'FREE' THEN 1 ELSE 0 END) AS freeCount
    FROM spots
    WHERE sectorId = ?
    GROUP BY sectorId
    `,
    [sectorId]
  );

  if (!sector) {
    return null;
  }

  const occupancyRate = Number((sector.occupiedCount / sector.totalSpots).toFixed(2));

  await run(
    `
    INSERT INTO sector_snapshots (
      ts,
      sectorId,
      occupiedCount,
      freeCount,
      occupancyRate
    ) VALUES (?, ?, ?, ?, ?)
    `,
    [nowIso(), sectorId, sector.occupiedCount, sector.freeCount, occupancyRate]
  );

  return {
    sectorId,
    occupiedCount: sector.occupiedCount,
    freeCount: sector.freeCount,
    occupancyRate
  };
}

async function getTurnoverReport(sectorId, from, to) {
  const params = [sectorId];
  let dateFilter = "";

  if (from) {
    dateFilter += " AND ts >= ?";
    params.push(from);
  }

  if (to) {
    dateFilter += " AND ts <= ?";
    params.push(to);
  }

  const row = await get(
    `
    SELECT COUNT(*) AS turnover
    FROM spot_events
    WHERE sectorId = ?
      AND state = 'OCCUPIED'
      ${dateFilter}
    `,
    params
  );

  return {
    sectorId,
    from: from || null,
    to: to || null,
    turnover: row.turnover
  };
}

module.exports = {
  ingestSpotEvent,
  getMap,
  getSectors,
  getSectorSpots,
  getFreeSpots,
  getTurnoverReport,
  createSectorSnapshot
};
