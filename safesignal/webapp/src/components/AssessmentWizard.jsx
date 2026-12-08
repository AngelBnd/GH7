/* Shared C-SSRS wizard steps & post-assessment Emergency Contact onboarding.
 *
 * Used by both:
 *   - /pre-assessment (first-time onboarding right after Sign Up, Figma 32:412)
 *   - /checkin        (daily Check-In after Login or from Home, Figma 242:1568)
 *
 * SAFETY RULES PRESERVED:
 *   - Verbatim C-SSRS questions & examples come strictly from /assessment/questions.
 *   - Conditional routing: Q2=no skips directly to Q6; Q6=yes asks 3-month recency.
 *   - `result.stage` routes the branch and is NEVER displayed as a label/score.
 *   - Every stage (including "none") displays crisis resources (tel:119).
 *   - No auto-triggering of calls from screening answers.
 */

import { useMemo, useState } from "react";
import MobileShell from "./MobileShell";
import {
  ArrowCircleLeftIcon,
  BookmarkAddIcon,
  PhoneIcon,
  RelationIcon,
  UserFieldIcon,
} from "./Icons";
import { api } from "../api";

export function AssessmentIntroScreen({
  eyebrow,
  headline,
  ctaLabel = "Start Assessment",
  busy = false,
  onStart,
  secondaryAction = null,
}) {
  return (
    <MobileShell tone="gradient">
      <div className="preassess-screen">
        <p className="preassess-eyebrow">{eyebrow}</p>

        <h1 className="preassess-hero">{headline}</h1>

        <div className="preassess-actions">
          <button
            type="button"
            className="btn preassess-start-btn"
            disabled={busy}
            onClick={onStart}
          >
            {busy ? "Starting…" : ctaLabel}
          </button>
          {secondaryAction}
        </div>
      </div>
    </MobileShell>
  );
}

export function AssessmentQuestionsScreen({
  questions,
  followUp,
  submitting,
  formError,
  onClearError,
  onExitToIntro,
  onComplete,
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState({});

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
  if (!currentStep) return null;

  const slot = currentStep.progressSlot;
  const chosen = answers[currentStep.id];

  function handleAnswer(val) {
    if (submitting) return;
    if (onClearError) onClearError();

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

    const nextIds = ["q1", "q2"];
    if (nextAnswers.q2 === true) nextIds.push("q3", "q4", "q5");
    nextIds.push("q6");
    if (nextAnswers.q6 === true) nextIds.push("q6_past_3_months");

    const curPos = nextIds.indexOf(currentStep.id);
    if (curPos >= 0 && curPos < nextIds.length - 1) {
      setStepIdx(curPos + 1);
    } else {
      const payload = {
        q1: nextAnswers.q1 ?? null,
        q2: nextAnswers.q2 ?? null,
        q3: nextAnswers.q2 === false ? null : (nextAnswers.q3 ?? null),
        q4: nextAnswers.q2 === false ? null : (nextAnswers.q4 ?? null),
        q5: nextAnswers.q2 === false ? null : (nextAnswers.q5 ?? null),
        q6: nextAnswers.q6 ?? null,
        q6_past_3_months:
          nextAnswers.q6 === true
            ? (nextAnswers.q6_past_3_months ?? null)
            : null,
      };
      onComplete(payload);
    }
  }

  function handleBack() {
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    } else if (onExitToIntro) {
      onExitToIntro();
    }
  }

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

/* Skippable post-assessment Emergency Contact screen (Figma 52:51). */
export function OnboardingEmergencyContact({ onDone }) {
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
