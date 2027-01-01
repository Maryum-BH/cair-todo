# CAIR To-do

A task dashboard for the Centre for Artificial Intelligence & Robotics (CAIR), built to run fullscreen on an Android device.

**Live app:** https://cair-todo-v1.vercel.app  
**Admin page:** https://cair-todo-v1.vercel.app/admin

## Features

- Active tasks sorted by earliest deadline, with a live countdown to the second
- Green while time remains; red with a negative count when overdue
- Guests can view without logging in
- Admins (`/admin`) can add, edit, complete, reopen and delete tasks
- Every deadline change is recorded
- Admin login by username or email, with password reset
- Live updates across devices

## Tech stack

React, Vite, Tailwind CSS, Supabase (database, login, realtime) and Vercel.

## Run locally

Requires Node.js 24 LTS and a Supabase project.

```bash
npm install
npm run dev
```

Create `.env.local` in the project folder:

```
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Never commit this file or use the secret (`service_role`) key.

## Database setup

In the Supabase SQL Editor, run `setup.sql`, then:

```sql
alter table admins add column username text unique
  check (username = lower(username) and username not like '%@%');

alter table admins drop constraint admins_user_id_fkey,
  add foreign key (user_id) references auth.users on delete cascade;

create function email_for_username(name text) returns text
language sql security definer set search_path = '' as $$
  select u.email::text from public.admins a
  join auth.users u on u.id = a.user_id
  where a.username = lower(trim(name))
$$;
```

Turn off new user sign-ups in the Authentication settings.

## Managing admins

Add a user under **Authentication → Users**, then:

```sql
insert into admins (user_id, username) values ('USER-ID', 'username');
```

Remove an admin:

```sql
delete from admins where username = 'username';
```

## Deployment

1. Import the GitHub repository into Vercel.
2. Add the two environment variables above.
3. Deploy. Later pushes to `main` redeploy automatically.
4. In Supabase, under **Authentication → URL Configuration**, set the Site URL to the Vercel address and add `<address>/admin` to the Redirect URLs.

## Android setup

Open the site in Chrome, choose **Add to Home screen → Install**, and launch it from the icon. Keep the screen awake in the device settings, and use screen pinning to lock it to the app.

## Notes

- Username login looks up the email publicly, so anyone who guesses a username can see that email.
- Countdowns use the device clock, so keep automatic date and time on.
- Reliable password reset emails need a custom SMTP service in Supabase.
