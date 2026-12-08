/* Daily check-in wizard: Pre-assessment -> C-SSRS (step-by-step) -> Calm Result
 * -> Emergency Contact (skippable, non-high) or ProfessionalHelp (high) -> Journal.
 *
 * SAFETY RULES PRESERVED:
 *   - Verbatim C-SSRS questions & examples come strictly from /assessment/questions.
 *   - Conditional routing: Q2=no skips directly to Q6; Q6=yes asks 3-month recency.
 *   - `result.stage` routes the branch and is NEVER displayed as a label/score.
 *   - Every stage (including "none") displays crisis resources (tel:119).
 *   - No auto-triggering of calls from screening answers.
 *   - Journal autosaves locally to localStorage so reload/crash never loses text.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import ProfessionalHelp from "../components/ProfessionalHelp";
import ResourceLinks from "../components/ResourceLinks";
import {
  ArrowCircleLeftIcon,
  ArrowCircleRightIcon,
  BookmarkAddIcon,
  PhoneIcon,
  RelationIcon,
  UserFieldIcon,
} from "../components/Icons";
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

  // Wizard phase: "intro" | "questions" | "result" | "contact" | "journal"
  const [phase, setPhase] = useState("intro");
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [result, setResult] = useState(null);
  const [contacts, setContacts] = useState([]);

  const [journal, setJournal] = useState("");
  const [journalNote, setJournalNote] = useState(null);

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
    [navigate]
  );

  // ---- Boot ---------------------------------------------------------------
  useEffect(() => {
    if (bootedRef.current) return; // StrictMode double-invoke guard
    bootedRef.current = true;

    (async () => {
      try {
        const meta = await guard("/assessment/questions");
        if (!meta) return;
        setQuestions(meta.questions);
        setFollowUp(meta.q6_follow_up);

        const mine = await guard("/me/contacts");
        if (mine) setContacts(mine.contacts);

        // Opening an existing session (e.g. editing today's or past journal).
        if (routeSessionId) {
          const s = await guard(`/sessions/${routeSessionId}`);
          if (!s) return;
          setSessionId(s.id);
          setJournal(localStorage.getItem(draftKey(s.id)) || s.journal || "");
          setPhase(s.has_assessment ? "journal" : "intro");
          setLoading(false);
          return;
        }

        const today = await guard("/checkin/today");
        if (!today) return;

        if (today.status === "completed") {
          const s = await guard(`/sessions/${today.session_id}`);
          setSessionId(today.session_id);
          setJournal(
            localStorage.getItem(draftKey(today.session_id)) ||
              (s ? s.journal : "") ||
              ""
          );
          setPhase("journal");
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
          setJournal(
            localStorage.getItem(draftKey(started.session_id)) ||
              (s ? s.journal : "") ||
              ""
          );
          setPhase("journal");
        } else {
          setPhase("intro");
        }
        setLoading(false);
      } catch (err) {
        setPageError(err.message || "Couldn't load your check-in.");
        setLoading(false);
      }
    })();
  }, [guard, routeSessionId]);

  // ---- Dynamic C-SSRS Step Sequence ---------------------------------------
  const questionById = useMemo(() => {
    const map = {};
    for (const q of questions) map[q.id] = q;
    return map;
  }, [questions]);

  const activeSteps = useMemo(() => {
    if (!questions.length) return [];
    const list = [];
    if (questionById.q1) list.push({ ...questionById.q1, progressSlot: 0 });
    if (questionById.q2) list.push({ ...questionById.q2, progressSlot: 1 });

    if (answers.q2 === true) {
      if (questionById.q3) list.push({ ...questionById.q3, progressSlot: 2 });
      if (questionById.q4) list.push({ ...questionById.q4, progressSlot: 3 });
      if (questionById.q5) list.push({ ...questionById.q5, progressSlot: 4 });
    }
    if (questionById.q6) list.push({ ...questionById.q6, progressSlot: 5 });

    if (answers.q6 === true) {
      list.push({
        id: "q6_past_3_months",
        timeframe: "Past 3 months",
        text: followUp,
        example: null,
        progressSlot: 5,
      });
    }
    return list;
  }, [questions, questionById, answers.q2, answers.q6, followUp]);

  const currentStep = activeSteps[stepIdx] || null;

  async function submitAnswers(finalAnswers) {
    setFormError(null);
    setSubmitting(true);
    const payload = {
      q1: finalAnswers.q1 ?? null,
      q2: finalAnswers.q2 ?? null,
      q3: finalAnswers.q2 === false ? null : (finalAnswers.q3 ?? null),
      q4: finalAnswers.q2 === false ? null : (finalAnswers.q4 ?? null),
      q5: finalAnswers.q2 === false ? null : (finalAnswers.q5 ?? null),
      q6: finalAnswers.q6 ?? null,
      q6_past_3_months:
        finalAnswers.q6 === true ? (finalAnswers.q6_past_3_months ?? null) : null,
    };

    try {
      const res = await guard(`/sessions/${sessionId}/assessment`, {
        method: "POST",
        body: payload,
      });
      if (res) {
        setResult(res);
        setPhase("result");
      }
    } catch (err) {
      if (err.status === 409) {
        setPhase("journal");
      } else {
        setFormError(err.message || "Couldn't save your answers. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleAnswer(val) {
    if (!currentStep || submitting) return;
    setFormError(null);

    const nextAnswers = { ...answers, [currentStep.id]: val };
    if (currentStep.id === "q2" && val === false) {
      nextAnswers.q3 = null;
      nextAnswers.q4 = null;
      nextAnswers.q5 = null;
    }
    if (currentStep.id === "q6" && val === false) {
      nextAnswers.q6_past_3_months = null;
    }
    setAnswers(nextAnswers);

    // Determine next sequence under `nextAnswers`.
    const nextIds = ["q1", "q2"];
    if (nextAnswers.q2 === true) nextIds.push("q3", "q4", "q5");
    nextIds.push("q6");
    if (nextAnswers.q6 === true) nextIds.push("q6_past_3_months");

    const curPos = nextIds.indexOf(currentStep.id);
    if (curPos >= 0 && curPos < nextIds.length - 1) {
      setStepIdx(curPos + 1);
    } else {
      submitAnswers(nextAnswers);
    }
  }

  function handleBack() {
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    } else {
      setPhase("intro");
    }
  }

  // ---- Journal ------------------------------------------------------------
  function onJournalChange(e) {
    setJournal(e.target.value);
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
        "Couldn't save that just now — your writing is still safe on this device."
      );
    }
  }

  if (loading) {
    return (
      <MobileShell tone="gradient">
        <p className="muted" style={{ textAlign: "center", marginTop: 64 }}>
          Loading…
        </p>
      </MobileShell>
    );
  }

  if (pageError) {
    return (
      <MobileShell showNav tone="gradient">
        <h1 className="page-title page-title-sm">Check In</h1>
        <p className="error-banner" role="alert">
          {pageError}
        </p>
        <Link to="/home" className="btn btn-white">
          Return to Home
        </Link>
      </MobileShell>
    );
  }

  // ---- Phase 1: Intro (Figma Asses 0 / Check In) --------------------------
  if (phase === "intro") {
    return (
      <MobileShell tone="gradient">
        <div className="welcome-screen">
          <div>
            <p className="welcome-eyebrow">Check In</p>
          </div>
          <div>
            <h1 className="welcome-hero" style={{ fontSize: 32, marginBottom: 14 }}>
              We'd like to understand how you're feeling today.
            </h1>
            <p className="muted" style={{ fontSize: 14, maxWidth: 310, margin: "0 auto" }}>
              These are the same questions used by clinicians and helplines.
              Nothing here is graded, and only you see it.
            </p>
          </div>
          <div className="welcome-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setStepIdx(0);
                setPhase("questions");
              }}
            >
              <span>Start Assessment</span>
              <ArrowCircleRightIcon size={20} />
            </button>
            <Link to="/home" className="btn btn-quiet">
              Back to Home
            </Link>
          </div>
        </div>
      </MobileShell>
    );
  }

  // ---- Phase 2: Step-by-Step C-SSRS Wizard (Figma Asses 1-6) --------------
  if (phase === "questions" && currentStep) {
    const slot = currentStep.progressSlot;
    const chosen = answers[currentStep.id];

    return (
      <MobileShell tone="sky">
        <div className="wizard-screen">
          <div>
            <ol className="wizard-progress" aria-label="Assessment progress">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <li
                  key={i}
                  className={i < slot ? "done" : i === slot ? "active" : undefined}
                  aria-current={i === slot ? "step" : undefined}
                />
              ))}
            </ol>

            <button
              type="button"
              className="wizard-back-btn"
              onClick={handleBack}
              aria-label="Previous question"
            >
              <ArrowCircleLeftIcon size={26} />
            </button>
          </div>

          <div className="wizard-body">
            <span className="wizard-timeframe">{currentStep.timeframe}</span>
            <h1 className="wizard-question">{currentStep.text}</h1>
            {currentStep.example && (
              <p className="wizard-example">For example: “{currentStep.example}”</p>
            )}
          </div>

          <div>
            {formError && (
              <p className="error-banner" role="alert">
                {formError}
              </p>
            )}
            <div className="wizard-yn-row">
              <button
                type="button"
                className={`btn btn-yn btn-yn-no${chosen === false ? " selected" : ""}`}
                disabled={submitting}
                onClick={() => handleAnswer(false)}
              >
                No
              </button>
              <button
                type="button"
                className={`btn btn-yn btn-yn-yes${chosen === true ? " selected" : ""}`}
                disabled={submitting}
                onClick={() => handleAnswer(true)}
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      </MobileShell>
    );
  }

  // ---- Phase 3: Calm Result Screen (No Stage Labels, Always Shows 119) ----
  if (phase === "result" && result) {
    const isHigh = result.next_step === "professional_help";
    const needsContact =
      result.next_step === "collect_contact" && contacts.length === 0;

    return (
      <MobileShell tone={isHigh ? "warm" : "calm"}>
        <h1 className="page-title page-title-sm" style={{ marginBottom: 18 }}>
          Check-In Support
        </h1>

        {isHigh ? (
          <ProfessionalHelp
            headline={result.headline}
            body={result.body}
            resources={result.resources}
          />
        ) : (
          <section className="result-card">
            <h2>{result.headline}</h2>
            <p className="lead">{result.body}</p>
            <ResourceLinks resources={result.resources} />
            {result.offer_reach_button && (
              <Link
                className="btn btn-primary"
                to="/home?reach=1"
                style={{ marginTop: 6 }}
              >
                Reach my contacts now
              </Link>
            )}
          </section>
        )}

        <div className="stack" style={{ marginTop: "auto", paddingTop: 12 }}>
          <button
            type="button"
            className="btn btn-white"
            onClick={() => setPhase(needsContact ? "contact" : "journal")}
          >
            <span>{needsContact ? "Next: Emergency Contact" : "Continue to Journal"}</span>
            <ArrowCircleRightIcon size={20} />
          </button>
          <Link to="/home" className="btn btn-quiet">
            Return to Home
          </Link>
        </div>
      </MobileShell>
    );
  }

  // ---- Phase 4: Skippable Emergency Contact (Figma 52:51) -----------------
  if (phase === "contact") {
    return (
      <MobileShell tone="gradient">
        <OnboardingEmergencyContact
          onDone={(created) => {
            if (created) setContacts([created]);
            setPhase("journal");
          }}
        />
      </MobileShell>
    );
  }

  // ---- Phase 5: Private Journal -------------------------------------------
  return (
    <MobileShell showNav tone="gradient">
      <h1 className="page-title page-title-sm">Your Journal</h1>

      <section className="soft-card">
        <h2>Anything you want to write down?</h2>
        <p>
          Optional, and only you can read it. Write as much or as little as you
          like — it autosaves on this device as you type.
        </p>

        <label className="selfty-field">
          <span className="visually-hidden">Journal entry</span>
          <textarea
            className="selfty-textarea"
            rows={8}
            placeholder="Today…"
            value={journal}
            onChange={onJournalChange}
          />
        </label>

        {journalNote && (
          <p className="hint-banner" role="status">
            {journalNote}
          </p>
        )}

        <div className="stack">
          <button type="button" className="btn btn-primary" onClick={saveJournal}>
            Save
          </button>
          <Link className="btn btn-soft" to="/home">
            Return to Home
          </Link>
        </div>
      </section>
    </MobileShell>
  );
}

/* Skippable post-assessment Emergency Contact screen (Figma 52:51). */
function OnboardingEmergencyContact({ onDone }) {
  const [label, setLabel] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const created = await api("/me/contacts", {
        method: "POST",
        body: {
          label: label.trim() || "your trusted contact",
          relation: relation.trim() || null,
          phone,
          priority: 0,
        },
      });
      if (created.phone_e164 !== phone.trim()) {
        setNote(`Saved as ${created.phone_e164} — that's the number we'll dial.`);
        setTimeout(() => onDone(created), 1200);
      } else {
        onDone(created);
      }
    } catch (err) {
      setError(err.message || "Couldn't add that contact.");
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <h1 className="page-title page-title-sm" style={{ marginBottom: 10 }}>
        Emergency
        <br />
        Contact
      </h1>
      <p
        className="muted"
        style={{ textAlign: "center", fontSize: 13.5, margin: "0 0 22px" }}
      >
        If you press your button, Selfty <strong>calls and texts</strong> this
        person saying you pressed your button and could use support.
      </p>

      <form onSubmit={onSubmit}>
        <div className="selfty-field">
          <div className="selfty-input-wrap">
            <span className="selfty-input-icon" aria-hidden="true">
              <UserFieldIcon size={20} />
            </span>
            <input
              className="selfty-input"
              type="text"
              placeholder="Name"
              aria-label="Contact name"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
        </div>

        <div className="selfty-field">
          <div className="selfty-input-wrap">
            <span className="selfty-input-icon" aria-hidden="true">
              <RelationIcon size={20} />
            </span>
            <input
              className="selfty-input"
              type="text"
              placeholder="Relation (e.g. Sister, Partner)"
              aria-label="Relationship"
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
            />
          </div>
        </div>

        <div className="selfty-field">
          <div className="selfty-input-wrap">
            <span className="selfty-input-icon" aria-hidden="true">
              <PhoneIcon size={18} />
            </span>
            <input
              className="selfty-input"
              type="tel"
              placeholder="Phone Number (e.g. 0812 3456 7890)"
              aria-label="Phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <span className="selfty-field-help">
            Indonesian numbers starting with 08 are normalized to +628 automatically.
          </span>
        </div>

        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        {note && (
          <p className="hint-banner" role="status">
            {note}
          </p>
        )}

        <button type="submit" className="btn btn-primary" disabled={busy}>
          <BookmarkAddIcon size={18} />
          <span>{busy ? "Saving…" : "Save Contact"}</span>
        </button>
      </form>

      <div className="divider-or">or</div>

      <button
        type="button"
        className="btn btn-white"
        onClick={() => onDone(null)}
      >
        Skip for Now
      </button>

      <p className="fine-print">
        <strong>Tip:</strong> You can always add an emergency contact later in
        Contacts. Until then, we'll provide trusted crisis hotline information
        whenever appropriate.
      </p>
    </div>
  );
}
