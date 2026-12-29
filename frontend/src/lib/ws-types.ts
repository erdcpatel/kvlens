/**
 * Hand-typed Pub/Sub WebSocket frame envelopes for `/api/ws/pubsub`.
 * Kept alongside auto-generated `api-types.ts` because WebSockets are not represented in OpenAPI.
 */

export type PubSubClientFrame =
  | { action: 'ping' }
  | { action: 'subscribe'; channels: string[] }
  | { action: 'psubscribe'; patterns: string[] }
  | { action: 'unsubscribe'; channels?: string[] }
  | { action: 'punsubscribe'; patterns?: string[] };

export interface PubSubConnectedFrame {
  type: 'connected';
  conn_id: string | null;
  timestamp: string;
}

export interface PubSubPongFrame {
  type: 'pong';
  timestamp: string;
}

export interface PubSubErrorFrame {
  type: 'error';
  message: string;
}

export interface PubSubMessageFrame {
  type: 'message' | 'pmessage' | 'subscribe' | 'unsubscribe' | 'psubscribe' | 'punsubscribe';
  channel: string | null;
  pattern: string | null;
  data: string | number | null;
  timestamp: string;
  size: number;
}

export type PubSubServerFrame =
  PubSubConnectedFrame | PubSubPongFrame | PubSubErrorFrame | PubSubMessageFrame;
