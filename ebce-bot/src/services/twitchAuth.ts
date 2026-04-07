/**
 * EBCE D&D BOT - Twitch OAuth token validation and refresh
 *
 * Twitch user access tokens expire (~4 hours). This module validates the token at startup
 * and automatically refreshes it if invalid, so EventSub and refunds work without manual re-auth.
 */

import type { AppConfig } from "../config/env.js";
import type { Logger } from "pino";

const VALIDATE_URL = "https://id.twitch.tv/oauth2/validate";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";

interface RefreshResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string | string[];
  token_type?: string;
}

/**
 * Validates the current access token. Returns true if valid, false if invalid/expired.
 */
export async function validateToken(accessToken: string): Promise<boolean> {
  const res = await fetch(VALIDATE_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.ok;
}

/**
 * Refreshes the access token using the refresh token. Returns new tokens or null if refresh fails.
 */
export async function refreshAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  logger: Logger
): Promise<{ accessToken: string; refreshToken: string } | null> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  }).toString();

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    logger.warn({ status: res.status, body: text }, "Twitch: Token refresh failed");
    return null;
  }

  const json = (await res.json()) as RefreshResponse;
  const newRefresh = json.refresh_token ?? refreshToken;
  if (json.refresh_token && json.refresh_token !== refreshToken) {
    logger.info("Twitch: Got new refresh token — update TWITCH_BOT_REFRESH_TOKEN in .env for persistence");
  }
  return {
    accessToken: json.access_token,
    refreshToken: newRefresh,
  };
}

/**
 * Ensures the Twitch OAuth token is valid. If invalid, attempts to refresh it.
 * Returns the config with updated tokens if refresh succeeded, or throws.
 */
export async function ensureValidTwitchToken(config: AppConfig, logger: Logger): Promise<AppConfig> {
  const valid = await validateToken(config.TWITCH_BOT_ACCESS_TOKEN);
  if (valid) {
    logger.debug("Twitch: Access token is valid");
    return config;
  }

  logger.info("Twitch: Access token invalid or expired, attempting refresh...");
  const tokens = await refreshAccessToken(
    config.TWITCH_CLIENT_ID,
    config.TWITCH_CLIENT_SECRET,
    config.TWITCH_BOT_REFRESH_TOKEN,
    logger
  );

  if (!tokens) {
    throw new Error(
      "Twitch OAuth token is invalid and refresh failed. Generate a new token at https://twitchtokengenerator.com/ (Custom Scope Token) with: chat:read, chat:edit, channel:manage:redemptions — then update TWITCH_BOT_ACCESS_TOKEN and TWITCH_BOT_REFRESH_TOKEN in .env"
    );
  }

  logger.info("Twitch: Token refreshed successfully");
  return {
    ...config,
    TWITCH_BOT_ACCESS_TOKEN: tokens.accessToken,
    TWITCH_BOT_REFRESH_TOKEN: tokens.refreshToken,
  };
}
