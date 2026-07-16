/* Sign-up: account details, then trusted contacts (skippable). */

"use strict";

const state = { account: null };

const accountForm = document.getElementById("account-form");
const accountError = document.getElementById("account-error");
const contactsError = document.getElementById("contacts-error");
const stepAccount = document.getElementById("step-account");
const stepContacts = document.getElementById("step-contacts");
const contactRows = document.getElementById("contact-rows");

// Step 1 doesn't hit the server — the account is created once at the end, so a
// user who abandons at the contacts step doesn't leave a half-made account.
accountForm.addEventListener("submit", (e) => {
  e.preventDefault();
  hideError(accountError);

  const password = document.getElementById("password").value;
  if (password.length < 8) {
    return showError(accountError, "Password needs to be at least 8 characters.");
  }

  state.account = {
    display_name: document.getElementById("display-name").value.trim(),
    email: document.getElementById("email").value.trim(),
    password,
    timezone: document.getElementById("timezone").value,
  };

  stepAccount.classList.add("hidden");
  stepContacts.classList.remove("hidden");
  addContactRow();
});

function addContactRow() {
  const row = document.createElement("div");
  row.className = "contact-row";
  row.innerHTML = `
    <label class="field">
      <span>Their name</span>
      <input type="text" class="c-label" placeholder="e.g. Sister" />
    </label>
    <label class="field">
      <span>Their phone</span>
      <input type="tel" class="c-phone" placeholder="0812 3456 7890" />
      <small class="c-hint">Indonesian numbers starting 08 are fine.</small>
    </label>
  `;
  contactRows.appendChild(row);
}

document.getElementById("add-contact-row").addEventListener("click", addContactRow);

function collectContacts() {
  const contacts = [];
  [...contactRows.querySelectorAll(".contact-row")].forEach((row, i) => {
    const label = row.querySelector(".c-label").value.trim();
    const phone = row.querySelector(".c-phone").value.trim();
    if (!label && !phone) return; // empty row — ignore
    contacts.push({ label: label || "your trusted contact", phone, priority: i });
  });
  return contacts;
}

async function createAccount(contacts) {
  hideError(contactsError);
  try {
    const res = await api("/auth/signup", {
      method: "POST",
      body: { ...state.account, contacts },
    });
    // Store the device token so the panic button works even when signed out.
    saveDeviceToken(res.device_token);
    location.href = "dashboard.html";
  } catch (err) {
    if (err.status === 409) {
      // Send them back to fix the email rather than stranding them here.
      stepContacts.classList.add("hidden");
      stepAccount.classList.remove("hidden");
      showError(accountError, "That email is already registered. Try signing in.");
      return;
    }
    showError(
      contactsError,
      err.message || "Couldn't create your account. Please try again."
    );
  }
}

document.getElementById("finish-with-contacts").addEventListener("click", () => {
  const contacts = collectContacts();
  const missing = contacts.find((c) => !c.phone);
  if (missing) {
    return showError(contactsError, "Add a phone number, or leave the row blank.");
  }
  createAccount(contacts);
});

document.getElementById("skip-contacts").addEventListener("click", () => {
  createAccount([]);
});
