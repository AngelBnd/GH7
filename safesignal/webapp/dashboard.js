/* Dashboard: today's check-in state, contacts, journal history. */

"use strict";

const els = {
  greeting: document.getElementById("greeting"),
  checkinBody: document.getElementById("checkin-body"),
  resources: document.getElementById("resources"),
  contactList: document.getElementById("contact-list"),
  noContacts: document.getElementById("no-contacts"),
  contactError: document.getElementById("contact-error"),
  journalList: document.getElementById("journal-list"),
};

async function load() {
  const data = await apiGuarded("/dashboard");
  if (!data) return; // redirected to sign-in

  els.greeting.textContent = `Hello, ${data.user.display_name}.`;
  renderResources(els.resources, data.resources);
  renderCheckin(data.today);
  renderContacts(data.contacts);
  renderJournal(data.recent_sessions);
}

function renderCheckin(today) {
  els.checkinBody.innerHTML = "";

  if (today.checked_in) {
    const p = document.createElement("p");
    p.textContent = "You've checked in today. Thanks for taking the time.";
    const a = document.createElement("a");
    a.className = "btn btn-secondary";
    a.href = `checkin.html?session=${today.session_id}`;
    a.textContent = "Open today's entry";
    els.checkinBody.append(p, a);
    return;
  }

  const p = document.createElement("p");
  p.textContent = "Would you like to check in? It takes a couple of minutes.";
  const a = document.createElement("a");
  a.className = "btn btn-primary";
  a.href = "checkin.html";
  a.textContent = "Start today's check-in";
  els.checkinBody.append(p, a);
}

function renderContacts(contacts) {
  els.contactList.innerHTML = "";
  els.noContacts.classList.toggle("hidden", contacts.length > 0);

  contacts.forEach((c) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.innerHTML = `<strong>${escapeHtml(c.label)}</strong><br /><small>${escapeHtml(
      c.phone_e164
    )}</small>`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "link-btn";
    btn.textContent = "Remove";
    btn.addEventListener("click", async () => {
      await apiGuarded(`/me/contacts/${c.id}`, { method: "DELETE" });
      load();
    });
    li.append(span, btn);
    els.contactList.appendChild(li);
  });
}

function renderJournal(sessions) {
  els.journalList.innerHTML = "";
  const withText = sessions.filter((s) => s.journal && s.journal.trim());

  if (!withText.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Nothing here yet.";
    els.journalList.appendChild(p);
    return;
  }

  // The user's own words, shown back as they wrote them. No summaries, no
  // sentiment, no derived mood — see the journal rules in the prompt.
  withText.forEach((s) => {
    const wrap = document.createElement("article");
    wrap.className = "journal-entry";
    const h = document.createElement("h3");
    h.textContent = s.local_date;
    const body = document.createElement("p");
    body.textContent = s.journal;
    const edit = document.createElement("a");
    edit.href = `checkin.html?session=${s.id}`;
    edit.className = "link-btn";
    edit.textContent = "Edit";
    wrap.append(h, body, edit);
    els.journalList.appendChild(wrap);
  });
}

document.getElementById("add-contact-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError(els.contactError);
  const label = document.getElementById("new-label").value.trim();
  const phone = document.getElementById("new-phone").value.trim();

  try {
    const created = await apiGuarded("/me/contacts", {
      method: "POST",
      body: { label, phone, priority: els.contactList.children.length },
    });
    // Show the normalized number rather than silently "fixing" what they typed.
    if (created && created.phone_e164 !== phone) {
      els.contactError.className = "hint";
      showError(
        els.contactError,
        `Saved as ${created.phone_e164} — that's the number we'll dial.`
      );
    }
    document.getElementById("new-label").value = "";
    document.getElementById("new-phone").value = "";
    load();
  } catch (err) {
    els.contactError.className = "error";
    showError(els.contactError, err.message || "Couldn't add that contact.");
  }
});

document.getElementById("signout-btn").addEventListener("click", async () => {
  try {
    await api("/auth/signout", { method: "POST" });
  } catch {
    /* already signed out */
  }
  // Device token intentionally survives — the button must keep working.
  location.href = "signin.html";
});

load();
