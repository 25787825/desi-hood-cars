-- ============================================================================
-- Desi Hood Cars by AHMAD RAZA - Manual Supabase PostgreSQL Schema
-- Run this script once in your Supabase Dashboard -> SQL Editor
-- Project URL: https://rktpglykpwxydaqrurom.supabase.co
-- ============================================================================

-- 1. DEALERS TABLE
CREATE TABLE IF NOT EXISTS public.dealers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT DEFAULT '',
  email TEXT DEFAULT '',
  password_hash TEXT DEFAULT '',
  reset_token_hash TEXT DEFAULT '',
  reset_token_expires TIMESTAMPTZ,
  phone TEXT DEFAULT '',
  whatsapp TEXT DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'US',
  address TEXT DEFAULT '',
  license TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  description TEXT DEFAULT '',
  rating NUMERIC(3,2) NOT NULL DEFAULT 5.0,
  reviews_count INTEGER NOT NULL DEFAULT 1,
  verified BOOLEAN NOT NULL DEFAULT true,
  banned BOOLEAN NOT NULL DEFAULT false,
  ban_reason TEXT DEFAULT '',
  banned_at TIMESTAMPTZ,
  total_cars_sold INTEGER NOT NULL DEFAULT 0,
  total_sales_volume NUMERIC NOT NULL DEFAULT 0,
  member_since TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. DEALER REQUESTS BOX (Pending -> Approved / Rejected by Owner)
CREATE TABLE IF NOT EXISTS public.dealer_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT DEFAULT '',
  country_name TEXT DEFAULT '',
  city TEXT NOT NULL,
  location TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'US',
  address TEXT NOT NULL,
  license TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note TEXT DEFAULT '',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);

-- 3. VEHICLES / CARS INVENTORY TABLE
CREATE TABLE IF NOT EXISTS public.cars (
  id TEXT PRIMARY KEY,
  dealer_id TEXT REFERENCES public.dealers(id) ON DELETE CASCADE,
  country TEXT NOT NULL DEFAULT 'US',
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER NOT NULL,
  price NUMERIC NOT NULL,
  mileage INTEGER NOT NULL DEFAULT 0,
  body_style TEXT NOT NULL DEFAULT 'Sedan',
  fuel_type TEXT NOT NULL DEFAULT 'Petrol',
  transmission TEXT NOT NULL DEFAULT 'Automatic',
  condition TEXT NOT NULL DEFAULT 'Used',
  horsepower INTEGER,
  vin TEXT DEFAULT '',
  image TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  location TEXT DEFAULT '',
  description TEXT DEFAULT '',
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'sold')),
  sold_date TEXT,
  featured BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. BUYER ACCOUNTS TABLE
CREATE TABLE IF NOT EXISTS public.buyer_profiles (
  id TEXT PRIMARY KEY,
  auth_user_id UUID,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  dob TEXT DEFAULT '',
  id_number TEXT DEFAULT '',
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT DEFAULT '',
  address TEXT NOT NULL,
  preferred_currency TEXT NOT NULL DEFAULT 'USD',
  budget_range TEXT DEFAULT '',
  preferred_vehicle_type TEXT DEFAULT '',
  payment_method TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  verified_buyer BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. SPARE PARTS MARKETPLACE CATALOG TABLE
CREATE TABLE IF NOT EXISTS public.spare_parts (
  id TEXT PRIMARY KEY,
  seller_id TEXT DEFAULT '',
  seller_name TEXT DEFAULT '',
  seller_phone TEXT DEFAULT '',
  seller_whatsapp TEXT DEFAULT '',
  verified_seller BOOLEAN NOT NULL DEFAULT false,
  vehicle_type TEXT DEFAULT 'Car & SUV',
  make TEXT DEFAULT '',
  model TEXT DEFAULT '',
  year_from INT DEFAULT 2005,
  year_to INT DEFAULT 2026,
  condition TEXT DEFAULT 'Genuine OEM',
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  part_number TEXT DEFAULT '',
  compatibility TEXT DEFAULT '',
  price NUMERIC NOT NULL,
  country TEXT NOT NULL DEFAULT 'US',
  city TEXT DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 1,
  image TEXT DEFAULT '',
  images JSONB DEFAULT '[]'::jsonb,
  description TEXT DEFAULT '',
  warranty TEXT DEFAULT '1 Year Genuine Warranty',
  return_policy TEXT DEFAULT '7-Day Escrow Protected Return',
  moderation_status TEXT NOT NULL DEFAULT 'approved',
  featured BOOLEAN NOT NULL DEFAULT false,
  rating NUMERIC NOT NULL DEFAULT 5.0,
  reviews_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5B. VERIFIED SPARE PARTS SELLERS TABLE (STRICT BUSINESS & CNIC VERIFICATION)
CREATE TABLE IF NOT EXISTS public.parts_sellers (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  business_type TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  whatsapp TEXT DEFAULT '',
  otp_verified BOOLEAN NOT NULL DEFAULT false,
  cnic_or_reg_number TEXT NOT NULL,
  authorization_ref TEXT DEFAULT '',
  country TEXT NOT NULL DEFAULT 'PK',
  city TEXT NOT NULL,
  shop_address TEXT NOT NULL,
  shop_photo TEXT DEFAULT '',
  verification_doc_photo TEXT DEFAULT '',
  authorization_doc_photo TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  official_badge BOOLEAN NOT NULL DEFAULT false,
  rejection_reason TEXT DEFAULT '',
  rating NUMERIC NOT NULL DEFAULT 5.0,
  reviews_count INT NOT NULL DEFAULT 0,
  completed_orders INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);

-- 5C. SPARE PARTS ORDERS & ESCROW TABLE
CREATE TABLE IF NOT EXISTS public.part_orders (
  id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  seller_name TEXT DEFAULT '',
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'USD',
  payment_method TEXT NOT NULL,
  escrow_status TEXT NOT NULL DEFAULT 'Held in Escrow',
  order_status TEXT NOT NULL DEFAULT 'Pending Payment / Escrow Hold',
  refund_reason TEXT DEFAULT '',
  cancellation_reason TEXT DEFAULT '',
  buyer_confirmed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5D. SPARE PARTS FRAUD REPORTS & CUSTOMER PROTECTION TABLE
CREATE TABLE IF NOT EXISTS public.part_reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_name TEXT DEFAULT '',
  seller_id TEXT DEFAULT '',
  reporter_name TEXT NOT NULL,
  reporter_email TEXT DEFAULT '',
  reason TEXT NOT NULL,
  details TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5E. SPARE PARTS BUYER REVIEWS TABLE
CREATE TABLE IF NOT EXISTS public.part_reviews (
  id TEXT PRIMARY KEY,
  part_id TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  order_id TEXT DEFAULT '',
  buyer_name TEXT NOT NULL,
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. CAR BLOGS TABLE
CREATE TABLE IF NOT EXISTS public.blogs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  author TEXT NOT NULL,
  car_tag TEXT DEFAULT '',
  read_time TEXT DEFAULT '4 min read',
  published_date TEXT DEFAULT '',
  image TEXT DEFAULT '',
  excerpt TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. CUSTOMER INQUIRIES TABLE
CREATE TABLE IF NOT EXISTS public.inquiries (
  id TEXT PRIMARY KEY,
  car_id TEXT,
  dealer_id TEXT REFERENCES public.dealers(id) ON DELETE CASCADE,
  car_name TEXT DEFAULT '',
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Check Availability',
  message TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. SHOWROOM OWNERS PAKISTAN TABLE (ADMIN DIRECTORY)
CREATE TABLE IF NOT EXISTS public.showroom_owners_pk (
  id TEXT PRIMARY KEY,
  showroom_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  city TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Car Showroom',
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  location TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  is_sample BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Performance Indexes & Safe Column Migrations for Existing Databases
ALTER TABLE public.dealers ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT '';
ALTER TABLE public.dealers ADD COLUMN IF NOT EXISTS reset_token_hash TEXT DEFAULT '';
ALTER TABLE public.dealers ADD COLUMN IF NOT EXISTS reset_token_expires TIMESTAMPTZ;
ALTER TABLE public.dealer_requests ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT '';
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_dealers_email ON public.dealers(lower(email));
CREATE INDEX IF NOT EXISTS idx_cars_dealer_id ON public.cars(dealer_id);

-- Public Storage Bucket for Uploaded Car Photos (No base64 / blob URLs)
INSERT INTO storage.buckets (id, name, public)
VALUES ('car-images', 'car-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "public_read_car_images" ON storage.objects;
CREATE POLICY "public_read_car_images" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'car-images');
DROP POLICY IF EXISTS "public_upload_car_images" ON storage.objects;
CREATE POLICY "public_upload_car_images" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'car-images');
DROP POLICY IF EXISTS "public_update_car_images" ON storage.objects;
CREATE POLICY "public_update_car_images" ON storage.objects FOR UPDATE TO anon, authenticated USING (bucket_id = 'car-images');
CREATE INDEX IF NOT EXISTS idx_cars_country_status ON public.cars(country, status);
CREATE INDEX IF NOT EXISTS idx_dealer_requests_status ON public.dealer_requests(status);
CREATE INDEX IF NOT EXISTS idx_inquiries_dealer_id ON public.inquiries(dealer_id);

-- Explicit Data API Grants for Public Client (anon & authenticated)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;

-- Enable Row Level Security on every exposed table
ALTER TABLE public.dealers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dealer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spare_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.showroom_owners_pk ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parts_sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.part_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.part_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.part_reviews ENABLE ROW LEVEL SECURITY;

-- Public Client Policies (using explicit TO anon, authenticated clauses)
CREATE POLICY "public_read_dealers" ON public.dealers FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_dealers" ON public.dealers FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_update_dealers" ON public.dealers FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_delete_dealers" ON public.dealers FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "public_read_requests" ON public.dealer_requests FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_requests" ON public.dealer_requests FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_update_requests" ON public.dealer_requests FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_delete_requests" ON public.dealer_requests FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "public_read_cars" ON public.cars FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_cars" ON public.cars FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_update_cars" ON public.cars FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_delete_cars" ON public.cars FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "public_read_buyers" ON public.buyer_profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_buyers" ON public.buyer_profiles FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_update_buyers" ON public.buyer_profiles FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "public_read_parts" ON public.spare_parts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_parts" ON public.spare_parts FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_update_parts" ON public.spare_parts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_delete_parts" ON public.spare_parts FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "public_all_parts_sellers" ON public.parts_sellers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_all_part_orders" ON public.part_orders FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_all_part_reports" ON public.part_reports FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_all_part_reviews" ON public.part_reviews FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "public_read_blogs" ON public.blogs FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_blogs" ON public.blogs FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_delete_blogs" ON public.blogs FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "public_read_inquiries" ON public.inquiries FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_inquiries" ON public.inquiries FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "public_read_showroom_owners_pk" ON public.showroom_owners_pk FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public_write_showroom_owners_pk" ON public.showroom_owners_pk FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public_update_showroom_owners_pk" ON public.showroom_owners_pk FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "public_delete_showroom_owners_pk" ON public.showroom_owners_pk FOR DELETE TO anon, authenticated USING (true);
