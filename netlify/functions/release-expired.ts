/**
 * Netlify Scheduled Function: triggers expired inventory reservation cleanup.
 * Schedule is configured in netlify.toml (every 6 hours).
 *
 * Calls the existing fail-closed /api/cron/release-expired endpoint so all
 * reservation-release logic stays centralized and idempotent.
 */
export default async function handler(): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET;
  const siteUrl = (process.env.URL || process.env.NEXT_PUBLIC_SITE_URL || "").replace(
    /\/$/,
    ""
  );

  if (!cronSecret) {
    console.warn("[release-expired] Skipped: CRON_SECRET is not configured.");
    return new Response(
      JSON.stringify({ ok: false, error: "CRON_SECRET is not configured." }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!siteUrl) {
    console.warn("[release-expired] Skipped: site URL is not configured.");
    return new Response(
      JSON.stringify({ ok: false, error: "Site URL is not configured." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const res = await fetch(`${siteUrl}/api/cron/release-expired`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${cronSecret}`,
    },
  });

  const body = await res.text();
  if (!res.ok) {
    console.error(`[release-expired] Cleanup returned ${res.status}: ${body}`);
  }
  return new Response(body, {
    status: res.status,
    headers: { "Content-Type": "application/json" },
  });
}
