import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  multipleStatements: true
};

async function setupDatabase() {
  let connection;
  try {
    console.log('Connecting to MySQL...');
    connection = await mysql.createConnection(dbConfig);
    console.log('Connected.');

    const schemaSql = fs.readFileSync(path.join(__dirname, 'full_schema.sql'), 'utf8');
    
    console.log('Running schema setup...');
    await connection.query(schemaSql);
    console.log('Database setup completed successfully.');

  } catch (error) {
    console.error('Database setup failed:', error);
  } finally {
    if (connection) await connection.end();
  }
}

setupDatabase();
