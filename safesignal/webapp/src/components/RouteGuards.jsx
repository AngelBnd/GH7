/* Route guards for Selfty authentication & onboarding boundaries.
 *
 * - GuestRoute: wraps `/`, `/welcome`, `/signin`, `/signup`.
 *   Authenticated users are NEVER allowed back onto guest screens (neither via
 *   direct URL nor via browser Back button) until they explicitly log out.
 *   Redirects to `/pre-assessment` if first-time onboarding isn't completed
 *   yet, otherwise to `/home`.
 *
 * - AuthRoute: wraps screens that strictly require a signed-in account
 *   (e.g. `/pre-assessment`, `/checkin`). Redirects unauthenticated visitors
 *   to `/signin`.
 */

import { Navigate } from "react-router-dom";
import MobileShell from "./MobileShell";
import { useApp } from "../context/AppContext";

function RouteLoading() {
  return (
    <MobileShell tone="gradient">
      <p className="muted" style={{ textAlign: "center", marginTop: 64 }}>
        Loading…
      </p>
    </MobileShell>
  );
}

export function GuestRoute({ children }) {
  const { authStatus, authUser } = useApp();

  if (authStatus === "loading") {
    return <RouteLoading />;
  }

  if (authStatus === "authenticated") {
    const dest =
      authUser?.profile_completed === false
        ? "/complete-profile"
        : authUser?.pre_assessment_completed === false
          ? "/pre-assessment"
          : "/home";
    return <Navigate to={dest} replace />;
  }

  return children;
}

export function AuthRoute({ children }) {
  const { authStatus } = useApp();

  if (authStatus === "loading") {
    return <RouteLoading />;
  }

  if (authStatus !== "authenticated") {
    return <Navigate to="/signin" replace />;
  }

  return children;
}
