import {
  Braces,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { CopyButton } from '@/components/shared/CopyButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePermissions } from '@/hooks/usePermissions';
import { ApiError, apiClient } from '@/lib/api-client';
import { registerWebSocket } from '@/lib/connection-lifecycle';
import { formatBytes, formatNumber, formatRelativeTime } from '@/lib/format';
import type { PubSubClientFrame, PubSubServerFrame } from '@/lib/ws-types';
import { useConnectionStore } from '@/stores/connection-store';
import {
  buildPubSubWsUrl,
  filterPubSubMessages,
  MAX_PUBSUB_BUFFER,
  type PubSubDisplayMessage,
  parsePubSubDisplayMessage,
} from './pubsub-utils';

export default function PubSubWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const { isReadOnly } = usePermissions();

  const activeConn = connections.find((c) => c.id === activeConnectionId) ?? null;

  const wsRef = useRef<WebSocket | null>(null);
  const msgSeqRef = useRef(0);
  const pausedRef = useRef(false);
  const pausedQueueRef = useRef<PubSubDisplayMessage[]>([]);
  const channelsRef = useRef<string[]>([]);
  const patternsRef = useRef<string[]>([]);

  const [wsState, setWsState] = useState<'disconnected' | 'connecting' | 'connected'>(
    'disconnected',
  );
  const [channels, setChannels] = useState<string[]>([]);
  const [patterns, setPatterns] = useState<string[]>([]);
  const [subInput, setSubInput] = useState('');
  const [subMode, setSubMode] = useState<'channel' | 'pattern'>('pattern');

  const [messages, setMessages] = useState<PubSubDisplayMessage[]>([]);
  const [paused, setPaused] = useState(false);
  const [pausedCount, setPausedCount] = useState(0);
  const [filterQuery, setFilterQuery] = useState('');
  const [prettyJson, setPrettyJson] = useState(true);

  // Publisher state
  const [pubChannel, setPubChannel] = useState('');
  const [pubPayload, setPubPayload] = useState('');
  const [publishing, setPublishing] = useState(false);

  const disconnectWs = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close(1000, 'user-disconnect');
      } catch {
        // Ignore already-closed errors
      }
      wsRef.current = null;
    }
    setWsState('disconnected');
  }, []);

  // Rule 6 & Rule 19: clean reset & close WebSocket on cluster switch or unmount
  useEffect(() => {
    void activeConnectionId;
    disconnectWs();
    setChannels([]);
    setPatterns([]);
    channelsRef.current = [];
    patternsRef.current = [];
    setMessages([]);
    setPaused(false);
    pausedRef.current = false;
    pausedQueueRef.current = [];
    setPausedCount(0);
    setFilterQuery('');
    setPubChannel('');
    setPubPayload('');
    return () => {
      disconnectWs();
    };
  }, [activeConnectionId, disconnectWs]);

  const sendFrame = (frame: PubSubClientFrame) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(frame));
    }
  };

  const connectStream = () => {
    if (!activeConnectionId) return;
    disconnectWs();
    setWsState('connecting');

    const url = buildPubSubWsUrl(activeConnectionId);
    const ws = new WebSocket(url);
    wsRef.current = ws;
    registerWebSocket(activeConnectionId, ws);

    ws.onopen = () => {
      setWsState('connected');
      if (patternsRef.current.length > 0) {
        ws.send(JSON.stringify({ action: 'psubscribe', patterns: patternsRef.current }));
      }
      if (channelsRef.current.length > 0) {
        ws.send(JSON.stringify({ action: 'subscribe', channels: channelsRef.current }));
      }
      toast.success('Connected to Redis Pub/Sub stream');
    };

    ws.onmessage = (event) => {
      try {
        const frame = JSON.parse(String(event.data)) as PubSubServerFrame;
        if (frame.type === 'error') {
          toast.error(frame.message);
          return;
        }
        if (frame.type === 'message' || frame.type === 'pmessage') {
          msgSeqRef.current += 1;
          const display = parsePubSubDisplayMessage(frame, `ps-${msgSeqRef.current}`);
          if (pausedRef.current) {
            pausedQueueRef.current = [display, ...pausedQueueRef.current].slice(
              0,
              MAX_PUBSUB_BUFFER,
            );
            setPausedCount(pausedQueueRef.current.length);
          } else {
            setMessages((prev) => [display, ...prev].slice(0, MAX_PUBSUB_BUFFER));
          }
        }
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onerror = () => {
      toast.error('Pub/Sub WebSocket connection error');
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
        setWsState('disconnected');
      }
    };
  };

  const handleAddSub = (e: React.FormEvent) => {
    e.preventDefault();
    const target = subInput.trim();
    if (!target || wsState !== 'connected') return;

    if (subMode === 'pattern') {
      if (!patterns.includes(target)) {
        sendFrame({ action: 'psubscribe', patterns: [target] });
        setPatterns((prev) => {
          const next = [...prev, target];
          patternsRef.current = next;
          return next;
        });
      }
    } else {
      if (!channels.includes(target)) {
        sendFrame({ action: 'subscribe', channels: [target] });
        setChannels((prev) => {
          const next = [...prev, target];
          channelsRef.current = next;
          return next;
        });
      }
    }
    setSubInput('');
  };

  const handleRemoveChannel = (ch: string) => {
    sendFrame({ action: 'unsubscribe', channels: [ch] });
    setChannels((prev) => {
      const next = prev.filter((c) => c !== ch);
      channelsRef.current = next;
      return next;
    });
  };

  const handleRemovePattern = (pat: string) => {
    sendFrame({ action: 'punsubscribe', patterns: [pat] });
    setPatterns((prev) => {
      const next = prev.filter((p) => p !== pat);
      patternsRef.current = next;
      return next;
    });
  };

  const handleTogglePause = () => {
    if (pausedRef.current) {
      pausedRef.current = false;
      setPaused(false);
      if (pausedQueueRef.current.length > 0) {
        const queued = pausedQueueRef.current;
        pausedQueueRef.current = [];
        setPausedCount(0);
        setMessages((prev) => [...queued, ...prev].slice(0, MAX_PUBSUB_BUFFER));
      }
    } else {
      pausedRef.current = true;
      setPaused(true);
    }
  };

  const handleBeautifyJson = () => {
    try {
      const parsed = JSON.parse(pubPayload);
      setPubPayload(JSON.stringify(parsed, null, 2));
    } catch {
      toast.error('Payload is not valid JSON');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConnectionId || !pubChannel.trim()) return;
    setPublishing(true);
    try {
      const res = await apiClient.post<{ receivers: number }>(
        '/api/pubsub/publish',
        { channel: pubChannel.trim(), message: pubPayload },
        { connId: activeConnectionId, dropIfStale: true },
      );
      toast.success(
        `Published to "${pubChannel.trim()}" (${formatNumber(res.receivers ?? 0)} subscribers)`,
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to publish message');
    } finally {
      setPublishing(false);
    }
  };

  const filteredMessages = useMemo(
    () => filterPubSubMessages(messages, filterQuery),
    [messages, filterQuery],
  );

  if (!activeConn) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Select a Redis connection from the sidebar to open Live Pub/Sub Studio.
      </div>
    );
  }

  if (wsState === 'disconnected' && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <ClusterPromptCard
          title="Live Pub/Sub Studio"
          description="Stream real-time Redis channel and glob-pattern messages over a zero-leak WebSocket with pause/resume buffering, JSON beautifier, and protected publishing."
          connectionName={activeConn.name}
          endpoint={`${activeConn.host}:${activeConn.port}`}
          env={activeConn.env}
          ctaLabel="Connect Pub/Sub Stream"
          icon={Radio}
          onAction={connectStream}
        />
      </div>
    );
  }

  return (
    <div
      className="grid h-full grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12"
      data-testid="pubsub-workspace"
    >
      {/* Left: Stream & Subscriptions (8 cols) */}
      <div className="space-y-3 lg:col-span-8">
        {/* Connection + Subscription Bar */}
        <Card>
          <CardContent className="space-y-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant={wsState === 'connected' ? 'success' : 'warning'}
                  className="gap-1 text-[10px]"
                >
                  {wsState === 'connected' ? (
                    <Wifi className="size-3" />
                  ) : (
                    <WifiOff className="size-3" />
                  )}
                  <span className="uppercase">{wsState}</span>
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {formatNumber(messages.length)} messages buffered
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {wsState === 'connected' ? (
                  <Button size="sm" variant="outline" onClick={disconnectWs}>
                    <WifiOff className="size-3.5" />
                    <span>Disconnect</span>
                  </Button>
                ) : (
                  <Button size="sm" onClick={connectStream}>
                    <Wifi className="size-3.5" />
                    <span>Reconnect</span>
                  </Button>
                )}
              </div>
            </div>

            <form onSubmit={handleAddSub} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Subscription mode"
                value={subMode}
                onChange={(e) => setSubMode(e.target.value as 'channel' | 'pattern')}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
              >
                <option value="pattern">PSUBSCRIBE (glob)</option>
                <option value="channel">SUBSCRIBE (exact)</option>
              </select>
              <Input
                value={subInput}
                onChange={(e) => setSubInput(e.target.value)}
                placeholder={subMode === 'pattern' ? 'events:* or *' : 'notifications'}
                className="h-8 min-w-[180px] flex-1 font-mono text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={wsState !== 'connected' || !subInput.trim()}
              >
                <Plus className="size-3.5" />
                <span>Subscribe</span>
              </Button>
            </form>

            {/* Active subscription chips */}
            {patterns.length > 0 || channels.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {patterns.map((p) => (
                  <Badge key={`pat-${p}`} variant="default" className="gap-1 font-mono text-[11px]">
                    <span>P:{p}</span>
                    <button
                      type="button"
                      aria-label={`Unsubscribe pattern ${p}`}
                      onClick={() => handleRemovePattern(p)}
                      className="ml-0.5 hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
                {channels.map((c) => (
                  <Badge key={`ch-${c}`} variant="outline" className="gap-1 font-mono text-[11px]">
                    <span>C:{c}</span>
                    <button
                      type="button"
                      aria-label={`Unsubscribe channel ${c}`}
                      onClick={() => handleRemoveChannel(c)}
                      className="ml-0.5 hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Add a channel or glob pattern (e.g. <code>*</code>) above to start receiving live
                messages.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Stream Filter & Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter live messages by channel or payload..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Button size="sm" variant={paused ? 'default' : 'outline'} onClick={handleTogglePause}>
            {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            <span>{paused ? `Resume${pausedCount > 0 ? ` (+${pausedCount})` : ''}` : 'Pause'}</span>
          </Button>
          <Button
            size="sm"
            variant={prettyJson ? 'secondary' : 'outline'}
            onClick={() => setPrettyJson((v) => !v)}
          >
            <Braces className="size-3.5" />
            <span>Pretty JSON</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMessages([])}>
            <Trash2 className="size-3.5" />
            <span>Clear</span>
          </Button>
        </div>

        {/* Message Feed */}
        <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
          {filteredMessages.length === 0 ? (
            <div className="rounded-lg border border-border bg-card/40 p-8 text-center text-xs text-muted-foreground">
              Waiting for Pub/Sub messages...
            </div>
          ) : (
            filteredMessages.map((msg) => (
              <div
                key={msg.uid}
                className="space-y-1.5 rounded-lg border border-border bg-card/60 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="default" className="font-mono text-[10px]">
                      {msg.channel}
                    </Badge>
                    {msg.pattern ? (
                      <Badge variant="outline" className="font-mono text-[10px]">
                        via {msg.pattern}
                      </Badge>
                    ) : null}
                    {msg.isJson ? (
                      <Badge variant="success" className="text-[9px]">
                        JSON
                      </Badge>
                    ) : null}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {formatBytes(msg.size)}
                    </span>
                    <span className="text-[10px] text-cyan-700 dark:text-cyan-400">
                      {formatRelativeTime(msg.receivedAtSec)}
                    </span>
                  </div>
                  <CopyButton value={msg.data} label="Copy" size="sm" />
                </div>

                <pre className="max-h-48 overflow-auto rounded bg-background/70 p-2 font-mono text-xs text-foreground whitespace-pre-wrap break-all">
                  {prettyJson && msg.prettyJson ? msg.prettyJson : msg.data}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Publisher (4 cols) */}
      <div className="lg:col-span-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Send className="size-4 text-primary" />
              <span>Publish Message</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePublish} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="pub-channel">Target Channel</Label>
                <Input
                  id="pub-channel"
                  value={pubChannel}
                  onChange={(e) => setPubChannel(e.target.value)}
                  placeholder="events:orders"
                  className="font-mono"
                  disabled={isReadOnly}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pub-payload">Message Payload</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={handleBeautifyJson}
                  >
                    <Braces className="size-3" />
                    <span>Beautify JSON</span>
                  </Button>
                </div>
                <textarea
                  id="pub-payload"
                  rows={8}
                  value={pubPayload}
                  onChange={(e) => setPubPayload(e.target.value)}
                  placeholder='{"event": "order.created", "id": 123}'
                  disabled={isReadOnly}
                  className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs text-foreground"
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                size="sm"
                disabled={isReadOnly || publishing || !pubChannel.trim()}
              >
                <Send className="size-3.5" />
                <span>
                  {isReadOnly
                    ? 'Read-Only Connection'
                    : publishing
                      ? 'Publishing...'
                      : 'Publish Message'}
                </span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
