
document.getElementById("year").textContent =
  new Date().getFullYear();

document.getElementById("loan-form").addEventListener("submit", async function(e) {
  e.preventDefault();

  const name = document.getElementById("full-name").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const amount = document.getElementById("amount").value;
  const consent = document.querySelector('input[name="consent"]');
  const message = document.getElementById("form-message");
  const button = this.querySelector('button[type="submit"]');

  if (!consent || !consent.checked) {
    message.textContent = "Please agree before submitting.";
    return;
  }

  if (!name || !phone || !amount || Number(amount) <= 0) {
    message.textContent = "Please complete all fields correctly.";
    return;
  }

  button.disabled = true;
  message.textContent = "Submitting your enquiry...";

  try {
    const response = await fetch(
      "https://zambia-loan-backend.onrender.com/api/enquiry",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name,
          phone: phone,
          amount: amount,
          consent: true
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Submission failed");
    }

    message.textContent =
      "Enquiry received. Reference: " + result.reference;

    this.reset();

  } catch (error) {
    message.textContent =
      error.message || "Unable to submit. Please try again.";
  } finally {
    button.disabled = false;
  }
});

