import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url,
  SUPABASE_SECRET_KEY: secret, SUPERADMIN_RECOVERY_EMAIL: email,
  SUPERADMIN_INITIAL_PASSWORD: password, SUPERADMIN_USER_ID: existingId,
  SUPERADMIN_APP_ORIGIN: appOrigin } = process.env;

if (process.env.NODE_ENV === "production") throw new Error("Initial development provisioning is disabled in production.");
if (!url || !secret || !email || !password || !appOrigin) throw new Error("Set Supabase, recovery email, initial password and app origin environment variables.");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 16 || password.length > 128 ||
  !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) ||
  !/[^\w\s]/.test(password) || /\s/.test(password)) throw new Error("Invalid recovery email or initial password strength.");
const origin = new URL(appOrigin);
if (origin.protocol !== "https:" && !(origin.protocol === "http:" && origin.hostname === "localhost")) throw new Error("Use an HTTPS app origin or localhost.");

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
let accountId = existingId;
if (accountId) {
  const { data, error } = await admin.auth.admin.getUserById(accountId);
  if (error || !data.user || data.user.email?.toLowerCase() !== email.toLowerCase()) {
    throw new Error("Configured Super Admin account does not match the recovery email.");
  }
  if (data.user.email_confirmed_at) {
    console.log("The configured Super Admin email is already verified.");
    process.exit(0);
  }
} else {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    if (data.users.some((user) => user.email?.toLowerCase() === email.toLowerCase())) throw new Error("That email already has a Supabase Auth account. Review it before provisioning.");
    if (data.users.length < 100) break;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: false,
    app_metadata: { superadmin_password_upgraded: true },
  });
  if (error || !data.user) throw error ?? new Error("Could not create the Super Admin account.");
  accountId = data.user.id;
  console.log(`Created unverified Super Admin account ${accountId}. Save this as SUPERADMIN_USER_ID in local configuration.`);
}

const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
  redirectTo: `${origin.origin}/superadmin/login`,
});
if (error?.code === "over_email_send_rate_limit") {
  console.error("Supabase email rate limit is active. No invite was sent; retry after the allowance resets.");
  process.exit(1);
}
if (error || !data.user) throw error ?? new Error("Invite could not be sent. Keep the account ID and retry later.");
if (data.user.id !== accountId) throw new Error("Invite targeted an unexpected account. Review Auth users before continuing.");
console.log(`Invite sent for account ${accountId}. Verify the newest email link before signing in.`);
