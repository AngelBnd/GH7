"use strict";

const form = document.getElementById("signin-form");
const errorEl = document.getElementById("signin-error");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError(errorEl);

  try {
    const res = await api("/auth/signin", {
      method: "POST",
      body: {
        email: document.getElementById("email").value.trim(),
        password: document.getElementById("password").value,
      },
    });
    saveDeviceToken(res.device_token);
    location.href = "dashboard.html";
  } catch (err) {
    if (err.status === 429) {
      return showError(errorEl, "Too many attempts. Please wait a moment.");
    }
    // The server returns one generic message for unknown-email and
    // wrong-password alike; don't dress it up into something more specific.
    showError(errorEl, err.message || "Email or password is incorrect.");
  }
});
