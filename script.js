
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

    const reference = result.reference;

message.textContent =
  "Enquiry received. Reference: " + reference +
  ". Your application is Pending. Checking for updates...";

this.reset();

const checkStatus = async () => {
  try {
    const statusResponse = await fetch(
      "https://zambia-loan-backend.onrender.com/api/application-status/" +
      encodeURIComponent(reference),
      { cache: "no-store" }
    );

    const statusResult = await statusResponse.json();

    if (!statusResponse.ok) {
      throw new Error("Status check failed");
    }

    if (statusResult.status === "Approved") {
      message.textContent =
        "Good news! Your enquiry has been approved. " +
        "Follow the verified next-step instructions from the lender.";
      return;
    }

    if (statusResult.status === "Rejected") {
      message.textContent =
        "Your enquiry has been rejected. Thank you for your application.";
      return;
    }

    setTimeout(checkStatus, 5000);

  } catch (error) {
    setTimeout(checkStatus, 10000);
  }
};

setTimeout(checkStatus, 5000);

  } catch (error) {
    message.textContent =
      error.message || "Unable to submit. Please try again.";
  } finally {
    button.disabled = false;
  }
});

