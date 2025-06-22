const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config();

const app = express();

const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

app.use(cors({
  origin: ['http://localhost:5173', 'https://podstrana-kickoff-tracker.vercel.app', 'https://malonogometniturnirpodstrana.hr', 'https://www.malonogometniturnirpodstrana.hr' ],
  credentials: true
}));
app.use(express.json());

app.use('/public', express.static(path.join(__dirname, 'public')));

app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes); 

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server radi na portu ${PORT}`);
});
