import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { pool } from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, "../../../database/migrations");

/**
 * Splits SQL script into executable individual statements.
 * Strips comments and trims whitespace.
 */
function parseSqlStatements(sqlContent) {
  return sqlContent
    .split(/;\s*$/m)
    .map((stmt) => stmt.trim())
    .filter((stmt) => {
      // Filter out comments and empty statements
      const cleaned = stmt.replace(/^--.*$/gm, "").trim();
      return cleaned.length > 0;
    });
}

const SCHEMA_FILE = path.resolve(__dirname, "../../../database/schema.sql");

/**
 * Applies database/schema.sql, which is written to be safe to re-run: missing
 * tables, columns and indexes are added and existing data is left alone.
 * Runs on a one-off connection that allows multiple statements.
 */
export async function applySchemaFile(file = SCHEMA_FILE) {
  let sql;
  try {
    sql = await fs.readFile(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
  // The file selects its own database; use the one from .env instead.
  sql = sql.replace(/^\s*CREATE DATABASE[^;]*;/im, "").replace(/^\s*USE\s+\w+\s*;/im, "");
  const settings = {
    host: (process.env.DB_HOST || "localhost").trim(),
    port: Number(process.env.DB_PORT || 3306),
    user: (process.env.DB_USER || "root").trim(),
    password: process.env.DB_PASSWORD || "",
    multipleStatements: true,
  };
  const dbName = (process.env.DB_NAME || "barber_queue").trim().replace(/[^\w$]/g, "");
  let connection;
  try {
    connection = await mysql.createConnection({ ...settings, database: dbName });
  } catch (error) {
    if (error.code !== "ER_BAD_DB_ERROR") throw error;
    // First run: create the (empty) database, then connect to it.
    const admin = await mysql.createConnection(settings);
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await admin.end();
    connection = await mysql.createConnection({ ...settings, database: dbName });
  }
  try {
    await connection.query("SET time_zone = '+00:00'");
    await connection.query(sql);
    return true;
  } finally {
    await connection.end();
  }
}

/**
 * Executes all pending numbered SQL migrations in database/migrations/.
 */
export async function runMigrations(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const connection = await pool.getConnection();

  try {
    // 1. Ensure migrations tracking table exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(120) PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    // 2. Read all .sql files in migrations directory
    let files = [];
    try {
      files = await fs.readdir(migrationsDir);
    } catch (err) {
      if (err.code === "ENOENT") {
        console.warn(`Migrations directory not found at: ${migrationsDir}`);
        return [];
      }
      throw err;
    }

    const migrationFiles = files
      .filter((file) => file.endsWith(".sql"))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (!migrationFiles.length) {
      return [];
    }

    // 3. Fetch already applied migrations
    const [appliedRows] = await connection.query(
      "SELECT version FROM schema_migrations",
    );
    const appliedSet = new Set(appliedRows.map((row) => row.version));

    // 4. Run pending migrations in sorted order
    const appliedThisRun = [];

    for (const file of migrationFiles) {
      if (appliedSet.has(file)) {
        continue;
      }

      console.log(`Running migration: ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sqlContent = await fs.readFile(filePath, "utf8");
      const statements = parseSqlStatements(sqlContent);

      for (const statement of statements) {
        if (!statement) continue;
        try {
          await connection.query(statement);
        } catch (stmtError) {
          throw new Error(
            `Migration failed in file "${file}": ${stmtError.message}\nStatement:\n${statement}`,
          );
        }
      }

      await connection.query(
        "INSERT INTO schema_migrations (version) VALUES (?)",
        [file],
      );

      console.log(`✓ Migration applied successfully: ${file}`);
      appliedThisRun.push(file);
    }

    return appliedThisRun;
  } finally {
    connection.release();
  }
}

// Allow direct execution: `node src/config/migrate.js`
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log("Starting database migrations...");
  runMigrations()
    .then((applied) => {
      if (applied.length) {
        console.log(`Successfully applied ${applied.length} migration(s).`);
      } else {
        console.log("Database schema is already up to date.");
      }
      process.exit(0);
    })
    .catch((error) => {
      console.error("Migration execution failed:", error);
      process.exit(1);
    });
}

export default runMigrations;

