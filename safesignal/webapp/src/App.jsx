import { Navigate, Route, Routes } from "react-router-dom";
import GroundingOverlay from "./components/GroundingOverlay";
import PairDeviceModal from "./components/PairDeviceModal";
import { AuthRoute, GuestRoute } from "./components/RouteGuards";
import { AppProvider, useApp } from "./context/AppContext";
import CheckIn from "./routes/CheckIn";
import CompleteProfile from "./routes/CompleteProfile";
import ContactForm from "./routes/ContactForm";
import Contacts from "./routes/Contacts";
import Dashboard from "./routes/Dashboard";
import EditProfile from "./routes/EditProfile";
import Help from "./routes/Help";
import Home from "./routes/Home";
import PreAssessment from "./routes/PreAssessment";
import Profile from "./routes/Profile";
import SignIn from "./routes/SignIn";
import SignUp from "./routes/SignUp";
import Welcome from "./routes/Welcome";

function GlobalModals() {
  const { alert, prefs } = useApp();
  return (
    <>
      <PairDeviceModal />
      {alert.active && (
        <GroundingOverlay
          calmed={alert.calmed}
          cancelling={alert.cancelling}
          statusLines={alert.statusLines}
          resources={alert.resources}
          lang={prefs.language}
          soundEffects={prefs.soundEffects}
          onCancel={alert.cancelAlert}
          onDismiss={alert.dismissAlert}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Routes>
        {/* Guest-only routes: authenticated users are redirected away until logout */}
        <Route
          path="/"
          element={
            <GuestRoute>
              <Welcome />
            </GuestRoute>
          }
        />
        <Route
          path="/welcome"
          element={
            <GuestRoute>
              <Welcome />
            </GuestRoute>
          }
        />
        <Route
          path="/signin"
          element={
            <GuestRoute>
              <SignIn />
            </GuestRoute>
          }
        />
        <Route
          path="/signup"
          element={
            <GuestRoute>
              <SignUp />
            </GuestRoute>
          }
        />

        {/* Public & offline-safe emergency help */}
        <Route path="/help" element={<Help />} />

        {/* First-time onboarding after Sign Up: Complete Profile (337:396) -> Pre-Assessment (32:412) */}
        <Route
          path="/complete-profile"
          element={
            <AuthRoute>
              <CompleteProfile />
            </AuthRoute>
          }
        />
        <Route
          path="/pre-assessment"
          element={
            <AuthRoute>
              <PreAssessment />
            </AuthRoute>
          }
        />

        {/* Signed-in app routes */}
        <Route path="/home" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route
          path="/checkin"
          element={
            <AuthRoute>
              <CheckIn />
            </AuthRoute>
          }
        />
        <Route
          path="/checkin/:sessionId"
          element={
            <AuthRoute>
              <CheckIn />
            </AuthRoute>
          }
        />
        <Route path="/contacts" element={<Contacts />} />
        <Route path="/contacts/new" element={<ContactForm />} />
        <Route path="/contacts/:contactId/edit" element={<ContactForm />} />
        <Route path="/profile" element={<Profile />} />
        <Route
          path="/profile/edit"
          element={
            <AuthRoute>
              <EditProfile />
            </AuthRoute>
          }
        />

        {/* Unknown paths redirect to / (GuestRoute sends signed-in users to /home or /pre-assessment) */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <GlobalModals />
    </AppProvider>
  );
}
