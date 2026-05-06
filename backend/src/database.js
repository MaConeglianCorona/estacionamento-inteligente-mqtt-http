const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");

const dataDir = path.join(__dirname, "../../data");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "parking.db");

const db = new sqlite3.Database(dbPath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (error) {
      if (error) {
        reject(error);
        return;
      }

      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(rows);
    });
  });
}

async function createTables() {
  await run(`
    CREATE TABLE IF NOT EXISTS spots (
      spotId TEXT PRIMARY KEY,
      sectorId TEXT NOT NULL,
      currentState TEXT NOT NULL,
      lastChangeTs TEXT,
      lastEventId TEXT
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS spot_events (
      eventId TEXT PRIMARY KEY,
      ts TEXT NOT NULL,
      sectorId TEXT NOT NULL,
      spotId TEXT NOT NULL,
      state TEXT NOT NULL,
      rawPayloadJson TEXT NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS sector_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      sectorId TEXT NOT NULL,
      occupiedCount INTEGER NOT NULL,
      freeCount INTEGER NOT NULL,
      occupancyRate REAL NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tsOpen TEXT NOT NULL,
      tsClose TEXT,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      sectorId TEXT NOT NULL,
      spotId TEXT NOT NULL,
      evidenceJson TEXT NOT NULL,
      status TEXT NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS recommendations_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      fromSector TEXT NOT NULL,
      recommendedSector TEXT,
      reason TEXT NOT NULL,
      dataJson TEXT NOT NULL
    )
  `);
}

async function initializeSpots() {
  const sectors = ["A", "B", "C"];

  for (const sectorId of sectors) {
    for (let number = 1; number <= 30; number++) {
      const spotId = `${sectorId}-${String(number).padStart(2, "0")}`;

      await run(
        `
        INSERT OR IGNORE INTO spots (
          spotId,
          sectorId,
          currentState,
          lastChangeTs,
          lastEventId
        ) VALUES (?, ?, ?, ?, ?)
        `,
        [spotId, sectorId, "FREE", new Date().toISOString(), null]
      );
    }
  }
}

async function initDatabase() {
  await createTables();
  await initializeSpots();

  console.log("Banco de dados SQLite inicializado.");
  console.log(`Arquivo do banco: ${dbPath}`);
}

module.exports = {
  db,
  run,
  get,
  all,
  initDatabase
};
