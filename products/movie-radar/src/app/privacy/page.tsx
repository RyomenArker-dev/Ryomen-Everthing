import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, ProsePage } from "@/components/layout/Prose";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy policy", description: "How Movie Radar collects, uses and protects your data.", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  const email = env().CONTACT_EMAIL;
  return (
    <ProsePage eyebrow="Legal" title="Privacy policy" updated="2026-12-12">
      <p>Movie Radar helps you discover movies and get alerts when verified ticket bookings open. This policy explains what we collect, why, and the choices you have. It is written to support India&apos;s Digital Personal Data Protection Act, 2023; it should be reviewed by a qualified lawyer before public launch.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> email address, display name and password (stored by our authentication provider as a secure hash), or your Google account email if you sign in with Google.</li>
        <li><strong>Movie DNA:</strong> the languages, genres, people, cinemas and interests you choose.</li>
        <li><strong>Activity you create:</strong> your watchlist, followed movies and cinemas, and alert settings.</li>
        <li><strong>WhatsApp (optional):</strong> your mobile number, only if you add and verify it.</li>
        <li><strong>Consent records:</strong> when you opt in or out of each type of message, with a hashed IP address and browser type, so we can prove consent.</li>
        <li><strong>Delivery logs:</strong> which notifications were sent and whether they were delivered, with a masked recipient.</li>
      </ul>
      <p>We do not use advertising trackers or sell personal data.</p>
      <h2>How we use it</h2>
      <ul>
        <li>To run your account and show recommendations based on the Movie DNA you set. Watchlist and follow activity is only used for ranking if you allow it.</li>
        <li>To send the alerts you ask for — booking-open alerts, release reminders and, if you opt in, a weekly digest or news.</li>
        <li>To keep the service secure (rate limiting, abuse prevention, audit logs of administrative actions).</li>
      </ul>
      <h2>Messages</h2>
      <p>We send WhatsApp messages only after you verify your number and agree, and only about movies and cinemas you follow. Reply <strong>STOP</strong> to stop all WhatsApp messages. Every non-essential email has an unsubscribe link, and you can change everything in <Link href="/dashboard/notifications">notification settings</Link>.</p>
      <h2>Service providers</h2>
      <p>Depending on how this service is deployed, data is processed by: Supabase (database and authentication), Vercel (hosting), Resend (email delivery), Meta WhatsApp Business Platform (WhatsApp delivery) and TMDB (movie information — no personal data is sent to TMDB). These providers may process data outside India.</p>
      <h2>Retention and deletion</h2>
      <p>You can delete your account at any time from <Link href="/dashboard/account">Account settings</Link>. This removes your profile, preferences, follows, phone number and consent records. Delivery logs are kept without any link to you for operational auditing.</p>
      <h2>Your rights</h2>
      <p>You can access, correct and delete your data in the app, withdraw consent at any time, and contact us with questions or grievances: <ContactLine email={email} />.</p>
      <h2>Children</h2>
      <p>Movie Radar is not intended for children under 18 without verifiable parental consent.</p>
    </ProsePage>
  );
}
