require("dotenv").config();
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function createAdmin() {
  const email = "admin@laundrolink.demo";
  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [
    email,
  ]);

  if (existing.rows.length > 0) {
    console.log("Admin account already exists:", email);
    await pool.end();
    return;
  }

  const hashed = bcrypt.hashSync("password123", 10);
  const id = uuid();

  await pool.query(
    "INSERT INTO users (id, role, name, email, phone, password) VALUES ($1,$2,$3,$4,$5,$6)",
    [id, "admin", "Platform Admin", email, "08000000000", hashed],
  );

  console.log("✅ Admin account created!");
  console.log("Email:", email);
  console.log("Password: password123");
  await pool.end();
}

createAdmin().catch((err) => {
  console.error("Failed to create admin:", err);
  process.exit(1);
});
