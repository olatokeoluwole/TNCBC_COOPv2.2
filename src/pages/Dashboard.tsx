import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, type Transaction } from '../lib/supabase';
import { formatNaira, formatShares } from '../lib/utils';
import { simulateAggregation } from '../lib/data-utils';
import { Search, Calendar, DatabaseZap } from 'lucide-react';

export default function Dashboard() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  
  const [transactions, setTransactions] = useState<any[]>([]);
  const [aggregates, setAggregates] = useState<any[]>([]);
  
  const [emailQuery, setEmailQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('all');

  const fetchData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      let query = supabase.from('transactions').select(`*, profiles(email, full_name)`);
      if (!isAdmin) {
         query = query.eq('user_id', profile?.id);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      setTransactions(data || []);
      
    } catch (err: any) {
      if (err.code === '42P01') {
         setErrorMsg('Database schema not initialized. Ensure table is created via SQL.');
      } else {
         setErrorMsg(err.message || 'Error connecting to database');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile) fetchData();
  }, [profile]);

  useEffect(() => {
    // Filter transactions before aggregation
    let filtered = [...transactions];
    if (dateFilter === '30days') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      filtered = filtered.filter(t => new Date(t.created_at) >= thirtyDaysAgo);
    }
    const agg = simulateAggregation(filtered, { emailQuery });
    setAggregates(agg);
  }, [transactions, emailQuery, dateFilter]);

  // Overall totals across all aggregates
  const totalShares = aggregates.reduce((acc, curr) => acc + (curr.shares_cr - curr.shares_dr), 0);
  const netSavings = aggregates.reduce((acc, curr) => acc + (curr.savings_cr - curr.savings_dr), 0);
  const outstandingLoans = aggregates.reduce((acc, curr) => acc + (curr.loans_dr - curr.loans_cr), 0);
  const specialSavings = aggregates.reduce((acc, curr) => acc + (curr.special_savings_cr - curr.special_savings_dr), 0);
  
  const totalActive = aggregates.length;

  return (
    <div className="flex flex-col h-full overflow-hidden shrink-0">
      {/* Cards Sections */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-0 border-b border-slate-200 bg-white shrink-0 shadow-sm z-10">
        <div className="p-6 border-b sm:border-b-0 sm:border-r border-slate-200 flex flex-col justify-between group">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 group-hover:text-slate-500 transition-colors">Total Shares</p>
          <p className="text-3xl font-mono font-bold text-slate-900 group-hover:scale-[1.02] transform transition-transform origin-left">{formatShares(totalShares)}</p>
          <p className="text-xs text-emerald-600 font-semibold mt-2 tracking-tight">Active Share Capital</p>
        </div>
        <div className="p-6 border-b lg:border-b-0 sm:border-r border-slate-200 flex flex-col justify-between group">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 group-hover:text-slate-500 transition-colors">Net Savings</p>
          <p className="text-3xl font-mono font-bold text-slate-900 group-hover:scale-[1.02] transform transition-transform origin-left">{formatNaira(netSavings)}</p>
          <p className="text-xs text-slate-500 font-semibold mt-2 tracking-tight">{isAdmin ? `${totalActive} Active Accounts` : 'Your Savings Pool'}</p>
        </div>
        <div className="p-6 border-b sm:border-b-0 sm:border-r border-slate-200 bg-red-50/30 flex flex-col justify-between group">
          <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest mb-1 group-hover:text-red-500 transition-colors">Outstanding Loans</p>
          <p className="text-3xl font-mono font-bold text-red-600 group-hover:scale-[1.02] transform transition-transform origin-left">{formatNaira(outstandingLoans)}</p>
          <p className="text-xs text-red-400 font-semibold mt-2 tracking-tight">Capital in circulation</p>
        </div>
        <div className="p-6 flex flex-col justify-between group">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 group-hover:text-slate-500 transition-colors">Special Savings</p>
          <p className="text-3xl font-mono font-bold text-slate-900 group-hover:scale-[1.02] transform transition-transform origin-left">{formatNaira(specialSavings)}</p>
          <p className="text-xs text-slate-500 font-semibold mt-2 tracking-tight">Dedicated Proj/Fund</p>
        </div>
      </section>

      {/* Main Table Area */}
      {isAdmin && (
      <section className="flex-1 p-4 md:p-8 overflow-hidden flex flex-col">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
            <DatabaseZap className="w-4 h-4 text-emerald-500" />
            User Balances Summary
          </h3>
          <div className="flex gap-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search email..." 
                value={emailQuery}
                onChange={e => setEmailQuery(e.target.value)}
                className="pl-9 pr-3 py-1.5 border border-slate-200 text-xs w-48 md:w-64 focus:outline-none focus:border-emerald-500 font-mono shadow-sm transition-colors"
              />
            </div>
            <div className="relative">
              <Calendar className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
              <select 
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
                className="pl-9 pr-3 py-1.5 border border-slate-200 text-xs focus:outline-none font-mono shadow-sm bg-white cursor-pointer hover:border-slate-300 transition-colors appearance-none"
              >
                <option value="all">All Date Ranges</option>
                <option value="30days">Last 30 Days</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto border border-slate-200 bg-white shadow-sm relative">
          {errorMsg ? (
             <div className="flex flex-col items-center justify-center h-full text-slate-400 p-8 text-center space-y-4">
               <DatabaseZap className="w-12 h-12 text-slate-200" />
               <p className="text-red-500 text-sm font-mono border border-red-200 bg-red-50 p-4 max-w-lg">{errorMsg}</p>
             </div>
          ) : loading ? (
             <div className="flex items-center justify-center h-full text-slate-400 font-mono text-xs uppercase tracking-widest animate-pulse">Syncing Database...</div>
          ) : aggregates.length === 0 ? (
             <div className="flex items-center justify-center h-full text-slate-400 font-mono text-xs uppercase tracking-widest">No Activity Records Retrieved</div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead className="bg-slate-900 text-white sticky top-0 z-10">
                <tr>
                  <th className="p-3 text-[10px] uppercase font-bold border-r border-slate-800">User / Email</th>
                  <th colSpan={3} className="p-3 text-[10px] uppercase font-bold text-center border-r border-slate-800">Savings (₦)</th>
                  <th colSpan={3} className="p-3 text-[10px] uppercase font-bold text-center border-r border-slate-800">Loans (₦)</th>
                  <th className="p-3 text-[10px] uppercase font-bold text-center">Shares</th>
                </tr>
                <tr className="bg-slate-800 text-[9px] uppercase tracking-tighter">
                  <th className="px-3 py-2 border-r border-slate-700">Account Owner</th>
                  <th className="px-3 py-2 border-r border-slate-700 text-center">Dr</th>
                  <th className="px-3 py-2 border-r border-slate-700 text-center">Cr</th>
                  <th className="px-3 py-2 border-r border-slate-700 text-center bg-emerald-900/50 text-emerald-400">Balance</th>
                  <th className="px-3 py-2 border-r border-slate-700 text-center">Dr</th>
                  <th className="px-3 py-2 border-r border-slate-700 text-center">Cr</th>
                  <th className="px-3 py-2 border-r border-slate-700 text-center bg-red-900/50 text-red-400">Balance</th>
                  <th className="px-3 py-2 text-center text-slate-300">Bal</th>
                </tr>
              </thead>
              <tbody className="text-xs font-mono">
                {aggregates.map((u, i) => {
                  const savBal = u.savings_cr - u.savings_dr;
                  const loanBal = u.loans_dr - u.loans_cr;
                  const shareBal = u.shares_cr - u.shares_dr;
                  return (
                    <tr key={u.user_id || i} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="p-3 border-r border-slate-100 font-sans">
                        <b className="text-slate-800">{u.full_name}</b><br/>
                        <span className="text-[10px] text-slate-400 uppercase font-mono">{u.email}</span>
                      </td>
                      <td className="p-3 border-r border-slate-100 text-right text-slate-400">{u.savings_dr.toLocaleString()}</td>
                      <td className="p-3 border-r border-slate-100 text-right text-slate-600">{u.savings_cr.toLocaleString()}</td>
                      <td className="p-3 border-r border-slate-100 text-right font-bold text-emerald-600 bg-emerald-50/20">{savBal.toLocaleString()}</td>
                      
                      <td className="p-3 border-r border-slate-100 text-right text-red-500">{u.loans_dr.toLocaleString()}</td>
                      <td className="p-3 border-r border-slate-100 text-right text-slate-500">{u.loans_cr.toLocaleString()}</td>
                      <td className="p-3 border-r border-slate-100 text-right font-bold text-red-600 bg-red-50/20">{loanBal.toLocaleString()}</td>
                      
                      <td className="p-3 text-right font-bold text-slate-700">{shareBal.toLocaleString()}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
      )}
    </div>
  );
}
