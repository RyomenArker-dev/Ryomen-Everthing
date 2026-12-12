import type { Metadata } from "next";
import Link from "next/link";
import { ProsePage } from "@/components/layout/Prose";
import { NOT_CONNECTED_MESSAGE, TAGLINE } from "@/lib/constants";

export const metadata: Metadata = { title: "About", description: "How Movie Radar finds movies for you and verifies ticket availability.", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <ProsePage eyebrow="About" title={TAGLINE}>
      <p>Movie Radar is a personalised movie discovery and ticket-alert service, launching in Visakhapatnam, Andhra Pradesh, with Telugu, Hindi, English, Tamil, Malayalam and Kannada films.</p>
      <h2>Your Movie DNA</h2>
      <p>Tell us the languages, genres, actors, directors and cinemas you like. Recommendations explain why they were picked — for example “Because you like Telugu thrillers” — and are based only on what you told us (and, if you allow it, your watchlist).</p>
      <h2 id="availability">How ticket availability works</h2>
      <p>Movie data comes from TMDB, but <strong>TMDB doesn&apos;t tell us whether tickets are on sale</strong>. Availability on Movie Radar comes only from:</p>
      <ul>
        <li>authorised integrations with cinemas,</li>
        <li>licensed booking-platform APIs,</li>
        <li>verified cinema owners updating their own shows, or</li>
        <li>booking links our team has opened and checked.</li>
      </ul>
      <p>We never scrape booking sites and never guess. When no verified source is connected for a cinema we show: <em>“{NOT_CONNECTED_MESSAGE}”</em></p>
      <p>When a verified source reports that bookings have opened for a movie you follow, we send one alert per show on the channels you chose — email, WhatsApp or both.</p>
      <h2>For cinemas</h2>
      <p>Cinema owners and managers can <Link href="/owner">register</Link> to publish showtimes and booking links and reach followers.</p>
      <p className="text-sm">Movie information and images: <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </ProsePage>
  );
}
