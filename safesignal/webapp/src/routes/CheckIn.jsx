/* Daily Check-In wizard — aligned with Figma Check In (node 242:1568).
 *
 * Flow:
 *   1. Intro (Figma 242:1568): "Check In" / "We'd like to understand how you're
 *      feeling today." / "Start Assessment" (plus subtle Back to Home)
 *   2. Step-by-step C-SSRS questions (Figma Asses 1–6)
 *   3. Calm Result (or ProfessionalHelp for high)
 *   4. Optional skippable Emergency Contact (if non-high & 0 contacts) -> Home
 *   (Journal has been completely removed.)
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import ProfessionalHelp from "../components/ProfessionalHelp";
import ResourceLinks from "../components/ResourceLinks";
import {
  AssessmentIntroScreen,
  AssessmentQuestionsScreen,
  OnboardingEmergencyContact,
} from "../components/AssessmentWizard";
import { ArrowCircleRightIcon } from "../components/Icons";
import { api } from "../api";
import { DEFAULT_RESOURCES } from "../config";
import { useApp } from "../context/AppContext";

export default function CheckIn() {
  const navigate = useNavigate();
  const { sessionId: routeSessionId } = useParams();
  const { clearAuth } = useApp();

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [followUp, setFollowUp] = useState("");
  const [sessionId, setSessionId] = useState(null);
  const [todayToken, setTodayToken] = useState(null);
  const [sessionDate, setSessionDate] = useState(null);

  // Wizard phase: "intro" | "questions" | "result" | "contact" | "completed"
  const [phase, setPhase] = useState("intro");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [result, setResult] = useState(null);
  const [contacts, setContacts] = useState([]);

  const bootedRef = useRef(false);

  const guard = useCallback(
    async (path, opts) => {
      try {
        return await api(path, opts);
      } catch (err) {
        if (err.status === 401) {
          clearAuth();
          navigate("/signin", { replace: true });
          return null;
        }
        throw err;
      }
    },
    [clearAuth, navigate]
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
        if (mine) setContacts(mine.contacts || []);

        // Opening an existing session (e.g. clicking "Checked In Today" from Home).
        if (routeSessionId) {
          const s = await guard(`/sessions/${routeSessionId}`);
          if (!s) return;
          setSessionId(s.id);
          setSessionDate(s.local_date);
          if (s.has_assessment) {
            setResult(s.result || null);
            setPhase("completed");
          } else {
            setPhase("intro");
          }
          setLoading(false);
          return;
        }

        const today = await guard("/checkin/today");
        if (!today) return;
        setSessionDate(today.local_date);

        if (today.status === "completed") {
          const s = await guard(`/sessions/${today.session_id}`);
          setSessionId(today.session_id);
          if (s?.has_assessment) {
            setResult(s.result || null);
            setPhase("completed");
          } else {
            setPhase("intro");
          }
          setLoading(false);
          return;
        }

        // Hold today's single-use token until the user actually clicks Start.
        setTodayToken(today.token);
        setPhase("intro");
        setLoading(false);
      } catch (err) {
        setPageError(err.message || "Couldn't load your check-in.");
        setLoading(false);
      }
    })();
  }, [guard, routeSessionId]);

  async function handleStartAssessment() {
    if (sessionId) {
      setPhase("questions");
      return;
    }
    if (!todayToken) {
      setPageError("Couldn't start today's check-in. Please refresh and try again.");
      return;
    }
    setStarting(true);
    setPageError(null);
    try {
      const started = await guard("/checkin", {
        method: "POST",
        body: { token: todayToken },
      });
      if (!started) return;
      setSessionId(started.session_id);
      if (started.already_checked_in) {
        const s = await guard(`/sessions/${started.session_id}`);
        if (s?.has_assessment) {
          setResult(s.result || null);
          setPhase("completed");
          return;
        }
      }
      setPhase("questions");
    } catch (err) {
      setPageError(err.message || "Couldn't start your check-in.");
    } finally {
      setStarting(false);
    }
  }

  async function submitAnswers(payload) {
    setFormError(null);
    setSubmitting(true);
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
        const s = await guard(`/sessions/${sessionId}`);
        if (s?.result) setResult(s.result);
        setPhase("completed");
      } else {
        setFormError(err.message || "Couldn't save your answers. Please try again.");
      }
    } finally {
      setSubmitting(false);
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

  // ---- Phase 1: Intro (Figma Check In / node 242:1568) --------------------
  if (phase === "intro") {
    return (
      <AssessmentIntroScreen
        eyebrow="Check In"
        headline="We'd like to understand how you're feeling today."
        ctaLabel="Start Assessment"
        busy={starting}
        onStart={handleStartAssessment}
        secondaryAction={
          <Link to="/home" className="btn btn-quiet">
            Go to Home
          </Link>
        }
      />
    );
  }

  // ---- Phase 2: Step-by-Step C-SSRS Wizard (Figma Asses 1–6) --------------
  if (phase === "questions") {
    return (
      <AssessmentQuestionsScreen
        questions={questions}
        followUp={followUp}
        submitting={submitting}
        formError={formError}
        onClearError={() => setFormError(null)}
        onExitToIntro={() => setPhase("intro")}
        onComplete={submitAnswers}
      />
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
          {needsContact ? (
            <>
              <button
                type="button"
                className="btn btn-white"
                onClick={() => setPhase("contact")}
              >
                <span>Next: Emergency Contact</span>
                <ArrowCircleRightIcon size={20} />
              </button>
              <Link to="/home" replace className="btn btn-quiet">
                Return to Home
              </Link>
            </>
          ) : (
            <Link to="/home" replace className="btn btn-white">
              <span>Return to Home</span>
              <ArrowCircleRightIcon size={20} />
            </Link>
          )}
        </div>
      </MobileShell>
    );
  }

  // ---- Phase 4: Skippable Emergency Contact (Figma 52:51) -----------------
  if (phase === "contact") {
    return (
      <MobileShell tone="gradient">
        <OnboardingEmergencyContact
          onDone={() => navigate("/home", { replace: true })}
        />
      </MobileShell>
    );
  }

  // ---- Phase 5: Already Checked In Today ----------------------------------
  return (
    <MobileShell showNav tone="gradient">
      <h1 className="page-title page-title-sm">Daily Check-In</h1>

      <section className="result-card">
        <h2>{result?.headline || "You've checked in today"}</h2>
        <p className="lead">
          {result?.body ||
            "Thank you for taking a moment for yourself today. Support is always here whenever you need it."}
        </p>
        {sessionDate && (
          <p className="fine-print" style={{ marginTop: -4, marginBottom: 14 }}>
            Completed for {sessionDate}
          </p>
        )}
        <ResourceLinks resources={result?.resources || DEFAULT_RESOURCES} />
        <Link to="/home" replace className="btn btn-primary" style={{ marginTop: 6 }}>
          Return to Home
        </Link>
      </section>
    </MobileShell>
  );
}
