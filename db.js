// db.js — поставување на SQLite базата и почетни (seed) податоци.
// Користиме better-sqlite3 бидејќи е синхронен и многу едноставен за мали проекти.

const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'bookings.db'));
db.pragma('journal_mode = WAL');

// --- Шема ---
db.exec(`
  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    price INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    date TEXT NOT NULL,        -- формат YYYY-MM-DD
    time TEXT NOT NULL,        -- формат HH:MM
    status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | cancelled
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (service_id) REFERENCES services(id)
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(date);
`);

// --- Seed на услуги (само ако табелата е празна) ---
const count = db.prepare('SELECT COUNT(*) AS c FROM services').get().c;
if (count === 0) {
  const insert = db.prepare(
    'INSERT INTO services (name, duration_minutes, price) VALUES (?, ?, ?)'
  );
  const seed = db.transaction((rows) => {
    rows.forEach((r) => insert.run(r.name, r.duration, r.price));
  });
  seed([
    { name: 'Машко шишање', duration: 30, price: 400 },
    { name: 'Женско шишање & фен', duration: 60, price: 900 },
    { name: 'Боја на коса', duration: 90, price: 1800 },
    { name: 'Маникир', duration: 45, price: 600 },
    { name: 'Педикир', duration: 60, price: 800 },
  ]);
}

module.exports = db;
