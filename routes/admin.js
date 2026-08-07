const express = require("express");
const { pool } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth, requireRole("admin"));

router.get("/stats", async (req, res) => {
  const totalCustomers = (
    await pool.query(`SELECT COUNT(*) as c FROM users WHERE role = 'customer'`)
  ).rows[0].c;
  const totalProviders = (
    await pool.query(`SELECT COUNT(*) as c FROM users WHERE role = 'provider'`)
  ).rows[0].c;
  const totalBookings = (await pool.query(`SELECT COUNT(*) as c FROM bookings`))
    .rows[0].c;
  const activeBookings = (
    await pool.query(
      `SELECT COUNT(*) as c FROM bookings WHERE status NOT IN ('completed','cancelled')`,
    )
  ).rows[0].c;
  const completedBookings = (
    await pool.query(
      `SELECT COUNT(*) as c FROM bookings WHERE status = 'completed'`,
    )
  ).rows[0].c;
  const totalRevenuePotential = (
    await pool.query(
      `SELECT COALESCE(SUM(estimated_price),0) as s FROM bookings WHERE status = 'completed'`,
    )
  ).rows[0].s;

  res.json({
    totalCustomers: parseInt(totalCustomers, 10),
    totalProviders: parseInt(totalProviders, 10),
    totalBookings: parseInt(totalBookings, 10),
    activeBookings: parseInt(activeBookings, 10),
    completedBookings: parseInt(completedBookings, 10),
    totalRevenuePotential: parseFloat(totalRevenuePotential),
  });
});

router.get("/users", async (req, res) => {
  const { rows } = await pool.query(`
    SELECT id, role, name, email, phone, created_at
    FROM users
    ORDER BY created_at DESC
  `);
  res.json(rows);
});

router.get("/providers", async (req, res) => {
  const { rows } = await pool.query(`
    SELECT pp.*, u.name as owner_name, u.email as owner_email, u.phone
    FROM provider_profiles pp
    JOIN users u ON u.id = pp.user_id
    ORDER BY pp.created_at DESC
  `);
  res.json(rows);
});

router.patch("/providers/:id/toggle-active", async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM provider_profiles WHERE id = $1",
    [req.params.id],
  );
  const provider = rows[0];
  if (!provider) return res.status(404).json({ error: "Provider not found" });

  const newStatus = provider.is_active ? 0 : 1;
  await pool.query(
    "UPDATE provider_profiles SET is_active = $1 WHERE id = $2",
    [newStatus, req.params.id],
  );
  res.json({ id: req.params.id, is_active: newStatus });
});

router.get("/bookings", async (req, res) => {
  const { rows } = await pool.query(`
    SELECT b.*, pp.business_name, u.name as customer_name, u.email as customer_email
    FROM bookings b
    JOIN provider_profiles pp ON pp.id = b.provider_id
    JOIN users u ON u.id = b.customer_id
    ORDER BY b.created_at DESC
  `);
  res.json(rows);
});

module.exports = router;
