export type MessageSource = "twitch" | "foundry" | "obs" | "bot";

export interface BaseMessage<TPayload = Record<string, unknown>> {
  source: MessageSource;
  event: string;
  timestamp: string;
  nonce: string;
  payload: TPayload;
}

export interface TwitchCommandPayload {
  command: string;
  user: string;
  args: string[];
  messageId?: string;
  isMod?: boolean;
  isBroadcaster?: boolean;
}

export interface ChannelPointPayload {
  rewardId: string;
  user: string;
  input?: string;
  cost?: number;
  /** From EventSub only — needed for Helix refund (PATCH cancel) */
  redemptionId?: string;
}

export interface FoundryAckPayload {
  status: "ok" | "error";
  detail?: string;
}

export interface ObsDirectivePayload {
  action: string;
  data: Record<string, unknown>;
}

export interface MessageQueueItem {
  id: string;
  enqueueTime: number;
  message: BaseMessage;
}
