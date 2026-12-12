import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, ProsePage } from "@/components/layout/Prose";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Terms of use", description: "The terms for using Movie Radar.", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <ProsePage eyebrow="Legal" title="Terms of use" updated="2026-12-12">
      <p>By using Movie Radar you agree to these terms. They should be reviewed by a qualified lawyer before public launch.</p>
      <h2>What Movie Radar is</h2>
      <p>Movie Radar is a discovery and alert service. We do not sell tickets. Booking links take you to the cinema or a booking platform it has authorised, and your purchase is between you and that provider.</p>
      <h2>Availability information</h2>
      <p>We only show ticket availability as verified when it comes from a verified source — an authorised cinema integration, a licensed platform, a verified cinema owner, or a link our team has checked. Information can still change quickly; always confirm on the booking page. Where no live source is connected we say so. See <Link href="/about#availability">how availability works</Link>.</p>
      <h2>Your account</h2>
      <ul>
        <li>Keep your login details secure and give accurate information.</li>
        <li>Don&apos;t misuse the service: no automated scraping, attempts to bypass security, or abuse of other users or cinemas.</li>
        <li>We may suspend accounts that break these terms.</li>
      </ul>
      <h2>Cinema owners</h2>
      <p>Owners and authorised managers must only publish accurate showtimes, availability and official booking links for cinemas assigned to them. Access is granted after manual verification and can be revoked.</p>
      <h2>Movie data</h2>
      <p>Movie information and images are provided by TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <h2>Liability</h2>
      <p>The service is provided as is. To the extent permitted by law, we are not liable for missed bookings, changed showtimes or decisions made by cinemas and booking platforms.</p>
      <h2>Contact</h2>
      <p><ContactLine email={env().CONTACT_EMAIL} /></p>
    </ProsePage>
  );
}
