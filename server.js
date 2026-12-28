hereconst express = require("express");

const app = express();
app.use(express.json());

app.post("/api/enquiry", async (req, res) => {
  if (req.body.consent !== true) {
    return res.status(400).json({
      error: "Consent required"
    });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return res.status(500).json({
      error: "Server configuration missing"
    });
  }

  try {
    const result = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: "A new consented loan enquiry has been submitted."
        })
      }
    );

    if (!result.ok) {
      throw new Error("Telegram notification failed");
    }

    res.json({ success: true });

  } catch (error) {
    res.status(500).json({
      error: "Notification failed"
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
