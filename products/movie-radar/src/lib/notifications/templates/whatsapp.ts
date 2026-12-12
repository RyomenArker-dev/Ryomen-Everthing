import type { BookingOpenPayload, OtpPayload, ReleaseReminderPayload } from "./types";
import { showtimeLabel } from "./email";

/**
 * WhatsApp business-initiated messages must use templates pre-approved in
 * Meta Business Manager. Submit these exact bodies (category UTILITY, or
 * AUTHENTICATION for the OTP) — see docs/INTEGRATIONS.md.
 */
export const WHATSAPP_TEMPLATE_BODIES = {
  booking_open:
    "MOVIE RADAR 🎬\n\nTickets are LIVE!\n\nYour followed movie is now available for booking in {{1}}.\n\nCinema: {{2}}\nMovie: {{3}}\nShowtime: {{4}}\nBooking: {{5}}\n\nBook now!\n\nReply STOP to stop these alerts.",
  release_reminder: "MOVIE RADAR 🎬\n\n{{1}} releases on {{2}}. We'll message you when verified bookings open in {{3}}.\n\nReply STOP to stop these alerts.",
  phone_otp: "{{1}} is your Movie Radar verification code. It expires in 10 minutes.",
};

export interface WhatsAppTemplateMessage {
  name: string;
  language: string;
  bodyParams: string[];
  /** Authentication templates need the code repeated for the copy-code button. */
  buttonParam?: string;
}

function clip(value: string, max = 200) {
  // Template parameters cannot contain newlines/tabs or more than 4 consecutive spaces.
  return value.replace(/[\n\t]+/g, " ").replace(/ {4,}/g, "   ").slice(0, max);
}

export function bookingOpenWhatsApp(p: BookingOpenPayload, name: string, language: string): WhatsAppTemplateMessage {
  return {
    name,
    language,
    bodyParams: [p.cityName, p.cinemaName, p.movieTitle, showtimeLabel(p.showDate, p.showTime), p.bookingUrl].map((v) => clip(v)),
  };
}

export function releaseReminderWhatsApp(p: ReleaseReminderPayload, name: string, language: string): WhatsAppTemplateMessage {
  return { name, language, bodyParams: [p.movieTitle, p.releaseDate, p.cityName].map((v) => clip(v)) };
}

export function otpWhatsApp(p: OtpPayload, name: string, language: string): WhatsAppTemplateMessage {
  return { name, language, bodyParams: [p.code], buttonParam: p.code };
}

export function previewWhatsApp(template: keyof typeof WHATSAPP_TEMPLATE_BODIES, params: string[]): string {
  return WHATSAPP_TEMPLATE_BODIES[template].replace(/\{\{(\d)\}\}/g, (_, i) => params[Number(i) - 1] ?? "");
}
