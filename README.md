# Site-Reports

## Supabase setup

1. In the Supabase SQL Editor for the **Site Reports** project, run `supabase\schema.sql`,
   then `supabase\approval.sql`.
2. Add the administrator's lower-case email to `public.site_report_admins` in the SQL
   Editor. The administrator must create an app account with that same email and confirm
   it once; the account is automatically approved.
3. In **Authentication → URL Configuration**, set the Site URL and add this redirect URL:
   `https://mohamed246104.github.io/Site-Reports/`
4. Configure custom SMTP in the Supabase Auth settings before enabling office signups.
   Supabase's default mailer is not suitable for confirming arbitrary employee addresses.
   Keep any SMTP password or API key in Supabase settings only; never commit it.
5. The app uses the project's URL and **publishable** API key in `script.js`. A publishable
   key is intended for browser apps; never put a Supabase secret key in this repository.
6. Employees sign up with email and password and confirm their own email. Their first
   verified sign-in creates a pending approval request. The administrator receives a
   Supabase magic-link email to review it; each employee is approved once, then can sign
   in normally.

The cloud draft contains report text and list items only. Uploaded photos remain in the
current browser session and are not sent to Supabase. Drafts expire after 24 hours and the
database cleanup job deletes expired rows hourly. Approval links are single-use and expire
after 24 hours.

## Android APK

The Android app bundles the report site locally in a WebView. GitHub Actions builds a
debug APK on pushes, pull requests to `main`, or manual workflow runs; download it from
the `site-reports-debug-apk` workflow artifact. The APK is for direct testing and is not
signed for Google Play distribution.

The app supports selecting report photos, device location permission, and Android's
print-to-PDF flow. Internet access is required for account sign-in, email verification,
approval, and cloud drafts. Email links open the public GitHub Pages site; after confirming
an account, reopen the APK and sign in there.