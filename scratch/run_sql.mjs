import fs from 'fs';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter(l => l.includes('='))
    .map(l => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
    })
);

const url = env.SUPABASE_URL;
const key = env.SUPABASE_SECRET_KEY;

async function run() {
  const res = await fetch(`${url}/pg/v1/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`,
      'apikey': key
    },
    body: JSON.stringify({
      query: "ALTER TABLE questions ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'sidewalk_surface'; CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category);"
    })
  });
  console.log('Status:', res.status, await res.text());
}
run();
