import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://sdeplaynnairaglexwxw.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_UyI60uyCzxUSq-9YEz9v4Q_VKzXjMpT';

// Removing typical /rest/v1/ string if accidentally appended to standard domain URL
const cleanUrl = supabaseUrl.replace(/\/rest\/v1\/?$/, '');

export const supabase = createClient(cleanUrl, supabaseKey);

export type UserRole = 'admin' | 'standard';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  amount: number;
  particulars: string;
  ref: string;
  shares_dr: number;
  shares_cr: number;
  savings_dr: number;
  savings_cr: number;
  loans_dr: number;
  loans_cr: number;
  loan_interest_dr: number;
  loan_interest_cr: number;
  special_savings_dr: number;
  special_savings_cr: number;
  created_at: string;
  // Relationship
  profiles?: Profile;
}

export interface Receipt {
  id: string;
  user_id: string;
  file_url: string;
  file_name: string;
  status: 'pending' | 'seen';
  created_at: string;
  profiles?: Profile;
}
