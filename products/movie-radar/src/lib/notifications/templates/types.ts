export type TemplateName = "booking_open" | "release_reminder" | "weekly_digest" | "welcome" | "account_notice" | "campaign" | "phone_otp";

export interface BookingOpenPayload {
  movieTitle: string;
  movieTmdbId: number;
  posterPath: string | null;
  cinemaName: string;
  cinemaAddress: string;
  cityName: string;
  showDate: string;
  showTime: string | null;
  bookingUrl: string;
}
export interface ReleaseReminderPayload {
  movieTitle: string;
  movieTmdbId: number;
  posterPath: string | null;
  releaseDate: string;
  cityName: string;
}
export interface DigestPayload {
  items: { title: string; tmdbId: number; posterPath: string | null; explanation: string }[];
}
export interface WelcomePayload { displayName: string | null }
export interface AccountNoticePayload { heading: string; message: string }
export interface CampaignPayload { subject: string; body: string }
export interface OtpPayload { code: string }

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
