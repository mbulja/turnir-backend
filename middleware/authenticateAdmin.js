 // middleware/authenticateAdmin.js
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'tajni_kljuc_za_potpis';

const authenticateAdmin = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return res.status(401).json({ error: 'Token nije poslan.' });

  const token = authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token nije poslan.' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Nevažeći token.' });
  }
};

module.exports = authenticateAdmin;

