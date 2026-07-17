/* Standalone professional-help page.
 *
 * Reachable any time, not only via the assessment's high branch — someone who
 * wants this shouldn't have to answer six questions to find it. Copy comes
 * from the server's RESULT_COPY["high"] so there is exactly one place the
 * wording lives; the baked-in fallback keeps the page useful offline.
 */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ProfessionalHelp from "../components/ProfessionalHelp";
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
        /* offline or signed out — the fallback above already rendered */
      }
    })();
  }, []);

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
        <Link to="/" className="header-link">
          Support screen
        </Link>
      </header>

      <ProfessionalHelp
        headline={copy.headline}
        body={copy.body}
        resources={resources}
      />
    </main>
  );
}
