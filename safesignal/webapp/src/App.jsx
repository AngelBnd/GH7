import { Navigate, Route, Routes } from "react-router-dom";
import GroundingOverlay from "./components/GroundingOverlay";
import PairDeviceModal from "./components/PairDeviceModal";
import { AppProvider, useApp } from "./context/AppContext";
import Activities from "./routes/Activities";
import CheckIn from "./routes/CheckIn";
import ContactForm from "./routes/ContactForm";
import Contacts from "./routes/Contacts";
import Dashboard from "./routes/Dashboard";
import Help from "./routes/Help";
import Home from "./routes/Home";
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
          statusLines={alert.statusLines}
          resources={alert.resources}
          lang={prefs.language}
          onCancel={alert.cancelAlert}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Routes>
        {/* Initial landing page: Figma Welcome (node 15:3) */}
        <Route path="/" element={<Welcome />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/help" element={<Help />} />

        {/* Signed-in app routes */}
        <Route path="/home" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/checkin/:sessionId" element={<CheckIn />} />
        <Route path="/contacts" element={<Contacts />} />
        <Route path="/contacts/new" element={<ContactForm />} />
        <Route path="/contacts/:contactId/edit" element={<ContactForm />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/activities" element={<Activities />} />

        {/* Unknown paths return to the Welcome landing page */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <GlobalModals />
    </AppProvider>
  );
}
