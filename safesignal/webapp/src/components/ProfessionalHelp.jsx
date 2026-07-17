/* The "high" branch: say plainly that SafeSignal isn't built to hold this,
 * and point at care that is.
 *
 * Two rules this component exists to enforce:
 *
 * 1. NO FABRICATED HOSPITALS. We have no hospital database, so we don't
 *    pretend to. "Nearest hospital" is a maps search run against the user's
 *    real coordinates — a real search, not an invented list. Inventing
 *    hospital names, addresses, or phone numbers for someone in crisis would
 *    be actively dangerous, and a stale hardcoded list is the same bug with a
 *    slower fuse.
 *
 * 2. HONEST ABOUT LIMITS, NOT A DEAD END. Saying "this app can't help you" and
 *    then removing every other option is the one version of this screen that
 *    could do harm. The crisis line stays, grounding stays reachable, the
 *    button stays. Escalate AND keep supporting.
 *
 * Location is optional and never blocks the page — it only sharpens the map
 * link. Coordinates are used to build a URL and are not sent to our server
 * from here.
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
    if (!("geolocation" in navigator)) return; // link already works without it
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMapsUrl(mapsUrlFor(pos.coords.latitude, pos.coords.longitude));
        setLocated(true);
        setLocating(false);
      },
      () => {
        // Denied or unavailable — the generic search still works. Never strand
        // them on a permission prompt.
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
    );
  }

  return (
    <section className="card card-emphasis">
      <h2>{headline}</h2>
      <p className="lead">{body}</p>

      <div className="help-actions">
        <a className="btn btn-primary" href={mapsUrl} target="_blank" rel="noreferrer">
          Find a hospital near you
        </a>
        {!located && (
          <button type="button" className="btn btn-quiet" onClick={findNearby}>
            {locating ? "Finding your area…" : "Use my location to search closer"}
          </button>
        )}
        {located && (
          <p className="hint">Searching hospitals around where you are now.</p>
        )}
      </div>

      <div className="help-resources">
        <ResourceLinks resources={resources} />
      </div>

      {/* Not a dead end. */}
      <p className="fine-print">
        SafeSignal is still here in the meantime —{" "}
        <Link to="/">the grounding screen</Link> and your button both still work.
      </p>
    </section>
  );
}
