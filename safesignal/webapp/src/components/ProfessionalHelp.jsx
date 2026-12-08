/* The "high" branch: honest about limits, never a dead end.
 *
 * Rules enforced:
 *   1. NO FABRICATED HOSPITALS — "nearest hospital" is a real Google Maps search
 *      against the user's real coordinates (or a generic search if denied/offline).
 *   2. ESCALATE AND KEEP SUPPORTING — crisis line, grounding screen, and the
 *      button stay reachable.
 */

import { useState } from "react";
import { Link } from "react-router-dom";
import ResourceLinks from "./ResourceLinks";

const GENERIC_MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=rumah+sakit+terdekat";

const mapsUrlFor = (lat, lon) =>
  `https://www.google.com/maps/search/rumah+sakit/@${lat},${lon},14z`;

export default function ProfessionalHelp({ headline, body, resources }) {
  const [mapsUrl, setMapsUrl] = useState(GENERIC_MAPS_URL);
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState(false);

  function findNearby() {
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMapsUrl(mapsUrlFor(pos.coords.latitude, pos.coords.longitude));
        setLocated(true);
        setLocating(false);
      },
      () => {
        // Denied or unavailable — the generic search still works.
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
    );
  }

  return (
    <section className="result-card card-emphasis">
      <h2>{headline}</h2>
      <p className="lead">{body}</p>

      <div className="stack" style={{ marginBottom: 16 }}>
        <a
          className="btn btn-primary"
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
        >
          Find a hospital near you
        </a>
        {!located && (
          <button type="button" className="btn btn-soft btn-sm" onClick={findNearby}>
            {locating ? "Finding your area…" : "Use my location to search closer"}
          </button>
        )}
        {located && (
          <p className="hint-banner" style={{ marginBottom: 0 }}>
            Searching hospitals around where you are now.
          </p>
        )}
      </div>

      <ResourceLinks resources={resources} />

      {/* Never a dead end. */}
      <p className="fine-print">
        Selfty is still here in the meantime —{" "}
        <Link to="/home">the grounding screen</Link> and your ring button both still
        work.
      </p>
    </section>
  );
}
