import { Route, Routes } from "react-router-dom";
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
        {/* Public. `/` is the panic surface and must never require an account. */}
        <Route path="/" element={<Home />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/help" element={<Help />} />
        <Route path="/activities" element={<Activities />} />

        {/* Account & main tab pages */}
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/checkin/:sessionId" element={<CheckIn />} />
        <Route path="/contacts" element={<Contacts />} />
        <Route path="/contacts/new" element={<ContactForm />} />
        <Route path="/contacts/:contactId/edit" element={<ContactForm />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/dashboard" element={<Dashboard />} />

        {/* Anything unknown lands on the support screen, not a 404. */}
        <Route path="*" element={<Home />} />
      </Routes>
      <GlobalModals />
    </AppProvider>
  );
}
