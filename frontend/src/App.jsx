// All the pages and who may open them. Pages load on demand to keep the first load small.

import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { HOME, useAuth } from "./auth";
import AppShell from "./components/AppShell";

const Landing = lazy(() => import("./pages/Landing"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Trade = lazy(() => import("./pages/Trade"));
const Settings = lazy(() => import("./pages/Settings"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const Classes = lazy(() => import("./pages/Classes"));
const ClassRoom = lazy(() => import("./pages/ClassRoom"));
const Replay = lazy(() => import("./pages/Replay"));
const Overview = lazy(() => import("./pages/student/Overview"));
const Portfolio = lazy(() => import("./pages/student/Portfolio"));
const Orders = lazy(() => import("./pages/student/Orders"));
const Journal = lazy(() => import("./pages/student/Journal"));
const WalletPage = lazy(() => import("./pages/student/Wallet"));
const Coach = lazy(() => import("./pages/student/Coach"));
const TraderHome = lazy(() => import("./pages/trader/TraderHome"));
const AdminHome = lazy(() => import("./pages/admin/AdminHome"));
const Users = lazy(() => import("./pages/admin/Users"));
const UserDetail = lazy(() => import("./pages/admin/UserDetail"));
const Audit = lazy(() => import("./pages/admin/Audit"));

function Waiting() {
  return (
    <div className="center-page">
      <div className="spinner" aria-label="Loading" />
    </div>
  );
}

// Only let in people who are logged in (and have the right role)
function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <Waiting />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return children;
}

function RoleHome() {
  const { user } = useAuth();
  if (user.role === "STUDENT") return <Overview />;
  return <Navigate to={HOME[user.role]} replace />;
}

const STUDENT = ["STUDENT"];
const ADMIN = ["ADMIN"];

export default function App() {
  return (
    <Suspense fallback={<Waiting />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="/app" element={<Protected><AppShell /></Protected>}>
          <Route index element={<RoleHome />} />
          <Route path="trade" element={<Trade />} />
          <Route path="classes" element={<Classes />} />
          <Route path="classes/:id" element={<ClassRoom />} />
          <Route path="classes/:id/replay" element={<Replay />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route path="settings" element={<Settings />} />

          <Route path="portfolio" element={<Protected roles={STUDENT}><Portfolio /></Protected>} />
          <Route path="orders" element={<Protected roles={STUDENT}><Orders /></Protected>} />
          <Route path="journal" element={<Protected roles={STUDENT}><Journal /></Protected>} />
          <Route path="wallet" element={<Protected roles={STUDENT}><WalletPage /></Protected>} />
          <Route path="coach" element={<Protected roles={STUDENT}><Coach /></Protected>} />

          <Route path="teach" element={<Protected roles={["TRADER"]}><TraderHome /></Protected>} />

          <Route path="admin" element={<Protected roles={ADMIN}><AdminHome /></Protected>} />
          <Route path="admin/users" element={<Protected roles={ADMIN}><Users /></Protected>} />
          <Route path="admin/users/:id" element={<Protected roles={ADMIN}><UserDetail /></Protected>} />
          <Route path="admin/audit" element={<Protected roles={ADMIN}><Audit /></Protected>} />
        </Route>

        {/* old addresses from version 1 */}
        <Route path="/dashboard" element={<Navigate to="/app" replace />} />
        <Route path="/market" element={<Navigate to="/app/trade" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
