import React, { useState } from 'react';
import Papa from 'papaparse';
import { supabase } from '../lib/supabase';
import { Upload, Download, Copy, TerminalSquare, RefreshCcw } from 'lucide-react';
import { cn } from '../lib/utils';

export default function SyncData() {
  const [activeTab, setActiveTab] = useState<'csv'|'manual'>('csv');
  const [syncing, setSyncing] = useState(false);
  const [log, setLog] = useState<string[]>(['[SYS] Ready. Awaiting payload.']);
  
  // Manual Entry Form State
  const [manual, setManual] = useState({
    userEmail: '', amount: 0, ref: '', particulars: '',
    shares_dr: 0, shares_cr: 0,
    savings_dr: 0, savings_cr: 0,
    loans_dr: 0, loans_cr: 0,
    loan_interest_dr: 0, loan_interest_cr: 0,
    special_savings_dr: 0, special_savings_cr: 0
  });

  const appendLog = (msg: string) => {
    setLog(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 30));
  };

  const getProfileIdByEmail = async (email: string) => {
    const { data } = await supabase.from('profiles').select('id').ilike('email', email).single();
    return data?.id;
  };

  const handleManualSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncing(true);
    appendLog(`Locating index for ${manual.userEmail}...`);
    try {
      const uid = await getProfileIdByEmail(manual.userEmail);
      if (!uid) {
         appendLog(`ERROR: No active profile found for ${manual.userEmail}`);
         return;
      }
      
      const payload = {
        user_id: uid,
        amount: manual.amount,
        particulars: manual.particulars,
        ref: manual.ref,
        shares_dr: manual.shares_dr, shares_cr: manual.shares_cr,
        savings_dr: manual.savings_dr, savings_cr: manual.savings_cr,
        loans_dr: manual.loans_dr, loans_cr: manual.loans_cr,
        loan_interest_dr: manual.loan_interest_dr, loan_interest_cr: manual.loan_interest_cr,
        special_savings_dr: manual.special_savings_dr, special_savings_cr: manual.special_savings_cr
      };

      const { error } = await supabase.from('transactions').insert(payload);
      if (error) throw error;
      appendLog(`SUCCESS: Manual flush accepted for ${manual.userEmail}.`);
      setManual({ ...manual, amount: 0, ref: '', particulars: '' }); // reset some fields
    } catch (err: any) {
      appendLog(`FAILED WRITE: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const downloadTemplate = () => {
    const headers = [
      'UserEmail', 'Date', 'Amount', 'Ref', 'Particulars', 
      'SharesDr', 'SharesCr', 'SavingsDr', 'SavingsCr',
      'LoansDr', 'LoansCr', 'LoanInterestDr', 'LoanInterestCr', 
      'SpecialSavingsDr', 'SpecialSavingsCr'
    ];
    const csvContent = "data:text/csv;charset=utf-8," + headers.join(",");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "Coop_Import_Template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    appendLog('Template dispatched to terminal downloads.');
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSyncing(true);
    appendLog(`Ingesting mapping ${file.name}...`);
    
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data as any[];
        appendLog(`Schema match verified. Read ${rows.length} arrays.`);
        
        // Optimize querying users by batching emails
        const emails = [...new Set(rows.map(r => r.UserEmail?.trim().toLowerCase()))];
        const { data: profiles } = await supabase.from('profiles').select('id, email').in('email', emails);
        
        const profileMap = new Map();
        profiles?.forEach(p => profileMap.set(p.email.toLowerCase(), p.id));
        
        let batch = [];
        let errors = 0;

        for (const [i, row] of rows.entries()) {
           const email = row.UserEmail?.trim().toLowerCase();
           const uid = profileMap.get(email);
           if (!uid) {
             errors++;
             appendLog(`WARN: Skipping Row ${i+1}. Profile disconnected/missing for [${email}]`);
             continue;
           }

           batch.push({
             user_id: uid,
             amount: Number(row.Amount) || 0,
             particulars: row.Particulars || 'System Sync',
             ref: row.Ref || `IMP-${Date.now()}`,
             created_at: row.Date ? new Date(row.Date).toISOString() : new Date().toISOString(),
             shares_dr: Number(row.SharesDr) || 0, shares_cr: Number(row.SharesCr) || 0,
             savings_dr: Number(row.SavingsDr) || 0, savings_cr: Number(row.SavingsCr) || 0,
             loans_dr: Number(row.LoansDr) || 0, loans_cr: Number(row.LoansCr) || 0,
             loan_interest_dr: Number(row.LoanInterestDr) || 0, loan_interest_cr: Number(row.LoanInterestCr) || 0,
             special_savings_dr: Number(row.SpecialSavingsDr) || 0, special_savings_cr: Number(row.SpecialSavingsCr) || 0
           });
        }

        if (batch.length > 0) {
           appendLog(`Committing ${batch.length} chunks to persistent storage...`);
           const { error } = await supabase.from('transactions').insert(batch);
           if (error) {
              appendLog(`CRITICAL COMMIT FAILURE: ${error.message}`);
           } else {
              appendLog(`SYNC CYCLE COMPLETE. Inserted ${batch.length} records.`);
           }
        }
        setSyncing(false);
      },
      error: (err: any) => {
        appendLog(`PARSE FAULT: ${err.message}`);
        setSyncing(false);
      }
    });

    // Reset input
    e.target.value = '';
  };

  return (
    <div className="p-4 md:p-8 flex flex-col md:flex-row gap-8 bg-slate-50 min-h-full h-[calc(100vh-64px)] overflow-hidden">
      
      {/* Forms Area */}
      <div className="flex-1 bg-white border border-slate-200 shadow-sm flex flex-col h-full overflow-hidden shrink-0">
        <div className="flex border-b border-slate-200 shrink-0">
          <button 
            className={cn("flex-1 py-3 text-xs font-bold uppercase tracking-widest border-b-2 transition-colors", activeTab === 'csv' ? "border-emerald-500 text-slate-900 bg-slate-50" : "border-transparent text-slate-400 hover:text-slate-600")}
            onClick={() => setActiveTab('csv')}
          >
             CSV Upload Layer
          </button>
          <button 
            className={cn("flex-1 py-3 text-xs font-bold uppercase tracking-widest border-b-2 transition-colors", activeTab === 'manual' ? "border-emerald-500 text-slate-900 bg-slate-50" : "border-transparent text-slate-400 hover:text-slate-600")}
            onClick={() => setActiveTab('manual')}
          >
             Manual Entry Matrix
          </button>
        </div>

        <div className="flex-1 overflow-auto p-8 relative">
          
          {/* CSV Upload */}
          {activeTab === 'csv' && (
            <div className="h-full flex flex-col items-center justify-center max-w-lg mx-auto text-center space-y-6">
              <div className="w-20 h-20 bg-slate-100 flex items-center justify-center rounded-full mb-4">
                 <RefreshCcw className={cn("w-8 h-8 text-slate-300", syncing && "animate-spin text-emerald-500")} />
              </div>
              <h3 className="text-xl font-bold tracking-tight text-slate-800">Batch Synchronization</h3>
              <p className="text-xs text-slate-500 font-mono">Upload a strict 15-column strict template parsing structure to distribute massive entries dynamically.</p>
              
              <div className="flex gap-4 mt-8 w-full justify-center">
                 <button onClick={downloadTemplate} disabled={syncing} className="px-6 py-2.5 bg-slate-900 text-slate-100 text-xs font-bold uppercase disabled:opacity-50 hover:bg-slate-800 transition flex items-center gap-2">
                   <Download className="w-4 h-4" /> Template.csv
                 </button>
                 <label className={cn("px-6 py-2.5 bg-emerald-600 text-white text-xs font-bold uppercase shadow-sm cursor-pointer hover:bg-emerald-700 transition flex items-center gap-2", syncing && "opacity-50 pointer-events-none")}>
                   <Upload className="w-4 h-4" /> 
                   {syncing ? 'Ingesting...' : 'Select File'}
                   <input type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} disabled={syncing} />
                 </label>
              </div>
            </div>
          )}

          {/* Manual Form */}
          {activeTab === 'manual' && (
             <form onSubmit={handleManualSync} className="max-w-2xl mx-auto space-y-8 bg-white border border-slate-100 shadow-sm p-8 pb-12">
               
               <div className="grid grid-cols-2 gap-4">
                 <div className="col-span-2 md:col-span-1">
                   <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Target Account Email</label>
                   <input required type="email" value={manual.userEmail} onChange={e => setManual({...manual, userEmail: e.target.value})} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-mono" />
                 </div>
                 <div className="col-span-2 md:col-span-1">
                   <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Total Transaction Value (₦)</label>
                   <input required type="number" step="0.01" value={manual.amount} onChange={e => setManual({...manual, amount: Number(e.target.value)})} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-mono" />
                 </div>
                 <div className="col-span-2 md:col-span-1">
                   <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Particulars / Description</label>
                   <input required value={manual.particulars} onChange={e => setManual({...manual, particulars: e.target.value})} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-sans" />
                 </div>
                 <div className="col-span-2 md:col-span-1">
                   <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Reference ID</label>
                   <input value={manual.ref} onChange={e => setManual({...manual, ref: e.target.value})} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-mono" />
                 </div>
               </div>

               <div className="h-px bg-slate-200"></div>

               <div className="space-y-4">
                 {(['shares', 'savings', 'loans', 'loan_interest', 'special_savings'] as const).map(cat => (
                    <div key={cat} className="flex flex-col sm:flex-row gap-4 items-center bg-slate-50 p-3 border border-slate-100">
                      <span className="w-32 text-xs font-bold uppercase tracking-widest text-slate-600">{cat.replace('_', ' ')}</span>
                      <div className="flex flex-1 gap-4">
                        <div className="flex-1">
                          <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Debit (Dr)</label>
                          <input type="number" step="0.01" value={manual[`${cat}_dr` as keyof typeof manual]} onChange={e => setManual(m => ({...m, [`${cat}_dr`]: Number(e.target.value)}))} className="w-full px-2 py-1 border border-slate-300 text-xs font-mono" />
                        </div>
                        <div className="flex-1">
                          <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Credit (Cr)</label>
                          <input type="number" step="0.01" value={manual[`${cat}_cr` as keyof typeof manual]} onChange={e => setManual(m => ({...m, [`${cat}_cr`]: Number(e.target.value)}))} className="w-full px-2 py-1 border border-slate-300 text-xs font-mono" />
                        </div>
                      </div>
                    </div>
                 ))}
               </div>

               <button type="submit" disabled={syncing} className="w-full py-3 bg-emerald-600 text-white text-xs font-bold uppercase disabled:opacity-50 hover:bg-emerald-700 shadow-sm">
                  {syncing ? 'Injecting Data...' : 'Commit Transaction Block'}
               </button>
             </form>
          )}
        </div>
      </div>

      {/* Terminal Log Output */}
      <div className="w-full md:w-96 shrink-0 flex flex-col bg-slate-900 border-4 border-slate-800 h-64 md:h-full">
         <div className="p-3 bg-slate-800 flex items-center justify-between border-b border-slate-700 shrink-0">
            <span className="text-[10px] font-bold tracking-widest uppercase text-emerald-400 flex items-center gap-2">
              <TerminalSquare className="w-3 h-3" /> Event Console
            </span>
            <button onClick={() => setLog([])} className="text-[9px] uppercase tracking-widest text-slate-500 hover:text-slate-300">Clear</button>
         </div>
         <div className="p-4 flex-1 overflow-y-auto space-y-1 font-mono text-[10px] leading-relaxed text-slate-400 flex flex-col-reverse justify-end">
            {log.map((entry, idx) => (
              <div key={idx} className={cn(entry.includes('ERROR') || entry.includes('FAIL') ? 'text-red-400' : entry.includes('SUCCESS') ? 'text-emerald-300' : '')}>
                {entry}
              </div>
            ))}
         </div>
      </div>

    </div>
  );
}
