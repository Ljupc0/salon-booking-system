// server.js — Express бекенд за системот за резервации.
// Стартувај со: npm install, потоа npm start (по копирање на .env.example во .env)

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const OPEN_HOUR = Number(process.env.OPEN_HOUR || 9);
const CLOSE_HOUR = Number(process.env.CLOSE_HOUR || 19);
const SLOT_MINUTES = Number(process.env.SLOT_MINUTES || 30);
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'promeni-me-123';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Помошни функции ----------

function generateSlots() {
  const slots = [];
  let minutesFromMidnight = OPEN_HOUR * 60;
  const endMinutes = CLOSE_HOUR * 60;
  while (minutesFromMidnight < endMinutes) {
    const h = String(Math.floor(minutesFromMidnight / 60)).padStart(2, '0');
    const m = String(minutesFromMidnight % 60).padStart(2, '0');
    slots.push(`${h}:${m}`);
    minutesFromMidnight += SLOT_MINUTES;
  }
  return slots;
}

// Едноставен HTTP Basic Auth за admin рутите (доволно за мал проект / демо клиент)
function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');
  if (scheme !== 'Basic' || !encoded) {
    res.set('WWW-Authenticate', 'Basic realm="admin"');
    return res.status(401).json({ error: 'Потребна е автентикација.' });
  }
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const [user, pass] = decoded.split(':');
  if (user === ADMIN_USER && pass === ADMIN_PASSWORD) return next();
  res.set('WWW-Authenticate', 'Basic realm="admin"');
  return res.status(401).json({ error: 'Погрешни податоци за најава.' });
}

// ---------- Јавни рути ----------

// Листа на услуги
app.get('/api/services', (req, res) => {
  const services = db.prepare('SELECT * FROM services ORDER BY id').all();
  res.json(services);
});

// Слободни термини за даден датум (YYYY-MM-DD)
app.get('/api/availability', (req, res) => {
  const { date } = req.query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Потребен е валиден датум (YYYY-MM-DD).' });
  }
  const taken = db
    .prepare("SELECT time FROM bookings WHERE date = ? AND status = 'confirmed'")
    .all(date)
    .map((r) => r.time);

  const allSlots = generateSlots();
  const available = allSlots.filter((s) => !taken.includes(s));
  res.json({ date, available, taken });
});

// Нова резервација
app.post('/api/bookings', (req, res) => {
  const { service_id, customer_name, customer_phone, date, time } = req.body || {};

  if (!service_id || !customer_name || !customer_phone || !date || !time) {
    return res.status(400).json({ error: 'Сите полиња се задолжителни.' });
  }
  const service = db.prepare('SELECT * FROM services WHERE id = ?').get(service_id);
  if (!service) return res.status(400).json({ error: 'Услугата не постои.' });

  const clash = db
    .prepare("SELECT id FROM bookings WHERE date = ? AND time = ? AND status = 'confirmed'")
    .get(date, time);
  if (clash) {
    return res.status(409).json({ error: 'Терминот е веќе зафатен. Одбери друг.' });
  }

  const insert = db.prepare(`
    INSERT INTO bookings (service_id, customer_name, customer_phone, date, time)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = insert.run(service_id, customer_name.trim(), customer_phone.trim(), date, time);

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(booking);
});

// ---------- Admin рути (заштитени со Basic Auth) ----------

// Сите резервации (со детали за услугата), опционално филтрирани по датум
app.get('/api/bookings', requireAdmin, (req, res) => {
  const { date } = req.query;
  let rows;
  if (date) {
    rows = db
      .prepare(`
        SELECT b.*, s.name AS service_name, s.price AS service_price
        FROM bookings b JOIN services s ON s.id = b.service_id
        WHERE b.date = ?
        ORDER BY b.time
      `)
      .all(date);
  } else {
    rows = db
      .prepare(`
        SELECT b.*, s.name AS service_name, s.price AS service_price
        FROM bookings b JOIN services s ON s.id = b.service_id
        ORDER BY b.date DESC, b.time
      `)
      .all();
  }
  res.json(rows);
});

// Откажување резервација
app.delete('/api/bookings/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const result = db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Резервацијата не е најдена.' });
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Salon Lumen API работи на http://localhost:${PORT}`);
});
