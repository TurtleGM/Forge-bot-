import { randomUUID } from "node:crypto";
import { BaseMessage, MessageQueueItem } from "../types/messages.js";

export class FoundryQueue {
  private queue: MessageQueueItem[] = [];

  enqueue(message: BaseMessage) {
    this.queue.push({
      id: randomUUID(),
      enqueueTime: Date.now(),
      message,
    });
  }

  drain(limit = 10) {
    if (limit <= 0) {
      return [];
    }

    const batch = this.queue.slice(0, limit);
    this.queue = this.queue.slice(batch.length);
    return batch;
  }

  size() {
    return this.queue.length;
  }
}
