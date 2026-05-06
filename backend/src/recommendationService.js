const { run } = require("./database");
const { getSectors } = require("./parkingService");

function nowIso() {
  return new Date().toISOString();
}

async function getRecommendation(fromSector) {
  const sectors = await getSectors();

  const origin = sectors.find((sector) => sector.sectorId === fromSector);

  if (!origin) {
    return {
      fromSector,
      recommendedSector: null,
      reason: `Setor ${fromSector} não encontrado`,
      ts: nowIso()
    };
  }

  if (origin.occupancyRate < 0.9) {
    const response = {
      fromSector,
      recommendedSector: fromSector,
      reason: `Setor ${fromSector} ainda possui ${origin.freeCount} vagas livres`,
      ts: nowIso()
    };

    await saveRecommendation(response, sectors);
    return response;
  }

  const candidates = sectors
    .filter((sector) => sector.sectorId !== fromSector)
    .sort((a, b) => b.freeCount - a.freeCount);

  const bestSector = candidates[0];

  const response = {
    fromSector,
    recommendedSector: bestSector ? bestSector.sectorId : null,
    reason: bestSector
      ? `Setor ${fromSector} está com ${Math.round(origin.occupancyRate * 100)}% de ocupação; Setor ${bestSector.sectorId} possui ${bestSector.freeCount} vagas livres`
      : `Setor ${fromSector} está lotado e não há setor alternativo disponível`,
    ts: nowIso()
  };

  await saveRecommendation(response, sectors);

  return response;
}

async function saveRecommendation(recommendation, sectors) {
  await run(
    `
    INSERT INTO recommendations_log (
      ts,
      fromSector,
      recommendedSector,
      reason,
      dataJson
    ) VALUES (?, ?, ?, ?, ?)
    `,
    [
      recommendation.ts,
      recommendation.fromSector,
      recommendation.recommendedSector,
      recommendation.reason,
      JSON.stringify({
        recommendation,
        sectors
      })
    ]
  );
}

module.exports = {
  getRecommendation
};
