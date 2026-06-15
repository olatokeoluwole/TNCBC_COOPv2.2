import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import GeometricShell from './components/GeometricShell';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import ManageUsers from './pages/ManageUsers';
import SyncData from './pages/SyncData';

function ProtectedRoute({ children, reqAdmin = false }: { children: React.ReactNode, reqAdmin?: boolean }) {
  const { session, profile, loading } = useAuth();
  
  if (loading) {
    return <div className="h-screen w-screen bg-slate-900 flex items-center justify-center text-white font-mono text-sm uppercase tracking-widest">Encrypting Comm Link...</div>;
  }
  
  if (!session) {
    return <Navigate to="/auth" />;
  }

  if (reqAdmin && profile?.role !== 'admin') {
    return <Navigate to="/" />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/" element={<ProtectedRoute><GeometricShell /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="transactions" element={<Transactions />} />
            <Route path="users" element={<ProtectedRoute reqAdmin><ManageUsers /></ProtectedRoute>} />
            <Route path="sync-data" element={<ProtectedRoute reqAdmin><SyncData /></ProtectedRoute>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
