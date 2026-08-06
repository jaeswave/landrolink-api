const express = require("express");
const { pool } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

router.get("/", async (req, res) => {
  const { city, q } = req.query;
  let sql = `
    SELECT pp.*, u.name as owner_name, u.phone
    FROM provider_profiles pp
    JOIN users u ON u.id = pp.user_id
    WHERE pp.is_active = 1
  `;
  const params = [];
  if (city) {
    params.push(`%${city}%`);
    sql += ` AND pp.city ILIKE $${params.length}`;
  }
  if (q) {
    params.push(`%${q}%`);
    sql += ` AND (pp.business_name ILIKE $${params.length} OR pp.description ILIKE $${params.length})`;
  }
  sql += " ORDER BY pp.rating DESC";
  const { rows } = await pool.query(sql, params);
  res.json(rows);
});

router.get("/:id", async (req, res) => {
  const { rows } = await pool.query(
    `
    SELECT pp.*, u.name as owner_name, u.phone
    FROM provider_profiles pp
    JOIN users u ON u.id = pp.user_id
    WHERE pp.id = $1
  `,
    [req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ error: "Provider not found" });
  res.json(rows[0]);
});

router.get(
  "/me/profile",
  requireAuth,
  requireRole("provider"),
  async (req, res) => {
    const { rows } = await pool.query(
      "SELECT * FROM provider_profiles WHERE user_id = $1",
      [req.user.id],
    );
    if (!rows[0])
      return res.status(404).json({ error: "Provider profile not found" });
    res.json(rows[0]);
  },
);

router.put(
  "/me/profile",
  requireAuth,
  requireRole("provider"),
  async (req, res) => {
    const existing = await pool.query(
      "SELECT * FROM provider_profiles WHERE user_id = $1",
      [req.user.id],
    );
    if (!existing.rows[0])
      return res.status(404).json({ error: "Provider profile not found" });

    const {
      business_name,
      description,
      address,
      city,
      offers_pickup,
      offers_dropoff,
      price_wash_fold,
      price_dry_clean,
      price_ironing,
      turnaround_hours,
      is_active,
    } = req.body;

    await pool.query(
      `
    UPDATE provider_profiles SET
      business_name = COALESCE($1, business_name),
      description = COALESCE($2, description),
      address = COALESCE($3, address),
      city = COALESCE($4, city),
      offers_pickup = COALESCE($5, offers_pickup),
      offers_dropoff = COALESCE($6, offers_dropoff),
      price_wash_fold = COALESCE($7, price_wash_fold),
      price_dry_clean = COALESCE($8, price_dry_clean),
      price_ironing = COALESCE($9, price_ironing),
      turnaround_hours = COALESCE($10, turnaround_hours),
      is_active = COALESCE($11, is_active)
    WHERE user_id = $12
  `,
      [
        business_name,
        description,
        address,
        city,
        offers_pickup,
        offers_dropoff,
        price_wash_fold,
        price_dry_clean,
        price_ironing,
        turnaround_hours,
        is_active,
        req.user.id,
      ],
    );

    const { rows } = await pool.query(
      "SELECT * FROM provider_profiles WHERE user_id = $1",
      [req.user.id],
    );
    res.json(rows[0]);
  },
);

module.exports = router;
