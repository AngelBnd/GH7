/* Daily check-in: C-SSRS assessment, then journal.
 *
 * Question wording comes from the server verbatim — this file must never
 * reword, shorten, or reorder it.
 */

"use strict";

let sessionId = null;
let questions = [];
let followUpText = "";

const els = {
  loading: document.getElementById("loading"),
  pageError: document.getElementById("page-error"),
  assessmentCard: document.getElementById("assessment-card"),
  questions: document.getElementById("questions"),
  assessmentError: document.getElementById("assessment-error"),
  resultCard: document.getElementById("result-card"),
  resultHeadline: document.getElementById("result-headline"),
  resultBody: document.getElementById("result-body"),
  resultResources: document.getElementById("result-resources"),
  reachBtn: document.getElementById("reach-btn"),
  journalCard: document.getElementById("journal-card"),
  journalBody: document.getElementById("journal-body"),
  journalSaved: document.getElementById("journal-saved"),
};

const draftKey = (id) => `safesignal_journal_draft_${id}`;

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot() {
  const params = new URLSearchParams(location.search);
  const requested = params.get("session");

  try {
    const meta = await apiGuarded("/assessment/questions");
    if (!meta) return;
    questions = meta.questions;
    followUpText = meta.q6_follow_up;

    if (requested) {
      // Opening an existing session (e.g. to edit the journal).
      const s = await apiGuarded(`/sessions/${requested}`);
      if (!s) return;
      sessionId = s.id;
      els.loading.classList.add("hidden");
      if (s.has_assessment) {
        openJournal(s.journal);
      } else {
        renderQuestions();
      }
      return;
    }

    const today = await apiGuarded("/checkin/today");
    if (!today) return;

    if (today.status === "completed") {
      // Already checked in today — one per day. Not an error, not a scolding.
      sessionId = today.session_id;
      const s = await apiGuarded(`/sessions/${sessionId}`);
      els.loading.classList.add("hidden");
      openJournal(s ? s.journal : "");
      return;
    }

    const started = await apiGuarded("/checkin", {
      method: "POST",
      body: { token: today.token },
    });
    if (!started) return;
    sessionId = started.session_id;
    els.loading.classList.add("hidden");

    if (started.already_checked_in) {
      const s = await apiGuarded(`/sessions/${sessionId}`);
      openJournal(s ? s.journal : "");
    } else {
      renderQuestions();
    }
  } catch (err) {
    els.loading.classList.add("hidden");
    showError(els.pageError, err.message || "Couldn't load your check-in.");
  }
}

// ---------------------------------------------------------------------------
// Assessment
// ---------------------------------------------------------------------------

function renderQuestions() {
  els.questions.innerHTML = "";
  questions.forEach((q) => {
    const fs = document.createElement("fieldset");
    fs.className = "question";
    fs.id = `field-${q.id}`;

    const legend = document.createElement("legend");
    legend.innerHTML = `<span class="q-timeframe">${escapeHtml(
      q.timeframe
    )}</span> ${escapeHtml(q.text)}`;
    fs.appendChild(legend);

    if (q.example) {
      const ex = document.createElement("p");
      ex.className = "q-example";
      ex.textContent = `For example: “${q.example}”`;
      fs.appendChild(ex);
    }

    fs.appendChild(yesNo(q.id));
    els.questions.appendChild(fs);

    if (q.id === "q6") {
      const sub = document.createElement("div");
      sub.className = "question sub-question hidden";
      sub.id = "field-q6_past_3_months";
      const p = document.createElement("p");
      p.className = "sub-legend";
      p.textContent = followUpText;
      sub.append(p, yesNo("q6_past_3_months"));
      els.questions.appendChild(sub);
    }
  });

  els.questions.addEventListener("change", applyRouting);
  applyRouting();
  els.assessmentCard.classList.remove("hidden");
}

function yesNo(name) {
  const wrap = document.createElement("div");
  wrap.className = "yes-no";
  [
    ["yes", "Yes"],
    ["no", "No"],
  ].forEach(([val, text]) => {
    const id = `${name}-${val}`;
    const label = document.createElement("label");
    label.className = "yn-option";
    label.htmlFor = id;
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.id = id;
    input.value = val;
    const span = document.createElement("span");
    span.textContent = text;
    label.append(input, span);
    wrap.appendChild(label);
  });
  return wrap;
}

function answerOf(name) {
  const checked = els.questions.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value === "yes" : null;
}

/* Form routing, exactly as the instrument specifies:
 *   Q2 = yes -> ask Q3, Q4, Q5, Q6
 *   Q2 = no  -> skip directly to Q6
 *   Q6 = yes -> ask the 3-month recency follow-up
 */
function applyRouting() {
  const q2 = answerOf("q2");
  const conditional = ["q3", "q4", "q5"];
  conditional.forEach((id) => {
    document.getElementById(`field-${id}`).classList.toggle("hidden", q2 !== true);
  });
  // Q6 is asked either way; it's only hidden until Q2 is answered at all.
  document.getElementById("field-q6").classList.toggle("hidden", q2 === null);

  const q6 = answerOf("q6");
  document
    .getElementById("field-q6_past_3_months")
    .classList.toggle("hidden", q6 !== true);
}

document.getElementById("assessment-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError(els.assessmentError);

  const payload = {
    q1: answerOf("q1"),
    q2: answerOf("q2"),
    q3: answerOf("q3"),
    q4: answerOf("q4"),
    q5: answerOf("q5"),
    q6: answerOf("q6"),
    q6_past_3_months: answerOf("q6_past_3_months"),
  };

  if (payload.q1 === null || payload.q2 === null) {
    return showError(els.assessmentError, "Please answer the first two questions.");
  }
  if (payload.q6 === null) {
    return showError(els.assessmentError, "Please answer the last question.");
  }
  if (payload.q2 === true && [payload.q3, payload.q4, payload.q5].includes(null)) {
    return showError(els.assessmentError, "Please answer each question above.");
  }
  if (payload.q6 === true && payload.q6_past_3_months === null) {
    return showError(els.assessmentError, "Please answer the last question.");
  }
  // Q2 = no means Q3-Q5 were never shown; send null rather than a guess.
  if (payload.q2 === false) {
    payload.q3 = payload.q4 = payload.q5 = null;
  }

  try {
    const result = await apiGuarded(`/sessions/${sessionId}/assessment`, {
      method: "POST",
      body: payload,
    });
    if (result) showResult(result);
  } catch (err) {
    if (err.status === 409) {
      openJournal("");
      return;
    }
    showError(els.assessmentError, err.message || "Couldn't save your answers.");
  }
});

function showResult(result) {
  els.assessmentCard.classList.add("hidden");

  // `result.stage` routes prominence only. It is never rendered as text —
  // no score, no level, no "high risk".
  els.resultHeadline.textContent = result.headline;
  els.resultBody.textContent = result.body;
  renderResources(els.resultResources, result.resources);

  els.reachBtn.classList.toggle("hidden", !result.offer_reach_button);
  els.resultCard.classList.remove("hidden");
  openJournal("");
}

// Offered, never automatic — sends the user to the support screen with the
// alert pre-armed. They press it; the app doesn't press it for them.
els.reachBtn.addEventListener("click", () => {
  location.href = "index.html?reach=1";
});

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

function openJournal(existing) {
  const draft = localStorage.getItem(draftKey(sessionId));
  els.journalBody.value = draft || existing || "";
  els.journalCard.classList.remove("hidden");
}

// Autosave locally as they type, so a crash or dead battery doesn't eat it.
els.journalBody.addEventListener("input", () => {
  if (sessionId) localStorage.setItem(draftKey(sessionId), els.journalBody.value);
});

document.getElementById("save-journal").addEventListener("click", async () => {
  try {
    await apiGuarded(`/sessions/${sessionId}/journal`, {
      method: "POST",
      body: { body: els.journalBody.value },
    });
    localStorage.removeItem(draftKey(sessionId));
    els.journalSaved.textContent = "Saved.";
    els.journalSaved.classList.remove("hidden");
  } catch (err) {
    els.journalSaved.textContent =
      "Couldn't save that just now — your writing is still here on this device.";
    els.journalSaved.classList.remove("hidden");
  }
});

boot();
