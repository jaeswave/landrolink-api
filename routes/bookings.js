const express = require("express");
const { v4: uuid } = require("uuid");
const { pool } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

const PRICE_FIELD = {
  wash_fold: "price_wash_fold",
  dry_clean: "price_dry_clean",
  ironing: "price_ironing",
};

router.post("/", requireAuth, requireRole("customer"), async (req, res) => {
  const {
    provider_id,
    service_type,
    fulfillment_type,
    address,
    notes,
    scheduled_time,
  } = req.body;

  if (!provider_id || !service_type || !fulfillment_type) {
    return res
      .status(400)
      .json({
        error: "provider_id, service_type and fulfillment_type are required",
      });
  }
  if (!PRICE_FIELD[service_type]) {
    return res
      .status(400)
      .json({ error: "service_type must be wash_fold, dry_clean, or ironing" });
  }
  if (!["pickup", "dropoff"].includes(fulfillment_type)) {
    return res
      .status(400)
      .json({ error: "fulfillment_type must be pickup or dropoff" });
  }

  const { rows: providerRows } = await pool.query(
    "SELECT * FROM provider_profiles WHERE id = $1",
    [provider_id],
  );
  const provider = providerRows[0];
  if (!provider) return res.status(404).json({ error: "Provider not found" });

  if (fulfillment_type === "pickup" && !provider.offers_pickup) {
    return res
      .status(400)
      .json({ error: "This provider does not offer pickup" });
  }
  if (fulfillment_type === "dropoff" && !provider.offers_dropoff) {
    return res
      .status(400)
      .json({ error: "This provider does not offer drop-off" });
  }

  const estimatedPrice = provider[PRICE_FIELD[service_type]];
  const id = uuid();

  await pool.query(
    `
    INSERT INTO bookings (id, customer_id, provider_id, service_type, fulfillment_type, address, notes, estimated_price, scheduled_time)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
  `,
    [
      id,
      req.user.id,
      provider_id,
      service_type,
      fulfillment_type,
      address || null,
      notes || null,
      estimatedPrice,
      scheduled_time || null,
    ],
  );

  const { rows } = await pool.query("SELECT * FROM bookings WHERE id = $1", [
    id,
  ]);
  res.status(201).json(rows[0]);
});

router.get("/mine", requireAuth, requireRole("customer"), async (req, res) => {
  const { rows } = await pool.query(
    `
    SELECT b.*, pp.business_name, pp.city
    FROM bookings b
    JOIN provider_profiles pp ON pp.id = b.provider_id
    WHERE b.customer_id = $1
    ORDER BY b.created_at DESC
  `,
    [req.user.id],
  );
  res.json(rows);
});

router.get(
  "/provider",
  requireAuth,
  requireRole("provider"),
  async (req, res) => {
    const { rows: profileRows } = await pool.query(
      "SELECT id FROM provider_profiles WHERE user_id = $1",
      [req.user.id],
    );
    const profile = profileRows[0];
    if (!profile)
      return res.status(404).json({ error: "Provider profile not found" });

    const { rows } = await pool.query(
      `
    SELECT b.*, u.name as customer_name, u.phone as customer_phone
    FROM bookings b
    JOIN users u ON u.id = b.customer_id
    WHERE b.provider_id = $1
    ORDER BY b.created_at DESC
  `,
      [profile.id],
    );
    res.json(rows);
  },
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole("provider"),
  async (req, res) => {
    const { status } = req.body;
    const valid = [
      "pending",
      "accepted",
      "in_progress",
      "ready",
      "completed",
      "cancelled",
    ];
    if (!valid.includes(status)) {
      return res
        .status(400)
        .json({ error: `status must be one of: ${valid.join(", ")}` });
    }

    const { rows: profileRows } = await pool.query(
      "SELECT id FROM provider_profiles WHERE user_id = $1",
      [req.user.id],
    );
    const profile = profileRows[0];
    const { rows: bookingRows } = await pool.query(
      "SELECT * FROM bookings WHERE id = $1",
      [req.params.id],
    );
    const booking = bookingRows[0];

    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.provider_id !== profile.id)
      return res.status(403).json({ error: "Not your booking" });

    await pool.query(
      `UPDATE bookings SET status = $1, updated_at = NOW() WHERE id = $2`,
      [status, req.params.id],
    );
    const { rows } = await pool.query("SELECT * FROM bookings WHERE id = $1", [
      req.params.id,
    ]);
    res.json(rows[0]);
  },
);

router.patch(
  "/:id/cancel",
  requireAuth,
  requireRole("customer"),
  async (req, res) => {
    const { rows: bookingRows } = await pool.query(
      "SELECT * FROM bookings WHERE id = $1",
      [req.params.id],
    );
    const booking = bookingRows[0];
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.customer_id !== req.user.id)
      return res.status(403).json({ error: "Not your booking" });
    if (!["pending", "accepted"].includes(booking.status)) {
      return res
        .status(400)
        .json({ error: "Booking can no longer be cancelled" });
    }
    await pool.query(
      `UPDATE bookings SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [req.params.id],
    );
    res.json({ success: true });
  },
);

module.exports = router;
