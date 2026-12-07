/* Legacy /dashboard route compatibility.
 *
 * Signed-in users land on the unified Home screen; signed-out visitors hitting
 * /dashboard directly are routed to /signin, preserving existing auth guard
 * expectations while keeping `/` 100% public.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import { api } from "../api";
import Home from "./Home";

export default function Dashboard() {
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    api("/me")
      .then(() => {
        if (active) setChecked(true);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          navigate("/signin", { replace: true });
        } else {
          // Network/offline: fall through to Home so crisis tools remain reachable.
          setChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (!checked) {
    return (
      <MobileShell showNav tone="gradient">
        <p className="muted" style={{ textAlign: "center", marginTop: 48 }}>
          Loading…
        </p>
      </MobileShell>
    );
  }

  return <Home />;
}
