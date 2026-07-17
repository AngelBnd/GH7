import { Route, Routes } from "react-router-dom";
import CheckIn from "./routes/CheckIn";
import Dashboard from "./routes/Dashboard";
import Help from "./routes/Help";
import Home from "./routes/Home";
import SignIn from "./routes/SignIn";
import SignUp from "./routes/SignUp";

export default function App() {
  return (
    <Routes>
      {/* Public. `/` is the panic surface and must never require an account. */}
      <Route path="/" element={<Home />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/help" element={<Help />} />

      {/* Account pages. These redirect to /signin on a 401 rather than
          rendering a guard, so a slow session check never blanks the page. */}
      <Route path="/checkin" element={<CheckIn />} />
      <Route path="/checkin/:sessionId" element={<CheckIn />} />
      <Route path="/dashboard" element={<Dashboard />} />

      {/* Anything unknown lands on the support screen, not a 404. */}
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
