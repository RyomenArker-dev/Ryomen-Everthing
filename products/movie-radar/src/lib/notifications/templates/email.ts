/**
 * Responsive HTML email templates (table layout + inline styles for client
 * compatibility). Every dynamic value is HTML-escaped.
 */
import { escapeHtml } from "@/lib/security/sanitize";
import { tmdbImage } from "@/lib/images";
import type {
  AccountNoticePayload, BookingOpenPayload, CampaignPayload, DigestPayload, ReleaseReminderPayload, RenderedEmail, WelcomePayload,
} from "./types";

const GOLD = "#E8B04B";
const INK = "#0B0B0F";
const CARD = "#16161D";
const TEXT = "#ECEAE4";
const MUTED = "#A8A49A";

interface LayoutOptions {
  preheader: string;
  body: string;
  appUrl: string;
  unsubscribeUrl?: string;
  reason: string;
}

function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="border-radius:999px;background:${GOLD}">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 28px;font:600 16px/1 Helvetica,Arial,sans-serif;color:${INK};text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
</td></tr></table>`;
}

export function layout({ preheader, body, appUrl, unsubscribeUrl, reason }: LayoutOptions): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><title>Movie Radar</title></head>
<body style="margin:0;padding:0;background:${INK};color:${TEXT}">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${INK}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:8px 4px 20px;font:700 20px/1 Georgia,'Times New Roman',serif;letter-spacing:.08em;color:${TEXT}">
<span style="color:${GOLD}">◉</span> MOVIE RADAR</td></tr>
<tr><td style="background:${CARD};border-radius:20px;padding:28px 24px;font:16px/1.6 Helvetica,Arial,sans-serif;color:${TEXT}">${body}</td></tr>
<tr><td style="padding:20px 8px;font:12px/1.6 Helvetica,Arial,sans-serif;color:${MUTED}">
${escapeHtml(reason)}<br>
${unsubscribeUrl ? `<a href="${escapeHtml(unsubscribeUrl)}" style="color:${MUTED}">Unsubscribe</a> · ` : ""}<a href="${escapeHtml(appUrl)}/dashboard/notifications" style="color:${MUTED}">Notification settings</a> · <a href="${escapeHtml(appUrl)}/privacy" style="color:${MUTED}">Privacy</a><br>
Movie data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
</td></tr></table></td></tr></table></body></html>`;
}

function poster(path: string | null, alt: string) {
  const src = tmdbImage(path, "w342");
  return src
    ? `<img src="${escapeHtml(src)}" width="120" alt="${escapeHtml(alt)}" style="display:block;width:120px;max-width:100%;border-radius:12px;border:0">`
    : `<div style="width:120px;height:180px;border-radius:12px;background:linear-gradient(160deg,#2a2233,#101018);color:${GOLD};font:700 14px/1.3 Georgia,serif;text-align:center;padding:16px 8px;box-sizing:border-box">${escapeHtml(alt)}</div>`;
}

function formatDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function showtimeLabel(date: string, time: string | null) {
  return time ? `${formatDate(date)}, ${time.slice(0, 5)}` : `${formatDate(date)} (see booking page for times)`;
}

export function bookingOpenEmail(p: BookingOpenPayload, appUrl: string, unsubscribeUrl: string): RenderedEmail {
  const subject = `🎬 Tickets are live: ${p.movieTitle} at ${p.cinemaName}`;
  const body = `
<p style="margin:0 0 4px;font:600 12px/1 Helvetica,Arial,sans-serif;letter-spacing:.16em;color:${GOLD}">TICKETS ARE LIVE</p>
<h1 style="margin:0 0 16px;font:700 26px/1.2 Georgia,serif;color:${TEXT}">${escapeHtml(p.movieTitle)}</h1>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td width="132" valign="top" style="padding-right:16px">${poster(p.posterPath, p.movieTitle)}</td>
<td valign="top" style="font:15px/1.6 Helvetica,Arial,sans-serif;color:${TEXT}">
Your followed movie is now available for booking in ${escapeHtml(p.cityName)}.<br><br>
<strong>Cinema:</strong> ${escapeHtml(p.cinemaName)}<br>
<span style="color:${MUTED}">${escapeHtml(p.cinemaAddress)}</span><br>
<strong>Showtime:</strong> ${escapeHtml(showtimeLabel(p.showDate, p.showTime))}
</td></tr></table>
${button(p.bookingUrl, "Book now")}
<p style="margin:0;font:13px/1.6 Helvetica,Arial,sans-serif;color:${MUTED}">Booking happens on the cinema's verified booking page: ${escapeHtml(new URL(p.bookingUrl).host)}. Movie Radar never asks for payment.</p>`;
  return {
    subject,
    html: layout({ preheader: `${p.movieTitle} is now bookable at ${p.cinemaName}`, body, appUrl, unsubscribeUrl, reason: "You're receiving this because you asked for booking alerts for this movie or cinema." }),
    text: `MOVIE RADAR\n\nTickets are LIVE!\n\nYour followed movie is now available for booking in ${p.cityName}.\n\nCinema: ${p.cinemaName}\nMovie: ${p.movieTitle}\nShowtime: ${showtimeLabel(p.showDate, p.showTime)}\nBooking: ${p.bookingUrl}\n\nBook now!\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

export function releaseReminderEmail(p: ReleaseReminderPayload, appUrl: string, unsubscribeUrl: string): RenderedEmail {
  const url = `${appUrl}/movie/${p.movieTmdbId}`;
  const body = `
<p style="margin:0 0 4px;font:600 12px/1 Helvetica,Arial,sans-serif;letter-spacing:.16em;color:${GOLD}">RELEASE REMINDER</p>
<h1 style="margin:0 0 16px;font:700 26px/1.2 Georgia,serif">${escapeHtml(p.movieTitle)}</h1>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td width="132" valign="top" style="padding-right:16px">${poster(p.posterPath, p.movieTitle)}</td>
<td valign="top">Releases on <strong>${escapeHtml(formatDate(p.releaseDate))}</strong>. We'll also tell you the moment verified bookings open in ${escapeHtml(p.cityName)}, if you've turned on booking alerts.</td>
</tr></table>${button(url, "View movie")}`;
  return {
    subject: `⏰ ${p.movieTitle} releases ${formatDate(p.releaseDate)}`,
    html: layout({ preheader: `${p.movieTitle} is almost here`, body, appUrl, unsubscribeUrl, reason: "You're receiving this because you asked for a release reminder for this movie." }),
    text: `${p.movieTitle} releases on ${formatDate(p.releaseDate)}.\n${url}\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

export function weeklyDigestEmail(p: DigestPayload, appUrl: string, unsubscribeUrl: string): RenderedEmail {
  const rows = p.items
    .slice(0, 6)
    .map(
      (i) => `<tr><td width="92" valign="top" style="padding:10px 12px 10px 0">${poster(i.posterPath, i.title).replace(/120px/g, "80px").replace('width="120"', 'width="80"').replace("height:180px", "height:120px")}</td>
<td valign="top" style="padding:10px 0"><a href="${escapeHtml(`${appUrl}/movie/${i.tmdbId}`)}" style="color:${TEXT};font:700 17px/1.3 Georgia,serif;text-decoration:none">${escapeHtml(i.title)}</a>
<div style="font:14px/1.5 Helvetica,Arial,sans-serif;color:${MUTED};margin-top:4px">${escapeHtml(i.explanation)}</div></td></tr>`,
    )
    .join("");
  const body = `<h1 style="margin:0 0 8px;font:700 24px/1.2 Georgia,serif">Your Movie DNA picks this week</h1>
<p style="margin:0 0 12px;color:${MUTED}">Chosen from your favourite genres, languages and people.</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%">${rows}</table>${button(`${appUrl}/dashboard`, "See all recommendations")}`;
  return {
    subject: "🍿 Your Movie DNA picks this week",
    html: layout({ preheader: "Fresh recommendations based on your Movie DNA", body, appUrl, unsubscribeUrl, reason: "You're receiving this because you turned on the weekly recommendations email." }),
    text: p.items.map((i) => `${i.title} — ${i.explanation}\n${appUrl}/movie/${i.tmdbId}`).join("\n\n") + `\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

export function welcomeEmail(p: WelcomePayload, appUrl: string): RenderedEmail {
  const body = `<h1 style="margin:0 0 12px;font:700 26px/1.2 Georgia,serif">Welcome${p.displayName ? `, ${escapeHtml(p.displayName)}` : ""}!</h1>
<p>Movie Radar tells you the moment verified ticket bookings open at cinemas in your city — and recommends movies that match your taste.</p>
<p><strong>Next steps</strong><br>1. Build your Movie DNA (genres, languages, actors).<br>2. Follow movies and cinemas.<br>3. Choose email and/or WhatsApp alerts.</p>
${button(`${appUrl}/dna`, "Build my Movie DNA")}`;
  return {
    subject: "Welcome to Movie Radar 🎬",
    html: layout({ preheader: "Never miss a movie. Never miss a ticket.", body, appUrl, reason: "You're receiving this because you created a Movie Radar account." }),
    text: `Welcome to Movie Radar!\nBuild your Movie DNA: ${appUrl}/dna`,
  };
}

/** Email-verification template for Supabase Auth (paste into Auth → Email Templates). */
export function verificationEmailTemplate(appUrl: string): RenderedEmail {
  const body = `<h1 style="margin:0 0 12px;font:700 26px/1.2 Georgia,serif">Confirm your email</h1>
<p>Tap the button to confirm your email address and activate your Movie Radar account.</p>
${button("{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dna", "Confirm email")}
<p style="color:${MUTED};font-size:13px">If you didn't sign up, you can ignore this email.</p>`;
  return {
    subject: "Confirm your Movie Radar account",
    html: layout({ preheader: "One tap to activate your account", body, appUrl, reason: "You're receiving this because this address was used to sign up for Movie Radar." }),
    text: "Confirm your email: {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dna",
  };
}

export function accountNoticeEmail(p: AccountNoticePayload, appUrl: string): RenderedEmail {
  const body = `<h1 style="margin:0 0 12px;font:700 24px/1.2 Georgia,serif">${escapeHtml(p.heading)}</h1><p>${escapeHtml(p.message)}</p>
<p style="color:${MUTED};font-size:13px">If this wasn't you, reset your password immediately from the login page.</p>`;
  return {
    subject: `Movie Radar: ${p.heading}`,
    html: layout({ preheader: p.heading, body, appUrl, reason: "This is a service message about your Movie Radar account." }),
    text: `${p.heading}\n\n${p.message}`,
  };
}

export function campaignEmail(p: CampaignPayload, appUrl: string, unsubscribeUrl: string): RenderedEmail {
  const paragraphs = p.body.split(/\n{2,}/).map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`).join("");
  return {
    subject: p.subject,
    html: layout({ preheader: p.subject, body: `<h1 style="margin:0 0 12px;font:700 24px/1.2 Georgia,serif">${escapeHtml(p.subject)}</h1>${paragraphs}`, appUrl, unsubscribeUrl, reason: "You're receiving this because you opted in to Movie Radar announcements." }),
    text: `${p.subject}\n\n${p.body}\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}
