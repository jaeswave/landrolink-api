const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { v4: uuid } = require("uuid");
const { pool } = require("../db");

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: "7d" },
  );
}

router.post("/signup", async (req, res) => {
  const { role, name, email, phone, password, businessName, city, address } =
    req.body;

  if (!role || !name || !email || !password) {
    return res
      .status(400)
      .json({ error: "role, name, email and password are required" });
  }
  if (!["customer", "provider"].includes(role)) {
    return res.status(400).json({ error: "role must be customer or provider" });
  }

  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [
    email,
  ]);
  if (existing.rows.length > 0) {
    return res
      .status(409)
      .json({ error: "An account with this email already exists" });
  }

  const hashed = bcrypt.hashSync(password, 10);
  const userId = uuid();

  await pool.query(
    "INSERT INTO users (id, role, name, email, phone, password) VALUES ($1,$2,$3,$4,$5,$6)",
    [userId, role, name, email, phone || null, hashed],
  );

  if (role === "provider") {
    if (!businessName) {
      return res
        .status(400)
        .json({ error: "businessName is required for provider signup" });
    }
    await pool.query(
      `INSERT INTO provider_profiles (id, user_id, business_name, address, city) VALUES ($1,$2,$3,$4,$5)`,
      [uuid(), userId, businessName, address || "", city || ""],
    );
  }

  const user = { id: userId, role, name, email };
  const token = signToken(user);
  res.status(201).json({ token, user });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [
    email,
  ]);
  const user = rows[0];
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, role: user.role, name: user.name, email: user.email },
  });
});

module.exports = router;
