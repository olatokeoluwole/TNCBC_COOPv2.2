import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LayoutDashboard, ReceiptText, Users, ArrowRightLeft, LogOut, FileText } from 'lucide-react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';

export default function GeometricShell() {
  const { user, profile, signOut } = useAuth();
  const location = useLocation();

  const isAdmin = profile?.role === 'admin';

  const navLinks = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/transactions', icon: ReceiptText, label: 'Transactions' },
    ...(isAdmin ? [
      { to: '/users', icon: Users, label: 'Manage Users' },
      { to: '/sync-data', icon: ArrowRightLeft, label: 'Sync Data' }
    ] : [])
  ];

  const pgTitle = navLinks.find(n => n.to === location.pathname)?.label || 'Portal';

  return (
    <div className="h-full w-full bg-slate-900 p-0 md:p-4 flex overflow-hidden geometric-frame">
      <div className="flex-1 max-w-[1440px] mx-auto w-full h-full bg-slate-50 flex font-sans overflow-hidden text-slate-900 border-0 md:border-8 border-slate-900 relative">
        
        {/* Mobile Nav Header */}
        <div className="md:hidden absolute top-0 w-full h-14 bg-slate-900 text-white flex items-center px-4 justify-between z-20">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 bg-emerald-500 font-bold text-slate-900 flex items-center justify-center text-xs">C</div>
              <span className="text-xs font-bold uppercase tracking-widest">Coop Setup</span>
            </div>
            <button onClick={signOut} className="text-[10px] text-slate-400 uppercase font-mono">Sign Out</button>
        </div>

        {/* Sidebar Navigation */}
        <aside className="hidden w-64 bg-slate-900 md:flex flex-col shrink-0 z-10 transition-transform">
          <div className="p-6 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-emerald-500 flex items-center justify-center font-bold text-slate-900">C</div>
              <h1 className="text-white font-bold tracking-tight text-sm uppercase">Coop Investment</h1>
            </div>
          </div>
          <nav className="flex-1 p-4 space-y-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) => cn(
                    "px-4 py-3 flex items-center gap-3 transition-colors text-sm font-medium",
                    isActive 
                      ? "bg-emerald-500/10 text-emerald-400 border-r-4 border-emerald-500" 
                      : "text-slate-400 hover:text-white"
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{link.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="p-6 border-t border-slate-800/50">
            <button 
              onClick={signOut}
              className="flex items-center gap-2 text-[10px] font-bold text-slate-500 hover:text-slate-300 uppercase tracking-widest w-full py-2"
            >
              <LogOut className="w-3 h-3" />
              Secure Sign Out
            </button>
          </div>

          <div className="p-6 bg-slate-800/50">
            <div className="flex items-center gap-3">
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white uppercase",
                isAdmin ? "bg-emerald-600" : "bg-slate-700"
              )}>
                {profile?.full_name?.substring(0, 2) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-white truncate">{profile?.email || user?.email || 'user@example.com'}</p>
                <p className={cn(
                  "text-[10px] uppercase tracking-widest",
                  isAdmin ? "text-emerald-400" : "text-slate-400"
                )}>
                  {isAdmin ? 'Administrator' : 'Standard Member'}
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col w-full h-full pt-14 md:pt-0 overflow-hidden relative">
          {/* Top Header */}
          <header className="hidden md:flex h-16 bg-white border-b border-slate-200 items-center justify-between px-8 shrink-0">
            <div className="flex items-center gap-4">
              <h2 className="text-lg font-bold text-slate-900 uppercase tracking-tighter">{pgTitle}</h2>
              <div className="h-4 w-px bg-slate-200"></div>
              <span className="text-xs text-slate-500 font-mono">
                Updated: {format(new Date(), 'MMM dd, yyyy | hh:mm a')}
              </span>
            </div>
            
            {/* Optional Toolbar items here */}
          </header>

          <div className="flex-1 overflow-auto bg-slate-50">
            <Outlet />
          </div>

          {/* Mobile Bottom Nav */}
          <div className="md:hidden h-16 bg-slate-900 text-slate-400 flex items-center justify-around shrink-0 border-t border-slate-800">
             {navLinks.map((link) => {
               const Icon = link.icon;
               return (
                 <NavLink
                   key={link.to}
                   to={link.to}
                   className={({ isActive }) => cn(
                     "flex flex-col items-center gap-1 p-2",
                     isActive && "text-emerald-400"
                   )}
                 >
                   <Icon className="w-5 h-5" />
                   <span className="text-[10px] font-mono tracking-tighter">{link.label}</span>
                 </NavLink>
               );
             })}
          </div>
        </main>
      </div>
    </div>
  );
}
