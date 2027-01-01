
const express = require("express");
const { Pool } = require("pg");
const crypto = require("crypto");

const app = express();
app.use(express.json({ limit: "10kb" }));
app.use((req, res, next) => {
  res.setHeader(
    "Access-Control-Allow-Origin",
    "https://zambia-loan-service.onrender.com"
  );
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
 res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin-Password");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : false
});

app.get("/", (req, res) => {
  res.json({ status: "Loan enquiry service running" });
});

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Database health check failed:", error.message);
    res.status(503).json({ status: "unavailable" });
  }
});
app.get("/api/admin/enquiries", async (req, res) => {
  const password = process.env.ADMIN_PASSWORD;

  if (!password) {
    return res.status(503).json({
      error: "Admin access is not configured"
    });
  }

  const supplied = req.get("x-admin-password") || "";

  const expectedBuffer = Buffer.from(password);
  const suppliedBuffer = Buffer.from(supplied);

  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  try {
    const result = await pool.query(
      `SELECT reference, applicant_name, phone, amount, status, created_at
       FROM enquiries
       ORDER BY created_at DESC
       LIMIT 100`
    );

    res.setHeader("Cache-Control", "no-store");
    res.json({ enquiries: result.rows });

  } catch (error) {
    console.error("Admin enquiry retrieval failed:", error.message);
    res.status(500).json({
      error: "Unable to retrieve enquiries"
    });
  }
});
app.get("/api/application-status/:reference", async (req, res) => {
  const reference = req.params.reference;

  if (!/^ZL-[0-9a-f-]{36}$/i.test(reference)) {
    return res.status(400).json({
      error: "Invalid application reference"
    });
  }

  try {
    const result = await pool.query(
      `SELECT reference, status
       FROM enquiries
       WHERE reference = $1`,
      [reference]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Application not found"
      });
    }

    res.setHeader("Cache-Control", "no-store");

    return res.json({
      reference: result.rows[0].reference,
      status: result.rows[0].status
    });

  } catch (error) {
    console.error("Application status error:", error.message);

    return res.status(500).json({
      error: "Unable to check application status"
    });
  }
});
app.post("/api/telegram/webhook", async (req, res) => {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const supplied = req.get("x-telegram-bot-api-secret-token") || "";

  if (!secret || !supplied) {
  console.error("Webhook secret missing");
  return res.sendStatus(401);
  }

  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);

  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    return res.sendStatus(401);
  }

  const callback = req.body?.callback_query;
console.log("Telegram callback received:", Boolean(callback));
  if (!callback) {
    return res.sendStatus(200);
  }

  const adminId = process.env.TELEGRAM_ADMIN_USER_ID;

  console.log(
  "Telegram admin check:",
  Boolean(adminId),
  String(callback.from?.id) === String(adminId)
);

if (
  !adminId ||
  String(callback.from?.id) !== String(adminId)
) {
  return res.sendStatus(200);
}

  const match = /^(approve|reject)\|(ZL-[0-9a-f-]{36})$/i
    .exec(callback.data || "");

  if (!match) {
    return res.sendStatus(200);
  }

  const status = match[1].toLowerCase() === "approve"
    ? "Approved"
    : "Rejected";

    try {
    const result = await pool.query(
      `UPDATE enquiries
       SET status = $1, reviewed_at = NOW()
       WHERE reference = $2 AND status = 'Pending'
       RETURNING reference`,
      [status, match[2]]
    );

    const token = process.env.TELEGRAM_BOT_TOKEN;

    if (token) {
      try {
        const message = result.rowCount
          ? `Enquiry ${status} successfully.`
          : "This enquiry was already reviewed or not found.";

        await fetch(
          `https://api.telegram.org/bot${token}/answerCallbackQuery`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              callback_query_id: callback.id,
              text: message
            })
          }
        );

        if (
          result.rowCount &&
          callback.message?.chat?.id &&
          callback.message?.message_id
        ) {
          const originalText = callback.message.text || "Loan enquiry";

          const editResponse = await fetch(
            `https://api.telegram.org/bot${token}/editMessageText`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: callback.message.chat.id,
                message_id: callback.message.message_id,
                text: `${originalText}\n\nDecision: ${status}`,
                reply_markup: {
                  inline_keyboard: []
                }
              })
            }
          );

          const editResult = await editResponse.json();

          if (!editResult.ok) {
            console.error("Telegram message update failed:", editResult.description);
          }
        }
      } catch (telegramError) {
        console.error("Telegram response error:", telegramError.message);
      }
    }

    return res.sendStatus(200);

  } catch (error) {
    console.error("Telegram review failed:", error.message);
    return res.sendStatus(500);
    }
});
async function registerTelegramWebhook() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!token || !secret) {
    console.error("Telegram webhook configuration missing");
    return;
  }

  const response = await fetch(
    `https://api.telegram.org/bot${token}/setWebhook`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: "https://zambia-loan-backend.onrender.com/api/telegram/webhook",
        secret_token: secret,
        allowed_updates: ["callback_query"]
      })
    }
  );

  const result = await response.json();

  if (!response.ok || !result.ok) {
    console.error(
  "Telegram webhook registration failed:",
  response.status,
  result.description || "No details returned"
);
    return;
  }

  console.log("Telegram webhook registered successfully");
}
async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS enquiries (
      id SERIAL PRIMARY KEY,
      reference VARCHAR(40) UNIQUE NOT NULL,
      applicant_name VARCHAR(100) NOT NULL,
      phone VARCHAR(30) NOT NULL,
      amount NUMERIC(12,2) NOT NULL,
      consent BOOLEAN NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'Pending',
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    ALTER TABLE enquiries
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Pending'
  `);

  await pool.query(`
    ALTER TABLE enquiries
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ
  `);
}

app.post("/api/enquiry", async (req, res) => {
  const { name, phone, amount, consent } = req.body || {};

  if (consent !== true) {
    return res.status(400).json({ error: "Consent required" });
  }

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100 ||
    typeof phone !== "string" ||
    phone.trim().length < 7 ||
    phone.trim().length > 30 ||
    !/^\+?[0-9\s()-]+$/.test(phone.trim()) ||
    !Number.isFinite(Number(amount)) ||
    Number(amount) <= 0 ||
    Number(amount) > 100000000
  ) {
    return res.status(400).json({
      error: "Invalid application details"
    });
  }

  const reference = "ZL-" + crypto.randomUUID();

  try {
    await pool.query(
      `INSERT INTO enquiries
       (reference, applicant_name, phone, amount, consent)
       VALUES ($1, $2, $3, $4, $5)`,
      [reference, name.trim(), phone.trim(), Number(amount), true]
    );

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (token && chatId) {
      try {
        const result = await fetch(
          `https://api.telegram.org/bot${token}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: `NEW LOAN ENQUIRY

Name: ${name.trim()}
Phone: ${phone.trim()}
Amount: ZMW ${Number(amount).toLocaleString()}
Reference: ${reference}
Date: ${new Date().toLocaleString()}

Status: Pending`,
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: "Approve",
                      callback_data: `approve|${reference}`
                    },
                    {
                      text: "Reject",
                      callback_data: `reject|${reference}`
                    }
                  ]
                ]
              }
            }),
            signal: AbortSignal.timeout(10000)
          }
        );

        if (!result.ok) {
          console.error("Telegram notification failed");
        }
      } catch (error) {
        console.error("Telegram notification error:", error.message);
      }
    }

    return res.status(201).json({
      success: true,
      reference,
      message: "Your enquiry has been received for review."
    });

  } catch (error) {
    console.error("Enquiry processing failed:", error.message);
    return res.status(500).json({
      error: "Unable to process enquiry. Please try again."
    });
  }
});

initializeDatabase()
  .then(() => {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);

  registerTelegramWebhook().catch((error) => {
    console.error("Webhook registration error:", error.message);
  });
});
  })
  .catch((error) => {
    console.error("Database initialization failed:", error.message);
    process.exit(1);
  });

