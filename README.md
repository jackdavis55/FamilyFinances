# Family Finance Manager

A Next.js dashboard for family savings and investments, with GBP, UK tax-year reporting and print layouts.

## Local development

Run `npm install` and `npm run dev`, then open http://localhost:3000. Without Supabase configuration, development mode uses fictional sample records and retains any existing edits in that browser. Before switching to Supabase, use **Settings → Export JSON** from your current browser to capture those edits. Keep that export private. If you already configured Supabase and need to recover browser-only edits, temporarily move `.env.local` out of the project, restart the dev server, and export from the original browser at the same local URL. Restore `.env.local` and restart the dev server before importing into Supabase.

The app also accepts a private copy of `data/family-finance-data.json` through **Settings → Import JSON**. The file is excluded from Git and Vercel uploads, and the application uses a separate fictional seed. If you previously committed a private copy, use a clean deployment repository that excludes any history containing that file.

## Set up your private Supabase workspace

1. In your Supabase project, enable email/password sign-in and disable **Allow new users to sign up** in Auth settings. In **Authentication → Users**, create your user with a password, confirm the email when creating the user, and copy its UUID.
2. In Supabase **SQL Editor**, run the contents of [supabase/setup.sql](supabase/setup.sql) after replacing `YOUR_AUTH_USER_UUID` with your UUID. The script enables row-level security and creates one empty workspace for your user. Re-running it with the same UUID preserves the existing records.
3. Copy `.env.example` to `.env.local`, fill in your project URL and `sb_publishable_…` key, and restart the dev server. Use your Supabase Auth email and password to sign in.
4. Test with fictional records first. Add a sample family member, click **Save changes**, reload, and check that it persists. Sign out and verify the dashboard is replaced by the sign-in form. Verify an unauthenticated Data API request using only the publishable key cannot read or update the table. After verifying access, use **Settings → Import JSON**, click **Save changes**, then reload to verify the import.

Cloud changes stay in the current tab until you click **Save changes**. If another tab or device saved a newer version, export any unsaved work before reloading. The app checks the saved revision to prevent stale tabs from overwriting newer data.

## Deploy to Vercel

1. Create a Vercel project for this app. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its **Production** environment variables before building. These are the two values in `.env.example`.
2. In the Vercel project’s **Security → Deployment Protection**, enable **Vercel Authentication → All Deployments**. Keep project access restricted to your own account.
3. Deploy and test with a signed-out browser. Verify that Vercel gates the production URL and that signing into the app with your Supabase account loads your workspace. Configure Preview with its own test project if you need previews with data.

Use `npm run typecheck` and `npm run build` to verify local changes. Production builds require Supabase configuration to open the dashboard.
