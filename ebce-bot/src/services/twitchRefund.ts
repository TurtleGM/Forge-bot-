/**
 * EBCE Bot - Twitch Channel Point Refund
 * Cancels a redemption via Helix API so the viewer gets their points back.
 * Requires: channel:manage:redemptions scope, EventSub (for redemption_id).
 */

import type { Logger } from "pino";

const HELIX_REDEMPTION_URL = "https://api.twitch.tv/helix/channel_points/custom_rewards/redemptions";

let cachedBroadcasterId: string | null = null;

export async function getBroadcasterId(
  channel: string,
  accessToken: string,
  clientId: string,
  logger: Logger
): Promise<string> {
  if (cachedBroadcasterId) return cachedBroadcasterId;
  const res = await fetch(
    `https://api.twitch.tv/helix/users?login=${encodeURIComponent(channel)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Client-Id": clientId,
      },
    }
  );
  if (!res.ok) {
    logger.warn({ status: res.status }, "Refund: Failed to resolve broadcaster ID");
    return "";
  }
  const json = (await res.json()) as { data?: { id?: string }[] };
  const id = json.data?.[0]?.id ?? "";
  if (id) cachedBroadcasterId = id;
  return id;
}

export interface RefundRequest {
  broadcasterId: string;
  rewardId: string;
  redemptionId: string;
  accessToken: string;
  clientId: string;
}

export async function cancelRedemption(
  { broadcasterId, rewardId, redemptionId, accessToken, clientId }: RefundRequest,
  logger: Logger
): Promise<boolean> {
  if (!redemptionId || !rewardId || !broadcasterId) {
    logger.warn({ broadcasterId: !!broadcasterId, rewardId: !!rewardId, redemptionId: !!redemptionId }, "Refund: Missing required fields");
    return false;
  }

  const url = `${HELIX_REDEMPTION_URL}?broadcaster_id=${encodeURIComponent(broadcasterId)}&reward_id=${encodeURIComponent(rewardId)}&id=${encodeURIComponent(redemptionId)}`;

  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        "Client-Id": clientId,
      },
      body: JSON.stringify({ status: "CANCELED" }),
    });

    if (!res.ok) {
      const text = await res.text();
      logger.warn({ status: res.status, body: text, redemptionId }, "Refund: Twitch API rejected cancel");
      return false;
    }

    logger.info({ redemptionId, rewardId }, "Refund: Successfully refunded channel points");
    return true;
  } catch (err) {
    logger.error({ err, redemptionId }, "Refund: Request failed");
    return false;
  }
}
