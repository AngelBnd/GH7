/* Daily check-in: C-SSRS assessment -> branch -> journal.
 *
 * Flow (per the requested design):
 *   sign in -> assessment
 *     -> none/low/moderate : offer to set up a trusted contact, then journal
 *     -> high              : professional help + hospital, then journal
 *
 * Question wording comes from the server verbatim — this file must never
 * reword, shorten, or reorder it. `result.stage` routes which branch renders
 * and is never displayed as text.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ProfessionalHelp from "../components/ProfessionalHelp";
import ResourceLinks from "../components/ResourceLinks";
import { api } from "../api";

const draftKey = (id) => `safesignal_journal_draft_${id}`;

export default function CheckIn() {
  const navigate = useNavigate();
  const { sessionId: routeSessionId } = useParams();

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [followUp, setFollowUp] = useState("");
  const [sessionId, setSessionId] = useState(null);
  const [answers, setAnswers] = useState({});
  const [formError, setFormError] = useState(null);
  const [result, setResult] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [journal, setJournal] = useState("");
  const [journalNote, setJournalNote] = useState(null);
  const [showAssessment, setShowAssessment] = useState(false);

  const bootedRef = useRef(false);

  const guard = useCallback(
    async (path, opts) => {
      try {
        return await api(path, opts);
      } catch (err) {
        if (err.status === 401) {
          navigate("/signin", { replace: true });
          return null;
        }
        throw err;
      }
    },
    [navigate],
  );

  // ---- Boot -------------------------------------------------------------
  useEffect(() => {
    if (bootedRef.current) return; // StrictMode double-invoke would double-POST
    bootedRef.current = true;

    (async () => {
      try {
        const meta = await guard("/assessment/questions");
        if (!meta) return;
        setQuestions(meta.questions);
        setFollowUp(meta.q6_follow_up);

        const mine = await guard("/me/contacts");
        if (mine) setContacts(mine.contacts);

        // Opening an existing session (e.g. to edit the journal).
        if (routeSessionId) {
          const s = await guard(`/sessions/${routeSessionId}`);
          if (!s) return;
          setSessionId(s.id);
          setJournal(localStorage.getItem(draftKey(s.id)) || s.journal || "");
          setShowAssessment(!s.has_assessment);
          setLoading(false);
          return;
        }

        const today = await guard("/checkin/today");
        if (!today) return;

        if (today.status === "completed") {
          // Already checked in today — one per day. Not an error, not a
          // scolding; just go to the journal.
          const s = await guard(`/sessions/${today.session_id}`);
          setSessionId(today.session_id);
          setJournal(
            localStorage.getItem(draftKey(today.session_id)) ||
              (s ? s.journal : "") ||
              "",
          );
          setShowAssessment(false);
          setLoading(false);
          return;
        }

        const started = await guard("/checkin", {
          method: "POST",
          body: { token: today.token },
        });
        if (!started) return;
        setSessionId(started.session_id);
        if (started.already_checked_in) {
          const s = await guard(`/sessions/${started.session_id}`);
          setJournal((s && s.journal) || "");
          setShowAssessment(false);
        } else {
          setShowAssessment(true);
        }
        setLoading(false);
      } catch (err) {
        setPageError(err.message || "Couldn't load your check-in.");
        setLoading(false);
      }
    })();
  }, [guard, routeSessionId]);

  // ---- Assessment -------------------------------------------------------
  const answerOf = (id) => (id in answers ? answers[id] : null);
  const setAnswer = (id, val) => setAnswers((a) => ({ ...a, [id]: val }));

  /* Form routing, exactly as the instrument specifies:
   *   Q2 = yes -> ask Q3, Q4, Q5, Q6
   *   Q2 = no  -> skip directly to Q6
   *   Q6 = yes -> ask the 3-month recency follow-up
   */
  const q2 = answerOf("q2");
  const isVisible = (id) => {
    if (["q3", "q4", "q5"].includes(id)) return q2 === true;
    if (id === "q6") return q2 !== null;
    return true;
  };

  async function submitAssessment(e) {
    e.preventDefault();
    setFormError(null);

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
      return setFormError("Please answer the first two questions.");
    }
    if (payload.q6 === null)
      return setFormError("Please answer the last question.");
    if (
      payload.q2 === true &&
      [payload.q3, payload.q4, payload.q5].includes(null)
    ) {
      return setFormError("Please answer each question above.");
    }
    if (payload.q6 === true && payload.q6_past_3_months === null) {
      return setFormError("Please answer the last question.");
    }
    // Q2 = no means Q3-Q5 were never shown; send null rather than a guess.
    if (payload.q2 === false) {
      payload.q3 = payload.q4 = payload.q5 = null;
    }

    try {
      const res = await guard(`/sessions/${sessionId}/assessment`, {
        method: "POST",
        body: payload,
      });
      if (res) {
        setResult(res);
        setShowAssessment(false);
      }
    } catch (err) {
      if (err.status === 409) return setShowAssessment(false);
      setFormError(err.message || "Couldn't save your answers.");
    }
  }

  // ---- Journal ----------------------------------------------------------
  function onJournalChange(e) {
    setJournal(e.target.value);
    // Autosave locally so a crash or dead battery doesn't eat what they wrote.
    if (sessionId) localStorage.setItem(draftKey(sessionId), e.target.value);
  }

  async function saveJournal() {
    try {
      await guard(`/sessions/${sessionId}/journal`, {
        method: "POST",
        body: { body: journal },
      });
      localStorage.removeItem(draftKey(sessionId));
      setJournalNote("Saved.");
    } catch {
      setJournalNote(
        "Couldn't save that just now — your writing is still here on this device.",
      );
    }
  }

  if (loading) {
    return (
      <main id="main-screen">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  const needsContact =
    result && result.next_step === "collect_contact" && contacts.length === 0;

  return (
    <main id="main-screen">
      <header className="app-header">
        <img
          src="/icons/icon.svg"
          alt=""
          className="logo"
          width="44"
          height="44"
        />
        <h1>Selfty</h1>
      </header>

      {pageError && (
        <p className="error" role="alert">
          {pageError}
        </p>
      )}

      {showAssessment && (
        <section className="card">
          <h2>A few questions</h2>
          <p>
            These are the same questions used by clinicians and helplines.
            Answer however is true for you — nothing here is graded, and only
            you see it.
          </p>
          <form onSubmit={submitAssessment}>
            {questions.map((q) => (
              <div key={q.id} hidden={!isVisible(q.id)}>
                <fieldset className="question">
                  <legend>
                    <span className="q-timeframe">{q.timeframe}</span> {q.text}
                  </legend>
                  {q.example && (
                    <p className="q-example">For example: “{q.example}”</p>
                  )}
                  <YesNo
                    name={q.id}
                    value={answerOf(q.id)}
                    onChange={(v) => setAnswer(q.id, v)}
                  />
                </fieldset>

                {q.id === "q6" && answerOf("q6") === true && (
                  <div className="question sub-question">
                    <p className="sub-legend">{followUp}</p>
                    <YesNo
                      name="q6_past_3_months"
                      value={answerOf("q6_past_3_months")}
                      onChange={(v) => setAnswer("q6_past_3_months", v)}
                    />
                  </div>
                )}
              </div>
            ))}
            {formError && (
              <p className="error" role="alert">
                {formError}
              </p>
            )}
            <button type="submit" className="btn btn-primary">
              Done
            </button>
          </form>
        </section>
      )}

      {/* The "high" branch: honest about limits, and not a dead end. */}
      {result && result.next_step === "professional_help" && (
        <ProfessionalHelp
          headline={result.headline}
          body={result.body}
          resources={result.resources}
        />
      )}

      {/* Every other stage, including "none". */}
      {result && result.next_step === "collect_contact" && (
        <section className="card">
          <h2>{result.headline}</h2>
          <p>{result.body}</p>
          <ResourceLinks resources={result.resources} />
          {result.offer_reach_button && (
            <Link className="btn btn-primary" to="/?reach=1">
              Reach my contacts now
            </Link>
          )}
        </section>
      )}

      {needsContact && <AddContact onAdded={(c) => setContacts([c])} />}

      {(result || !showAssessment) && sessionId && (
        <section className="card">
          <h2>Anything you want to write down?</h2>
          <p>
            Optional, and only you can read it. Write as much or as little as
            you like.
          </p>
          <label className="field">
            <span className="visually-hidden">Journal entry</span>
            <textarea
              rows={8}
              placeholder="Today…"
              value={journal}
              onChange={onJournalChange}
            />
          </label>
          {journalNote && (
            <p className="hint" role="status">
              {journalNote}
            </p>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={saveJournal}
          >
            Save
          </button>
          <Link className="btn btn-quiet" to="/dashboard">
            Back to dashboard
          </Link>
        </section>
      )}
    </main>
  );
}

function YesNo({ name, value, onChange }) {
  return (
    <div className="yes-no">
      {[
        [true, "Yes"],
        [false, "No"],
      ].map(([val, text]) => (
        <label className="yn-option" key={text}>
          <input
            type="radio"
            name={name}
            checked={value === val}
            onChange={() => onChange(val)}
          />
          <span>{text}</span>
        </label>
      ))}
    </div>
  );
}

/* Asked after the assessment for the none/low/moderate branch. Skippable —
 * a required contact field is a wall in front of a crisis app, and skipping is
 * exactly the case the hotline fallback exists for. */
function AddContact({ onAdded }) {
  const [label, setLabel] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  if (done) return null;

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    try {
      const created = await api("/me/contacts", {
        method: "POST",
        body: {
          label: label.trim() || "your trusted contact",
          phone,
          priority: 0,
        },
      });
      // Show the normalized number rather than silently "fixing" what they typed.
      if (created.phone_e164 !== phone.trim()) {
        setNote(
          `Saved as ${created.phone_e164} — that's the number we'll dial.`,
        );
      }
      onAdded(created);
      setDone(true);
    } catch (err) {
      setError(err.message || "Couldn't add that contact.");
    }
  }

  return (
    <section className="card">
      <h2>Who should we reach?</h2>
      <p>
        If you press your button, SafeSignal <strong>calls and texts</strong>{" "}
        this person — a phone call and a message saying you pressed your button
        and could use support. Add someone you'd want to hear from.
      </p>
      <form onSubmit={onSubmit}>
        <label className="field">
          <span>Their name</span>
          <input
            type="text"
            placeholder="e.g. Sister"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Their phone</span>
          <input
            type="tel"
            placeholder="0812 3456 7890"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <small>Indonesian numbers starting 08 are fine.</small>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {note && <p className="hint">{note}</p>}
        <div className="stack">
          <button type="submit" className="btn btn-primary">
            Add contact
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setDone(true)}
          >
            Skip for now
          </button>
        </div>
      </form>
      <p className="fine-print">
        No contacts is fine — the crisis line above is always here, and you can
        add someone any time from your dashboard.
      </p>
    </section>
  );
}
