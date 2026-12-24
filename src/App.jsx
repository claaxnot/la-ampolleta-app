import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";

import Sidebar from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";
import SessionTimeout from "./components/security/SessionTimeout.jsx";
import Login from "./pages/Login.jsx";

import { useAuth } from "./hooks/useAuth.js";
import { Toaster } from "react-hot-toast";
import { PushOnboardingModal } from "./components/PushOnboarding.jsx";

const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const Events = lazy(() => import("./pages/Events.jsx"));
const Staff = lazy(() => import("./pages/Staff.jsx"));
const CalendarPage = lazy(() => import("./pages/Calendar.jsx"));
const WorkerDashboard = lazy(() => import("./pages/WorkerDashboard.jsx"));
const Profile = lazy(() => import("./pages/Profile.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.jsx"));
const Finanzas = lazy(() => import("./pages/Finanzas.jsx"));
const RegisterStaff = lazy(() => import("./pages/RegisterStaff.jsx"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] text-gray-400">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
        <span className="text-xs font-semibold tracking-wider uppercase text-gray-400">Cargando módulo...</span>
      </div>
    </div>
  );
}

// Route guards defined at module scope so App re-renders never unmount active pages/modals
function ProtectedRoute({ user, children }) {
  return user ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ user, children }) {
  if (!user) return <Navigate to="/login" replace />;
  if (user.systemRole !== 'admin' && user.systemRole !== 'viewer' && user.systemRole !== 'productor') {
    return <Navigate to="/worker-dashboard" replace />;
  }
  return children;
}

function WorkerRoute({ user, children }) {
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace />;
  if (user.systemRole === 'worker') {
    const missingAvatar = !user.avatar;
    const missingBank = !user.cuenta_destino || !user.codigo_banco_destino;

    if (missingAvatar) {
      return <Navigate to="/profile?requireAvatar=true" replace />;
    }

    if (missingBank) {
      const isAtDashboard = location.pathname === "/worker-dashboard";
      const hasFinanzasTab = new URLSearchParams(location.search).get("tab") === "finanzas";
      if (!isAtDashboard || !hasFinanzasTab) {
        return <Navigate to="/worker-dashboard?tab=finanzas&requireBank=true" replace />;
      }
    }
  }
  return children;
}

function App() {
  const { user, login: handleLogin, logout: handleLogout, updateUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <BrowserRouter>
      <Toaster 
        position="bottom-right" 
        toastOptions={{
          style: {
            background: 'rgba(17, 24, 39, 0.85)',
            color: '#fff',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            backdropFilter: 'blur(12px)',
            borderRadius: '16px',
            fontSize: '14px',
            padding: '12px 20px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
          },
          success: {
            iconTheme: {
              primary: '#10b981',
              secondary: '#fff',
            },
          },
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }} 
      />
      <div className="relative flex h-screen bg-gray-900 text-white font-sans antialiased overflow-hidden">
      {/* Gradient / orb background */}
      <div className="absolute -top-20 -left-20 w-96 h-96 bg-red-600/20 rounded-full blur-3xl"></div>
      <div className="absolute -bottom-24 -right-24 w-[500px] h-[500px] bg-amber-500/15 rounded-full blur-3xl"></div>
    {user && <PushOnboardingModal />}
    {user && <Sidebar user={user} onLogout={handleLogout} isOpen={mobileMenuOpen} setIsOpen={setMobileMenuOpen} />}
    <div className="flex-1 flex flex-col overflow-hidden">
      {user && <TopBar user={user} onToggleMenu={() => setMobileMenuOpen(true)} />}
      {user && <SessionTimeout />}
      <div className="flex-1 overflow-auto">
        <Suspense fallback={<PageLoader />}>
          <Routes>
              <Route path="/login" element={<Login onLogin={handleLogin} />} />
              <Route path="/registro-staff" element={<RegisterStaff />} />
              <Route path="/registro-anfitriona" element={<RegisterStaff />} />
              <Route path="/reset-password" element={<ResetPassword />} />
            <Route
              path="/dashboard"
              element={
                <AdminRoute user={user}>
                  <Dashboard user={user} />
                </AdminRoute>
              }
            />
            <Route
              path="/worker-dashboard"
              element={
                <WorkerRoute user={user}>
                  <WorkerDashboard user={user} />
                </WorkerRoute>
              }
            />
            <Route
              path="/events"
              element={
                <AdminRoute user={user}>
                  <Events user={user} />
                </AdminRoute>
              }
            />
            <Route
              path="/staff"
              element={
                <AdminRoute user={user}>
                  <Staff />
                </AdminRoute>
              }
            />
            <Route
              path="/calendar"
              element={
                <AdminRoute user={user}>
                  <CalendarPage />
                </AdminRoute>
              }
            />
            <Route
              path="/finanzas"
              element={
                <AdminRoute user={user}>
                  {user?.systemRole === 'productor' ? <Navigate to="/dashboard" replace /> : <Finanzas />}
                </AdminRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute user={user}>
                  <Profile 
                    user={user} 
                    onUpdateUser={updateUser} 
                  />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to={user?.systemRole === 'worker' ? "/worker-dashboard" : "/dashboard"} replace />} />
          </Routes>
        </Suspense>
        </div>
      </div>
    </div>
  </BrowserRouter>
  );
}

export default App;
