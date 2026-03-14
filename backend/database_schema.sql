-- Create Users table
CREATE TABLE IF NOT EXISTS users (
    user_id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT CHECK (role IN ('admin', 'user')) DEFAULT 'user',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create Books table
CREATE TABLE IF NOT EXISTS books (
    book_id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT,
    uploaded_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
    upload_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create Raw Text table
CREATE TABLE IF NOT EXISTS raw_text (
    book_id UUID REFERENCES books(book_id) ON DELETE CASCADE PRIMARY KEY,
    full_text TEXT NOT NULL
);

-- Create Summaries table
CREATE TABLE IF NOT EXISTS summaries (
    summary_id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    book_id UUID REFERENCES books(book_id) ON DELETE CASCADE,
    summary_text TEXT NOT NULL,
    summary_type TEXT CHECK (summary_type IN ('concise', 'detailed', 'bullets')) DEFAULT 'detailed',
    mindmap TEXT,
    chunks TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Backward-compatible migration for existing databases
ALTER TABLE summaries ADD COLUMN IF NOT EXISTS mindmap TEXT;

-- Enable Row Level Security (RLS) - Optional but recommended
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE books ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_text ENABLE ROW LEVEL SECURITY;
ALTER TABLE summaries ENABLE ROW LEVEL SECURITY;

-- Create policies for public access (since user provided anon key and public info)
-- Note: In production, these should be more restrictive.
CREATE POLICY "Allow public read users" ON users FOR SELECT USING (true);
CREATE POLICY "Allow public read books" ON books FOR SELECT USING (true);
CREATE POLICY "Allow public read raw_text" ON raw_text FOR SELECT USING (true);
CREATE POLICY "Allow public read summaries" ON summaries FOR SELECT USING (true);

-- Allow service role full access (handled by Supabase automatically, but good to mention)
