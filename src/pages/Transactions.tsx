import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Download, FileDown, UploadCloud, FileText, CheckCircle, DatabaseZap } from 'lucide-react';
import { cn, formatNaira, formatShares } from '../lib/utils';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function Transactions() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  
  const [transactions, setTransactions] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  
  // File Upload State
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      // 1. Fetch Transactions (oldest first to calculate running balances)
      let tQuery = supabase.from('transactions').select(`*, profiles(email, full_name)`).order('created_at', { ascending: true });
      if (!isAdmin) tQuery = tQuery.eq('user_id', profile?.id);
      
      const [tRes, rRes] = await Promise.all([
         tQuery,
         isAdmin 
           ? supabase.from('receipts').select('*, profiles(email, full_name)').order('created_at', { ascending: false })
           : Promise.resolve({ data: [] as any[], error: null }) // standard users don't need to see the global receipts queue, they just upload
      ]);

      if (tRes.error) throw tRes.error;
      if (rRes.error && rRes.error.code !== '42P01') throw rRes.error;

      // Group by user to calculate running balances
      const userSeries = new Map<string, any>();
      const processed = (tRes.data || []).map(t => {
         const uid = t.user_id;
         if (!userSeries.has(uid)) {
            userSeries.set(uid, {
               shares: 0, savings: 0, loans: 0, loanInterest: 0, special: 0
            });
         }
         const r = userSeries.get(uid);
         r.shares += Number(t.shares_cr || 0) - Number(t.shares_dr || 0);
         r.savings += Number(t.savings_cr || 0) - Number(t.savings_dr || 0);
         r.loans += Number(t.loans_dr || 0) - Number(t.loans_cr || 0);
         r.loanInterest += Number(t.loan_interest_dr || 0) - Number(t.loan_interest_cr || 0);
         r.special += Number(t.special_savings_cr || 0) - Number(t.special_savings_dr || 0);
         
         return {
            ...t,
            bal_shares: r.shares,
            bal_savings: r.savings,
            bal_loans: r.loans,
            bal_li: r.loanInterest,
            bal_special: r.special,
         };
      });

      // Reverse so newest first
      processed.reverse();
      setTransactions(processed);
      setReceipts(rRes.data || []);
      
    } catch (err: any) {
      if (err.code === '42P01') setErrorMsg('Schema missing. Waiting for database generation.');
      else setErrorMsg(err.message || 'Error fetching records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile) fetchData();
  }, [profile]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !profile) return;
    
    if (file.size > 700 * 1024) {
      alert('File exceeds 700KB limit.');
      return;
    }

    setUploading(true);
    try {
      const fileName = `${profile.id}/${Date.now()}_${file.name}`;
      
      const { data, error: uploadErr } = await supabase.storage
        .from('receipts')
        .upload(fileName, file);

      if (uploadErr) {
        if (uploadErr.message.includes('Bucket not found')) {
           alert('Storage bucket "receipts" is not configured yet. Simulate success for demo.');
        } else {
           throw uploadErr;
        }
      }

      const fileUrl = data?.path || 'simulated-url';
      
      const { error: dbErr } = await supabase.from('receipts').insert({
        user_id: profile.id,
        file_name: file.name,
        file_url: fileUrl,
        status: 'pending'
      });
      
      if (dbErr && dbErr.code !== '42P01') throw dbErr;
      
      setFile(null);
      alert('Receipt submitted successfully.');
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const markSeen = async (id: string) => {
    try {
      const { error } = await supabase.from('receipts').update({ status: 'seen' }).eq('id', id);
      if (error) throw error;
      fetchData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const exportCSV = () => {
    if (!transactions.length) return;
    const header = ['Date', 'Amount', 'Particulars', 'Ref'];
    if (isAdmin) header.push('Email');
    header.push('Shares Dr', 'Shares Cr', 'Shares Bal', 'Savings Dr', 'Savings Cr', 'Savings Bal', 'Loans Dr', 'Loans Cr', 'Loans Bal', 'Sp Savings Dr', 'Sp Savings Cr', 'Sp Savings Bal');
    
    const rows = transactions.map(t => {
       const row = [format(new Date(t.created_at), 'yyyy-MM-dd'), t.amount, t.particulars, t.ref];
       if (isAdmin) row.push(t.profiles?.email);
       row.push(
         t.shares_dr, t.shares_cr, t.bal_shares,
         t.savings_dr, t.savings_cr, t.bal_savings,
         t.loans_dr, t.loans_cr, t.bal_loans,
         t.special_savings_dr, t.special_savings_cr, t.bal_special
       );
       return row.join(',');
    });

    const csvContent = "data:text/csv;charset=utf-8," + header.join(",") + "\\n" + rows.join("\\n");
    const link = document.createElement("a");
    link.href = encodeURI(csvContent);
    link.download = `transactions_${Date.now()}.csv`;
    link.click();
  };

  const exportPDF = () => {
    const doc = new jsPDF('landscape');
    const head = [['Date', 'Particulars', 'Ref', 'Shares Bal', 'Savings Bal', 'Loans Bal']];
    const body = transactions.map(t => [
      format(new Date(t.created_at), 'yyyy-MM-dd'),
      t.particulars,
      t.ref || '-',
      t.bal_shares.toLocaleString(),
      t.bal_savings.toLocaleString(),
      t.bal_loans.toLocaleString()
    ]);

    doc.text('Transactions Ledger', 14, 15);
    autoTable(doc, { head, body, startY: 20 });
    doc.save(`ledger_${Date.now()}.pdf`);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50">
      <div className="p-4 md:p-6 pb-0 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shrink-0">
         <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2">
           <DatabaseZap className="w-4 h-4 text-emerald-500" /> System Ledger
         </h2>
         <div className="flex items-center gap-3 w-full md:w-auto">
            <button onClick={exportCSV} className="flex-1 md:flex-none px-4 py-2 bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 text-[10px] font-bold uppercase transition flex items-center justify-center gap-2 shadow-sm">
               <FileDown className="w-3.5 h-3.5" /> CSV
            </button>
            <button onClick={exportPDF} className="flex-1 md:flex-none px-4 py-2 bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 text-[10px] font-bold uppercase transition flex items-center justify-center gap-2 shadow-sm">
               <Download className="w-3.5 h-3.5" /> PDF
            </button>
         </div>
      </div>

      <div className="flex-1 p-4 md:p-6 overflow-hidden flex flex-col xl:flex-row gap-6">
        
        {/* Ledger Table */}
        <div className="flex-[3] flex flex-col bg-white border border-slate-200 shadow-sm overflow-hidden min-h-[400px]">
           <div className="flex-1 overflow-auto bg-white">
             {loading ? (
                <div className="p-8 text-center text-xs font-mono uppercase tracking-widest animate-pulse text-slate-400">Loading Blocks...</div>
             ) : errorMsg ? (
                <div className="p-8 text-center text-xs font-mono uppercase tracking-widest text-red-400">{errorMsg}</div>
             ) : (
                <table className="w-full text-left border-collapse min-w-[1200px]">
                  <thead className="bg-slate-900 text-white sticky top-0 z-10">
                    <tr>
                      <th className="p-3 text-[10px] uppercase font-bold border-r border-slate-800 w-24">Date</th>
                      {isAdmin && <th className="p-3 text-[10px] uppercase font-bold border-r border-slate-800 w-32">Identity</th>}
                      <th className="p-3 text-[10px] uppercase font-bold border-r border-slate-800">Particulars</th>
                      <th className="p-3 text-[10px] uppercase font-bold border-r border-slate-800 w-20 text-center">Ref</th>
                      <th colSpan={3} className="p-3 text-[10px] uppercase font-bold border-r border-slate-800 text-center">Shares</th>
                      <th colSpan={3} className="p-3 text-[10px] uppercase font-bold border-r border-slate-800 text-center bg-slate-800/50">Savings</th>
                      <th colSpan={3} className="p-3 text-[10px] uppercase font-bold border-r border-slate-800 text-center">Loans</th>
                      <th colSpan={3} className="p-3 text-[10px] uppercase font-bold text-center bg-slate-800/50">Spl. Savings</th>
                    </tr>
                    <tr className="bg-slate-800 text-[9px] uppercase tracking-tighter text-slate-300">
                      <th className="px-3 py-1.5 border-r border-slate-700"></th>
                      {isAdmin && <th className="px-3 py-1.5 border-r border-slate-700"></th>}
                      <th className="px-3 py-1.5 border-r border-slate-700"></th>
                      <th className="px-3 py-1.5 border-r border-slate-700"></th>
                      {/* Shares */}
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right">Dr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right">Cr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right text-emerald-400 bg-emerald-900/30">Bal</th>
                      {/* Savings */}
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right bg-slate-900/30">Dr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right bg-slate-900/30">Cr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right text-emerald-400 bg-emerald-900/30">Bal</th>
                      {/* Loans */}
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right text-red-300 bg-red-900/20">Dr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right">Cr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right text-red-500 bg-red-900/30">Bal</th>
                      {/* Spl Sav */}
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right bg-slate-900/30">Dr</th>
                      <th className="px-2 py-1.5 border-r border-slate-700 text-right bg-slate-900/30">Cr</th>
                      <th className="px-2 py-1.5 text-right text-emerald-400 bg-emerald-900/30">Bal</th>
                    </tr>
                  </thead>
                  <tbody className="text-[11px] font-mono">
                    {transactions.map(t => (
                      <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors whitespace-nowrap">
                        <td className="px-3 py-3 border-r border-slate-100 text-slate-500">{format(new Date(t.created_at), 'dd-MM-yyyy HH:mm')}</td>
                        {isAdmin && <td className="px-3 py-3 border-r border-slate-100 text-slate-800 font-bold truncate max-w-[120px]">{t.profiles?.email.split('@')[0]}</td>}
                        <td className="px-3 py-3 border-r border-slate-100 font-sans text-slate-700 truncate max-w-[200px]" title={t.particulars}>{t.particulars}</td>
                        <td className="px-3 py-3 border-r border-slate-100 text-center text-slate-400">{t.ref || '-'}</td>
                        
                        {/* Shares */}
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-red-400/80">{Number(t.shares_dr) ? t.shares_dr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-emerald-600/80">{Number(t.shares_cr) ? t.shares_cr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-200 text-right font-bold text-slate-800 bg-emerald-50/10">{t.bal_shares.toLocaleString()}</td>

                        {/* Savings */}
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-red-400/80 bg-slate-50">{Number(t.savings_dr) ? t.savings_dr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-emerald-600/80 bg-slate-50">{Number(t.savings_cr) ? t.savings_cr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-200 text-right font-bold text-emerald-600 bg-emerald-50/30">{t.bal_savings.toLocaleString()}</td>

                        {/* Loans */}
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-red-500 bg-red-50/10">{Number(t.loans_dr) ? t.loans_dr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-slate-500">{Number(t.loans_cr) ? t.loans_cr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-200 text-right font-bold text-red-600 bg-red-50/30">{t.bal_loans.toLocaleString()}</td>

                        {/* Special Savings */}
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-red-400/80 bg-slate-50">{Number(t.special_savings_dr) ? t.special_savings_dr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-100 text-right text-emerald-600/80 bg-slate-50">{Number(t.special_savings_cr) ? t.special_savings_cr.toLocaleString() : ''}</td>
                        <td className="px-2 py-3 border-r border-slate-100 text-right font-bold text-emerald-600 bg-emerald-50/20">{t.bal_special.toLocaleString()}</td>
                      </tr>
                    ))}
                    {!loading && transactions.length === 0 && (
                      <tr><td colSpan={100} className="p-8 text-center text-xs text-slate-400 uppercase tracking-widest">No entries found</td></tr>
                    )}
                  </tbody>
                </table>
             )}
           </div>
        </div>

        {/* Sidebar Context panel (Receipts) */}
        <div className="flex-[1] flex flex-col gap-6 w-full xl:max-w-sm shrink-0">
           
           {!isAdmin && (
             <div className="bg-slate-900 border-4 border-slate-800 p-6 text-white text-sm shadow-xl">
               <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2 border-b border-slate-700 pb-2">Submit Payment Receipt</h3>
               <p className="text-[10px] text-slate-400 font-mono mb-6">Upload PDF evidence for manual ledger reconciliation. Max object size: 700KB.</p>
               
               <form onSubmit={handleUpload} className="space-y-4">
                 <label className="block border-2 border-dashed border-slate-700 hover:border-emerald-500 transition-colors p-6 flex flex-col items-center justify-center cursor-pointer group bg-slate-800/50">
                    <FileText className="w-8 h-8 text-slate-500 mb-2 group-hover:text-emerald-400 transition-colors" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 group-hover:text-white">
                      {file ? file.name : 'Select PDF File'}
                    </span>
                    <input type="file" accept=".pdf,image/*" className="hidden" onChange={e => setFile(e.target.files?.[0] || null)} />
                 </label>
                 
                 <button type="submit" disabled={uploading || !file} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-bold uppercase flex items-center justify-center gap-2 transition-colors">
                    <UploadCloud className="w-4 h-4" /> {uploading ? 'Transmitting...' : 'Upload Payload'}
                 </button>
               </form>
             </div>
           )}

           {isAdmin && (
             <div className="bg-white border border-slate-200 shadow-sm flex flex-col flex-1 overflow-hidden min-h-[300px]">
               <div className="p-4 bg-slate-100 border-b border-slate-200">
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-800">Pending Receipts Review</h3>
               </div>
               <div className="flex-1 overflow-auto p-4 space-y-3">
                  {receipts.filter(r => r.status === 'pending').map(r => (
                    <div key={r.id} className="p-3 border border-amber-200 bg-amber-50 flex items-center justify-between shadow-sm">
                      <div className="flex items-center gap-3 min-w-0">
                         <div className="w-8 h-8 bg-amber-100 rounded-sm flex justify-center items-center shrink-0">
                            <FileText className="w-4 h-4 text-amber-600" />
                         </div>
                         <div className="min-w-0">
                            <p className="text-[10px] font-bold text-slate-800 truncate">{r.file_name}</p>
                            <p className="text-[9px] text-slate-500 font-mono truncate">{r.profiles?.email}</p>
                         </div>
                      </div>
                      <button onClick={() => markSeen(r.id)} className="w-7 h-7 bg-white border border-amber-300 text-amber-600 flex items-center justify-center hover:bg-emerald-50 hover:border-emerald-500 hover:text-emerald-600 transition shrink-0 ml-2" title="Mark as Seen">
                        <CheckCircle className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {receipts.filter(r => r.status === 'pending').length === 0 && (
                     <div className="h-full flex items-center justify-center">
                        <span className="text-[10px] uppercase tracking-widest font-mono text-slate-400">Queue is empty</span>
                     </div>
                  )}
               </div>
             </div>
           )}

        </div>
      </div>
    </div>
  );
}
