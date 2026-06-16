-- 1. Core Tables Schema (Create Tables First)

-- 1A. Pre-registered
CREATE TABLE IF NOT EXISTS public.pre_registered (
  email TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'standard' CHECK (role IN ('standard', 'admin'))
);

-- 1B. Profiles Active Users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'standard' CHECK (role IN ('standard', 'admin')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 1C. Transactions Ledger
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  particulars TEXT NOT NULL,
  ref TEXT,
  
  shares_dr NUMERIC DEFAULT 0,
  shares_cr NUMERIC DEFAULT 0,
  
  savings_dr NUMERIC DEFAULT 0,
  savings_cr NUMERIC DEFAULT 0,
  
  loans_dr NUMERIC DEFAULT 0,
  loans_cr NUMERIC DEFAULT 0,
  
  loan_interest_dr NUMERIC DEFAULT 0,
  loan_interest_cr NUMERIC DEFAULT 0,
  
  special_savings_dr NUMERIC DEFAULT 0,
  special_savings_cr NUMERIC DEFAULT 0,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 1D. Uploaded Receipts
CREATE TABLE IF NOT EXISTS public.receipts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'seen')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Row Level Security & Policies

CREATE OR REPLACE FUNCTION public.check_is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

ALTER TABLE public.pre_registered ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;

-- Pre_registered Policy
DROP POLICY IF EXISTS "Admins have full access to pre_registered" ON public.pre_registered;
CREATE POLICY "Admins have full access to pre_registered" ON public.pre_registered 
  FOR ALL USING (public.check_is_admin());

-- Profiles Policies
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR ALL USING (public.check_is_admin());

-- Transactions Policies
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Admins can manage all transactions" ON public.transactions;
CREATE POLICY "Users can view own transactions" ON public.transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage all transactions" ON public.transactions FOR ALL USING (public.check_is_admin());

-- Receipts Policies
DROP POLICY IF EXISTS "Users can insert and view own receipts" ON public.receipts;
DROP POLICY IF EXISTS "Users can insert own receipts" ON public.receipts;
DROP POLICY IF EXISTS "Admins can view and update all receipts" ON public.receipts;
CREATE POLICY "Users can insert and view own receipts" ON public.receipts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own receipts" ON public.receipts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view and update all receipts" ON public.receipts FOR ALL USING (public.check_is_admin());


-- 3. Auto-Profiles Setup & Root Admin Fallback Trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  pre_reg_record RECORD;
  final_role TEXT;
BEGIN
  -- 1. Enforce Pre-registration rules Check
  SELECT * INTO pre_reg_record FROM public.pre_registered WHERE lower(email) = lower(NEW.email);
  
  -- Root admin fallback mapping (Automatically sets your email as admin)
  IF lower(NEW.email) = 'olatokeoluwole@gmail.com' OR lower(NEW.email) = 'citymakersdiary@gmail.com' THEN
    final_role := 'admin';
  ELSIF pre_reg_record.email IS NOT NULL THEN
    final_role := pre_reg_record.role;
  ELSE
    -- If not pre-registered and not root admin, hard PREVENT sign-up
    RAISE EXCEPTION 'UNAUTHORIZED: Email % is not pre-registered by an Administrator.', NEW.email;
  END IF;

  -- 2. Proceed to insert into profiles
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(pre_reg_record.full_name, NEW.raw_user_meta_data->>'full_name', 'System Admin'),
    final_role
  );
  
  -- 3. Delete from pre_registered to mark as active
  IF pre_reg_record.email IS NOT NULL THEN
    DELETE FROM public.pre_registered WHERE lower(email) = lower(NEW.email);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Bind Trigger to Auth
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 4. Storage Bucket Setup
INSERT INTO storage.buckets (id, name, public) VALUES ('receipts', 'receipts', false) ON CONFLICT DO NOTHING;

-- Storage object policies
DROP POLICY IF EXISTS "Users can upload own receipt files" ON storage.objects;
DROP POLICY IF EXISTS "Users can view own receipt files" ON storage.objects;
DROP POLICY IF EXISTS "Admins have full access to receipt files" ON storage.objects;

CREATE POLICY "Users can upload own receipt files" ON storage.objects FOR INSERT 
  WITH CHECK (bucket_id = 'receipts' AND auth.uid()::text = (string_to_array(name, '/'))[1]);

CREATE POLICY "Users can view own receipt files" ON storage.objects FOR SELECT 
  USING (bucket_id = 'receipts' AND auth.uid()::text = (string_to_array(name, '/'))[1]);

CREATE POLICY "Admins have full access to receipt files" ON storage.objects FOR ALL 
  USING (bucket_id = 'receipts' AND public.check_is_admin());
