import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, Plus, Trash2, KeyRound } from 'lucide-react';
import { cn } from '../lib/utils';

export default function ManageUsers() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [preRegistered, setPreRegistered] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Form State
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'standard'|'admin'>('standard');
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [uRes, prRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('pre_registered').select('*')
      ]);

      if (uRes.error) throw uRes.error;
      if (prRes.error && prRes.error.code !== '42P01') throw prRes.error;

      setUsers(uRes.data || []);
      setPreRegistered(prRes.data || []);
    } catch (err: any) {
      if (err.code === '42P01') {
         setErrorMsg('Database schemas missing. See Supabase Requirements config.');
      } else {
         setErrorMsg(err.message || 'Error fetching users');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handlePreRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      const { error } = await supabase.from('pre_registered').insert({
        email,
        full_name: fullName,
        role
      });
      if (error) throw error;
      
      setEmail('');
      setFullName('');
      setRole('standard');
      fetchUsers();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error pre-registering user. Schema may not exist.');
    } finally {
      setSubmitting(false);
    }
  };

  const updateRole = async (userId: string, newRole: string) => {
    try {
      const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', userId);
      if (error) throw error;
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const deletePreReg = async (userEmail: string) => {
    try {
      const { error } = await supabase.from('pre_registered').delete().eq('email', userEmail);
      if (error) throw error;
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="p-4 md:p-8 flex flex-col md:flex-row gap-8 bg-slate-50 min-h-full">
       <div className="w-full md:w-80 shrink-0">
          <div className="bg-white border text-slate-900 border-slate-200 shadow-sm">
            <div className="p-4 border-b border-slate-200 bg-slate-900 text-white">
              <h3 className="text-sm font-bold uppercase tracking-widest flex items-center gap-2">
                 <KeyRound className="w-4 h-4 text-emerald-400" />
                 Pre-Register User
              </h3>
            </div>
            <div className="p-6">
              <form onSubmit={handlePreRegister} className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Full Name</label>
                  <input required value={fullName} onChange={e => setFullName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-sans" placeholder="Sarah Okojie" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Email</label>
                  <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-mono" placeholder="s.okojie@domain.com" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Authorization Role</label>
                  <select value={role} onChange={e => setRole(e.target.value as 'standard'|'admin')} className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 font-sans cursor-pointer bg-white">
                    <option value="standard">Standard Member</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
                {errorMsg && <p className="text-xs text-red-500 mt-2 font-mono">{errorMsg}</p>}
                <button type="submit" disabled={submitting} className="mt-4 w-full py-2 bg-emerald-600 text-white text-xs font-bold uppercase hover:bg-emerald-700 transition flex justify-center items-center gap-2 disabled:opacity-50 shadow-sm pt-2.5">
                  <Plus className="w-4 h-4" /> Add User
                </button>
              </form>
            </div>
          </div>
       </div>

       <div className="flex-1 overflow-hidden flex flex-col bg-white border border-slate-200 shadow-sm">
           <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="text-sm font-bold uppercase tracking-widest text-slate-800">Directory Access Log</h3>
           </div>
           
           <div className="flex-1 overflow-auto">
             <table className="w-full text-left border-collapse min-w-[700px]">
                <thead className="bg-slate-100 sticky top-0 border-b border-slate-200">
                  <tr className="text-[10px] uppercase tracking-widest text-slate-500">
                    <th className="px-4 py-3 border-r border-slate-200">User Identity</th>
                    <th className="px-4 py-3 border-r border-slate-200 text-center w-32">Sys Role</th>
                    <th className="px-4 py-3 border-r border-slate-200 text-center w-32">Status</th>
                    <th className="px-4 py-3 text-center w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="text-xs">
                  {/* Pending Users */}
                  {preRegistered.map(pr => (
                    <tr key={pr.email} className="border-b border-slate-100 hover:bg-emerald-50/30 transition-colors">
                      <td className="px-4 py-3 border-r border-slate-100">
                        <b className="text-slate-800 font-sans">{pr.full_name}</b><br/>
                        <span className="font-mono text-[10px] text-slate-400">{pr.email}</span>
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100 text-center font-mono uppercase text-[10px]">{pr.role}</td>
                      <td className="px-4 py-3 border-r border-slate-100 text-center">
                        <span className="inline-block px-2 py-0.5 bg-amber-100 text-amber-700 font-bold uppercase text-[9px] tracking-widest">Pending Sync</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button onClick={() => deletePreReg(pr.email)} className="text-red-400 hover:text-red-600 transition" title="Revoke Invitation">
                          <Trash2 className="w-4 h-4 mx-auto" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  
                  {/* Active Users */}
                  {users.map(u => (
                    <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 border-r border-slate-100">
                        <b className="text-slate-800 font-sans">{u.full_name}</b><br/>
                        <span className="font-mono text-[10px] text-slate-400">{u.email}</span>
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100 text-center">
                        <select 
                           value={u.role}
                           onChange={(e) => updateRole(u.id, e.target.value)}
                           className="bg-transparent border border-slate-200 text-[10px] uppercase tracking-widest font-bold text-slate-600 px-2 py-1 outline-none focus:border-emerald-500 cursor-pointer text-center"
                        >
                           <option value="standard">Standard</option>
                           <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100 text-center">
                        <span className="inline-block px-2 py-0.5 bg-emerald-100 text-emerald-700 font-bold uppercase text-[9px] tracking-widest">Active</span>
                      </td>
                      <td className="px-4 py-3 text-center text-slate-300">
                        {/* Can't easily delete auth users without Edge function, simulate disable if needed but here we just leave empty */}
                        ---
                      </td>
                    </tr>
                  ))}

                  {loading && (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-xs font-mono uppercase tracking-widest animate-pulse text-slate-400">Loading Records...</td>
                    </tr>
                  )}
                  
                  {!loading && users.length === 0 && preRegistered.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-xs font-mono uppercase tracking-widest text-slate-400">No User Records Available</td>
                    </tr>
                  )}
                </tbody>
             </table>
           </div>
       </div>
    </div>
  );
}
