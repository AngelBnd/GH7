/* Standalone professional-help page (public & offline-safe). */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import ProfessionalHelp from "../components/ProfessionalHelp";
import { ArrowCircleLeftIcon } from "../components/Icons";
import { DEFAULT_RESOURCES } from "../config";
import { api } from "../api";

const FALLBACK = {
  headline: "Support beyond this app",
  body:
    "SafeSignal can offer grounding and reach a friend, but it isn't a " +
    "substitute for someone trained to help. If things feel like more than " +
    "you can carry, please talk to a professional today.",
};

export default function Help() {
  const [copy, setCopy] = useState(FALLBACK);
  const [resources, setResources] = useState(DEFAULT_RESOURCES);

  useEffect(() => {
    (async () => {
      try {
        const data = await api("/assessment/result-copy/high");
        setCopy({ headline: data.headline, body: data.body });
        setResources(data.resources);
      } catch {
        /* offline or signed out — the baked-in fallback already rendered */
      }
    })();
  }, []);

  return (
    <MobileShell showNav tone="warm">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Link to="/home" className="wizard-back-btn" aria-label="Back to Home">
          <ArrowCircleLeftIcon size={24} />
          <span>Home</span>
        </Link>
      </div>

      <h1 className="page-title page-title-sm" style={{ marginTop: 8 }}>
        Emergency Support
      </h1>

      <ProfessionalHelp
        headline={copy.headline}
        body={copy.body}
        resources={resources}
      />
    </MobileShell>
  );
}
