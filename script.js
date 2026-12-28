heredocument.getElementById("year").textContent =
  new Date().getFullYear();

document.getElementById("loan-form").addEventListener("submit", async function(e) {
  e.preventDefault();

  const consent = document.querySelector('input[name="consent"]');
  const message = document.getElementById("form-message");

  if (!consent || !consent.checked) {
    message.textContent = "Please agree before submitting.";
    return;
  }

  try {
    const response = await fetch("https://zambia-loan-backend.onrender.com/api/enquiry", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({consent: true})
    });

    if (!response.ok) throw new Error("Submission failed");

    message.textContent = "Your enquiry has been received successfully.";
    this.reset();
  } catch {
    message.textContent = "Unable to submit. Please try again later.";
  }
});
