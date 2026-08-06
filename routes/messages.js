const express = require("express");
const { v4: uuid } = require("uuid");
const { pool } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

async function canAccessBooking(userId, role, booking) {
  if (!booking) return false;
  if (role === "customer") return booking.customer_id === userId;
  if (role === "provider") {
    const { rows } = await pool.query(
      "SELECT id FROM provider_profiles WHERE user_id = $1",
      [userId],
    );
    return rows[0] && rows[0].id === booking.provider_id;
  }
  return false;
}

router.get("/:bookingId", requireAuth, async (req, res) => {
  const { rows: bookingRows } = await pool.query(
    "SELECT * FROM bookings WHERE id = $1",
    [req.params.bookingId],
  );
  const booking = bookingRows[0];
  if (!(await canAccessBooking(req.user.id, req.user.role, booking))) {
    return res
      .status(403)
      .json({ error: "Not authorized to view this conversation" });
  }
  const { rows } = await pool.query(
    `
    SELECT m.*, u.name as sender_name, u.role as sender_role
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.booking_id = $1
    ORDER BY m.created_at ASC
  `,
    [req.params.bookingId],
  );
  res.json(rows);
});

router.post("/:bookingId", requireAuth, async (req, res) => {
  const { body } = req.body;
  if (!body || !body.trim())
    return res.status(400).json({ error: "Message body is required" });

  const { rows: bookingRows } = await pool.query(
    "SELECT * FROM bookings WHERE id = $1",
    [req.params.bookingId],
  );
  const booking = bookingRows[0];
  if (!(await canAccessBooking(req.user.id, req.user.role, booking))) {
    return res
      .status(403)
      .json({ error: "Not authorized to message on this booking" });
  }

  const id = uuid();
  await pool.query(
    "INSERT INTO messages (id, booking_id, sender_id, body) VALUES ($1,$2,$3,$4)",
    [id, req.params.bookingId, req.user.id, body.trim()],
  );

  const { rows } = await pool.query(
    `
    SELECT m.*, u.name as sender_name, u.role as sender_role
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.id = $1
  `,
    [id],
  );
  res.status(201).json(rows[0]);
});

module.exports = router;
