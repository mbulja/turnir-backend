/*const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config();

const app = express();

const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

// Ažurirani CORS s dodatnim domenama i headers
app.use(cors({
  origin: [
    'http://localhost:5173',
    'https://podstrana-kickoff-tracker.vercel.app',
    'https://malonogometniturnirpodstrana.hr',
    'https://www.malonogometniturnirpodstrana.hr',
    'https://7bb30749-780e-4782-8d4b-be0625f9d860.lovableproject.com'
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'User-Agent']
}));

app.use(express.json());

// Helper funkcija za content type
function getImageContentType(url) {
  if (url.endsWith('.jpg') || url.endsWith('.jpeg')) return 'image/jpeg';
  if (url.endsWith('.png')) return 'image/png';
  if (url.endsWith('.gif')) return 'image/gif';
  if (url.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

// Serviranje statičkih datoteka s headers za mobile
app.use('/uploads2', (req, res, next) => {
  // Omogući cross-origin zahtjeve za slike
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET');
  res.header('Access-Control-Allow-Headers', 'Content-Type');

  // Cache headers za optimizaciju
  if (req.url.match(/\.(jpg|jpeg|png|gif|webp)$/)) {
    res.header('Cache-Control', 'public, max-age=31536000');
    res.header('Content-Type', getImageContentType(req.url));
  }

  next();
}, express.static(path.join(__dirname, 'uploads2')));

console.log('Static files path:', path.join(__dirname, 'uploads2'));

app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server radi na portu ${PORT}`);
});
*/
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET environment variable is not set. Refusing to start.');
  process.exit(1);
}

const app = express();

const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:8080',
  'https://podstrana-kickoff-tracker.vercel.app',
  'https://malonogometniturnirpodstrana.hr',
  'https://www.malonogometniturnirpodstrana.hr',
  'https://7bb30749-780e-4782-8d4b-be0625f9d860.lovableproject.com',
];

app.use(cors({
  origin: ALLOWED_ORIGINS,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'User-Agent'],
}));

app.use(express.json());

app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: ALLOWED_ORIGINS, credentials: true },
});

require('./socketManager').init(io);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server radi na portu ${PORT}`);
});
