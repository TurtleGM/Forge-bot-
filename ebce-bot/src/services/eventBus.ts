import { EventEmitter } from "node:events";
import { BaseMessage } from "../types/messages.js";

type EventMap = {
  message: (payload: BaseMessage) => void;
  "twitch:command": (payload: BaseMessage) => void;
  "twitch:redeem": (payload: BaseMessage) => void;
  "foundry:ack": (payload: BaseMessage) => void;
  "obs:directive": (payload: BaseMessage) => void;
};

type EventKey = keyof EventMap;

export class EventBus {
  private emitter = new EventEmitter();

  on<T extends EventKey>(event: T, handler: EventMap[T]) {
    this.emitter.on(event, handler);
  }

  once<T extends EventKey>(event: T, handler: EventMap[T]) {
    this.emitter.once(event, handler);
  }

  emit<T extends EventKey>(event: T, payload: Parameters<EventMap[T]>[0]) {
    this.emitter.emit(event, payload);
  }
}
