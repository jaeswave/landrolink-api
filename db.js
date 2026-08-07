const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }, // required for Render's hosted Postgres
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK(role IN ('customer','provider','admin')),
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      password TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS provider_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
      business_name TEXT NOT NULL,
      description TEXT,
      address TEXT,
      city TEXT,
      offers_pickup INTEGER DEFAULT 1,
      offers_dropoff INTEGER DEFAULT 1,
      price_wash_fold REAL DEFAULT 1500,
      price_dry_clean REAL DEFAULT 2500,
      price_ironing REAL DEFAULT 800,
      turnaround_hours INTEGER DEFAULT 24,
      rating REAL DEFAULT 4.5,
      rating_count INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES users(id),
      provider_id TEXT NOT NULL REFERENCES provider_profiles(id),
      service_type TEXT NOT NULL,
      fulfillment_type TEXT NOT NULL CHECK(fulfillment_type IN ('pickup','dropoff')),
      address TEXT,
      notes TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','accepted','in_progress','ready','completed','cancelled')),
      estimated_price REAL,
      scheduled_time TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id),
      sender_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  const { rows } = await pool.query("SELECT COUNT(*) as c FROM users");
  if (parseInt(rows[0].c, 10) === 0) {
    const demoPassword = bcrypt.hashSync("password123", 10);

    const seedProviders = [
      {
        name: "Bisi Adewale",
        email: "bisi@sparklewash.demo",
        business: "SparkleWash Laundromat",
        desc: "Fast, reliable wash & fold with same-day options. Serving Lekki and Ajah.",
        address: "12 Admiralty Way",
        city: "Lekki, Lagos",
        pickup: 1,
        dropoff: 1,
        wash: 1800,
        dry: 3000,
        iron: 900,
        turnaround: 24,
        rating: 4.8,
        count: 132,
      },
      {
        name: "Chuka Okafor",
        email: "chuka@freshfold.demo",
        business: "FreshFold Cleaners",
        desc: "Premium dry cleaning for corporate wear and delicate fabrics.",
        address: "4 Allen Avenue",
        city: "Ikeja, Lagos",
        pickup: 1,
        dropoff: 1,
        wash: 1500,
        dry: 3500,
        iron: 1000,
        turnaround: 48,
        rating: 4.6,
        count: 89,
      },
      {
        name: "Amaka Nwosu",
        email: "amaka@quicksuds.demo",
        business: "QuickSuds Express",
        desc: "Budget-friendly laundry with 6-hour express turnaround available.",
        address: "9 Toyin Street",
        city: "Ikeja, Lagos",
        pickup: 0,
        dropoff: 1,
        wash: 1200,
        dry: 2200,
        iron: 700,
        turnaround: 6,
        rating: 4.3,
        count: 54,
      },
      {
        name: "Tunde Bakare",
        email: "tunde@royalwash.demo",
        business: "Royal Wash & Iron",
        desc: "Family-run laundromat, over 8 years serving the Yaba community.",
        address: "21 Herbert Macaulay Way",
        city: "Yaba, Lagos",
        pickup: 1,
        dropoff: 1,
        wash: 1400,
        dry: 2800,
        iron: 800,
        turnaround: 24,
        rating: 4.7,
        count: 201,
      },
    ];

    for (const p of seedProviders) {
      const userId = uuid();
      await pool.query(
        `INSERT INTO users (id, role, name, email, phone, password) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          userId,
          "provider",
          p.name,
          p.email,
          "080" + Math.floor(10000000 + Math.random() * 89999999),
          demoPassword,
        ],
      );

      await pool.query(
        `INSERT INTO users (id, role, name, email, phone, password) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          uuid(),
          "admin",
          "Platform Admin",
          "admin@laundrolink.demo",
          "08000000000",
          demoPassword,
        ],
      );

      await pool.query(
        `INSERT INTO provider_profiles
         (id, user_id, business_name, description, address, city, offers_pickup, offers_dropoff, price_wash_fold, price_dry_clean, price_ironing, turnaround_hours, rating, rating_count)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          uuid(),
          userId,
          p.business,
          p.desc,
          p.address,
          p.city,
          p.pickup,
          p.dropoff,
          p.wash,
          p.dry,
          p.iron,
          p.turnaround,
          p.rating,
          p.count,
        ],
      );
    }

    await pool.query(
      `INSERT INTO users (id, role, name, email, phone, password) VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        uuid(),
        "customer",
        "Demo Customer",
        "customer@demo.com",
        "08011111111",
        demoPassword,
      ],
    );

    console.log(
      "Seeded demo providers + customer (password for all demo accounts: password123)",
    );
  }
}

module.exports = { pool, initDb };
