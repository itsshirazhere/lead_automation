import { NavLink, Route, Routes } from "react-router-dom";
import { JobBar } from "./components/JobBar.js";
import { Approvals } from "./pages/Approvals.js";
import { LeadDetail } from "./pages/LeadDetail.js";
import { Leads } from "./pages/Leads.js";
import { Settings } from "./pages/Settings.js";

export default function App() {
  return (
    <div className="app">
      <nav className="nav">
        <span className="nav-title">Lead Intelligence Engine</span>
        <NavLink to="/" end>
          Leads
        </NavLink>
        <NavLink to="/approvals">Approvals</NavLink>
        <NavLink to="/settings">Settings</NavLink>
      </nav>
      <JobBar />
      <main className="main">
        <Routes>
          <Route path="/" element={<Leads />} />
          <Route path="/leads/:id" element={<LeadDetail />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}
