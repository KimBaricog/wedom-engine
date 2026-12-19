# Setting up cloud sync (Supabase + Google sign-in)

Without this, Wedom Engine works as before: projects are saved in the browser only. With it, people can
sign in with Google and their projects sync to their account, so they can open them on any computer.

It takes about 15 minutes, once.

## 1. Create a Supabase project

1. Go to <https://supabase.com>, sign in, and click **New project**.
2. Pick a name, a database password (keep it somewhere safe) and the region closest to you. Click **Create**.
3. Wait until the project has finished setting up.

## 2. Create the table and the file storage

1. In the project, open **SQL Editor** and click **New query**.
2. Paste everything from [`schema.sql`](schema.sql) and click **Run**. It should say "Success. No rows returned".

This makes the `projects` table, a private `project-assets` bucket for images and sounds, and the rules
(row level security) that let each user reach only their own projects and files.

## 3. Make a Google sign-in client

1. In Supabase, open **Authentication > Sign In / Providers > Google** and copy the **Callback URL**
   (it looks like `https://abcdefgh.supabase.co/auth/v1/callback`). Leave this page open.
2. Go to the Google Cloud Console: <https://console.cloud.google.com>. Create a project (any name) or pick one.
3. Open **APIs & Services > OAuth consent screen** (also called **Google Auth Platform**) and set it up:
   app name "Wedom Engine", your email as support and developer contact, audience **External**.
   While the app is in **Testing**, only the Google accounts you add as **test users** can sign in.
   Publish it when other people should be able to sign in.
4. Open **APIs & Services > Credentials > Create credentials > OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins**: `http://localhost:5173` (and later your real site, e.g. `https://my-site.com`)
   - **Authorized redirect URIs**: the Supabase **Callback URL** from step 1
   - Click **Create** and copy the **Client ID** and **Client secret**.

## 4. Turn on Google in Supabase

1. Back on the Supabase **Google** provider page: switch it **on**, paste the **Client ID** and
   **Client secret**, and click **Save**.
2. Open **Authentication > URL Configuration**:
   - **Site URL**: `http://localhost:5173` (change it to your real site when you publish)
   - **Redirect URLs**: add both `http://localhost:5173` and `http://localhost:5173/**` (and later the same two for
     your real site, e.g. `https://my-site.com` and `https://my-site.com/**`). After signing in, Google comes back to
     the site's address with no path, so the first one is needed.

## 5. Connect the editor

1. In Supabase, open **Project Settings > API Keys** (or **Data API**). Copy the **Project URL** and the
   **publishable** key (older projects call it the **anon public** key).
   Never use the **secret** / **service_role** key here: it would be visible to everyone using the site.
2. In the `Wedom-engine` folder, copy `.env.example` to `.env.local` and fill in both values:

   ```
   VITE_SUPABASE_URL=https://abcdefgh.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

3. Restart the dev server (`npm run dev`). Vite only reads `.env.local` when it starts.

## 6. Try it

1. Open the editor. The main menu shows **Sign in with Google**.
2. Sign in. You come back to the menu, signed in, and your projects start uploading
   (a cloud with a tick on a project card means it is synced).
3. In Supabase, **Table Editor > projects** shows a row per project, and **Storage > project-assets** shows the images and sounds.
4. Open the site in another browser, sign in with the same account: the projects download there.

## How syncing works

- Projects are always saved in the browser first, instantly, so the editor also works offline.
- A few seconds after you stop editing, and when you go back to the menu, changes are uploaded.
- Projects changed on another computer are downloaded when you open the menu (or click **Sync now**).
- If the same project was changed on two computers before syncing, **both versions are kept**:
  the newer keeps its name, the other is saved as a copy named "(this computer)" or "(other computer)".
- Deleting a synced project deletes it from the account and from every computer at their next sync.
- Projects made before signing in are added to the account at the first sign-in.
- After signing out, projects in the account are hidden on that computer until someone signs in with it again.

## Limits of the free Supabase plan

- 500 MB database (scenes are small), 1 GB file storage (images and sounds), 50 MB per file.
- Free projects pause after a week without use; open the Supabase dashboard to wake them up.

## If something goes wrong

| What you see | Fix |
| --- | --- |
| "Cloud sync is off" on the menu | `.env.local` is missing or the dev server was not restarted after making it. |
| Google says `redirect_uri_mismatch` | The Supabase Callback URL must be in the Google client's **Authorized redirect URIs**, exactly. |
| "Unsupported provider: provider is not enabled" | Google is not switched on (step 4.1). |
| After signing in you land on the wrong page | Add your address to Supabase **Redirect URLs** (step 4.2). |
| "Access blocked: app has not completed verification" | Add the Google account as a **test user**, or publish the consent screen. |
| Sync failed: "new row violates row-level security policy" or "Bucket not found" | Run `schema.sql` (step 2). |
