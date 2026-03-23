import { prisma } from "@/lib/db";

// ─── Types ───────────────────────────────────────────────────

interface StravaTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete: {
    id: number;
    firstname: string;
    lastname: string;
    profile: string;
  };
}

export interface StravaActivity {
  id: number;
  name: string;
  type: string; // "Run", "Ride", "Walk", "Swim", "Hike"
  sport_type: string;
  start_date: string;
  elapsed_time: number;
  moving_time: number;
  distance: number; // meters
  average_speed: number;
  max_speed: number;
  average_heartrate?: number;
  max_heartrate?: number;
  total_elevation_gain: number;
  calories?: number;
  map?: { summary_polyline?: string; polyline?: string };
  start_latlng?: [number, number];
}

export interface StravaActivityDetail extends StravaActivity {
  description?: string;
  splits_metric?: Array<{
    distance: number;
    elapsed_time: number;
    average_speed: number;
  }>;
}

// ─── Constants ───────────────────────────────────────────────

const STRAVA_BASE_URL = "https://www.strava.com/api/v3";
const STRAVA_TOKEN_URL = "https://www.strava.com/oauth/token";

// ─── getStravaAuthUrl ────────────────────────────────────────

export function getStravaAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID!,
    redirect_uri: `${process.env.NEXTAUTH_URL}/api/strava/callback`,
    response_type: "code",
    scope: "activity:read_all",
    state,
  });
  return `https://www.strava.com/oauth/authorize?${params}`;
}

// ─── exchangeStravaCode ──────────────────────────────────────

export async function exchangeStravaCode(code: string): Promise<StravaTokenResponse> {
  const res = await fetch(STRAVA_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID!,
      client_secret: process.env.STRAVA_CLIENT_SECRET!,
      code,
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[strava] Token exchange failed (${res.status}): ${text}`);
  }

  return res.json() as Promise<StravaTokenResponse>;
}

// ─── getAuthedStravaClient ───────────────────────────────────

export async function getAuthedStravaClient(
  userId: string
): Promise<{ accessToken: string; athleteId: number } | null> {
  const integration = await prisma.stravaIntegration.findUnique({
    where: { userId },
  });

  if (!integration) return null;

  // Auto-refresh if token is expired (or will expire within 5 minutes)
  if (integration.tokenExpiry.getTime() < Date.now() + 5 * 60 * 1000) {
    try {
      const refreshed = await refreshStravaToken({
        id: integration.id,
        refreshToken: integration.refreshToken,
      });

      await prisma.stravaIntegration.update({
        where: { id: integration.id },
        data: {
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          tokenExpiry: refreshed.tokenExpiry,
        },
      });

      return {
        accessToken: refreshed.accessToken,
        athleteId: integration.stravaAthleteId,
      };
    } catch (err) {
      console.error("[strava] Token refresh failed, removing integration:", err);
      await prisma.stravaIntegration.delete({ where: { id: integration.id } });
      return null;
    }
  }

  return {
    accessToken: integration.accessToken,
    athleteId: integration.stravaAthleteId,
  };
}

// ─── refreshStravaToken (internal) ───────────────────────────

async function refreshStravaToken(integration: {
  id: string;
  refreshToken: string;
}): Promise<{
  accessToken: string;
  refreshToken: string;
  tokenExpiry: Date;
}> {
  const res = await fetch(STRAVA_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID!,
      client_secret: process.env.STRAVA_CLIENT_SECRET!,
      grant_type: "refresh_token",
      refresh_token: integration.refreshToken,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[strava] Token refresh failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token: string;
    expires_at: number;
  };

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    tokenExpiry: new Date(data.expires_at * 1000),
  };
}

// ─── fetchStravaActivities ───────────────────────────────────

export async function fetchStravaActivities(
  accessToken: string,
  after?: number,
  before?: number,
  page: number = 1
): Promise<StravaActivity[]> {
  const params = new URLSearchParams({
    per_page: "50",
    page: String(page),
  });
  if (after) params.set("after", String(after));
  if (before) params.set("before", String(before));

  const res = await fetch(`${STRAVA_BASE_URL}/athlete/activities?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[strava] Fetch activities failed (${res.status}): ${text}`);
  }

  return res.json() as Promise<StravaActivity[]>;
}

// ─── fetchStravaActivityDetail ───────────────────────────────

export async function fetchStravaActivityDetail(
  accessToken: string,
  activityId: number
): Promise<StravaActivityDetail> {
  const res = await fetch(`${STRAVA_BASE_URL}/activities/${activityId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[strava] Fetch activity detail failed (${res.status}): ${text}`);
  }

  return res.json() as Promise<StravaActivityDetail>;
}

// ─── deauthorizeStrava ───────────────────────────────────────

export async function deauthorizeStrava(accessToken: string): Promise<void> {
  const res = await fetch("https://www.strava.com/oauth/deauthorize", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ access_token: accessToken }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error(`[strava] Deauthorize failed (${res.status}): ${text}`);
  }
}
