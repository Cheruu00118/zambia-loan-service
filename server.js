hereconst express = require("express");
const app = express();

app.use(express.json());
app.use(express.static(__dirname));

app.post("/api/enquiry", async (req, res) => {
  if (req.body.consent !== true) {
    return res.status(400).json({ error: "Consent required" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return res.status(500).json({ error: "Service unavailable" });
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: "A new loan enquiry has been submitted. Please review it through the authorized secure application system."
        })
      }
    );

    if (!response.ok) throw new Error("Telegram notification failed");

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Notification failed" });
  }
});

app.listen(process.env.PORT || 3000);
