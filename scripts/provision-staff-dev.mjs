import { createClient } from "@supabase/supabase-js";

if (process.env.NODE_ENV === "production") throw new Error("Local test provisioning is disabled in production.");
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!url || !key) throw new Error("Supabase credentials are missing.");
const accounts = [
  { role: "admin", email: process.env.ADMIN_AUTH_EMAIL, password: process.env.ADMIN_INITIAL_PASSWORD, name: "Clinic administrator" },
  { role: "marketing", email: process.env.MARKETING_AUTH_EMAIL, password: process.env.MARKETING_INITIAL_PASSWORD, name: "Marketing" },
];
if (accounts.some(({ email, password }) => !email?.endsWith("@example.com") || !password || password.length < 8)) {
  throw new Error("Development staff accounts require example.com addresses and local passwords.");
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const existing = [];
for (let page = 1; ; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
  if (error) throw error;
  existing.push(...data.users);
  if (data.users.length < 100) break;
}
for (const account of accounts) {
  const match = existing.find((user) => user.email?.toLowerCase() === account.email.toLowerCase());
  if (match) {
    if (match.app_metadata?.staff_role !== account.role) throw new Error(`Existing ${account.role} email has a different role.`);
    console.log(`${account.role}: existing account verified by ID ${match.id}; no password changed.`);
    continue;
  }
  if (existing.some((user) => user.app_metadata?.staff_role === account.role)) throw new Error(`Another ${account.role} account already exists.`);
  const { data, error } = await db.auth.admin.createUser({
    email: account.email, password: account.password, email_confirm: true,
    user_metadata: { full_name: account.name },
    app_metadata: { staff_role: account.role, staff_active: true, staff_password_upgraded: false },
  });
  if (error || !data.user) throw error ?? new Error(`Could not create ${account.role} account.`);
  console.log(`${account.role}: local test account created with ID ${data.user.id}.`);
}
