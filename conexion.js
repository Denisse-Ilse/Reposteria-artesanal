require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'reposteria',
  // Algunos hostings gratuitos de MySQL solo aceptan conexiones con SSL
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true, // devuelve DECIMAL como número y no como texto
  dateStrings: true // devuelve las fechas (DATE) como texto AAAA-MM-DD
});

module.exports = pool;
