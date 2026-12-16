"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { MCPServer, MCPDiscoveredTool } from "@/lib/types";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";

export default function IntegrationsPage() {
  const { orgId } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    transport: "STREAMABLE_HTTP",
    endpoint: "",
    command: "",
    command_args: "",
    auth_type: "NONE",
    credential: "",
    environment: "development",
    timeout_ms: 20000,
  });

  const servers = useQuery({
    queryKey: ["mcp-servers", orgId],
    queryFn: () => api<{ servers: MCPServer[] }>("/api/v1/mcp-servers"),
    enabled: Boolean(orgId),
  });

  const detail = useQuery({
    queryKey: ["mcp-server", selected],
    queryFn: () => api<MCPServer>(`/api/v1/mcp-servers/${selected}`),
    enabled: Boolean(selected),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["mcp-servers"] });
    void queryClient.invalidateQueries({ queryKey: ["mcp-server"] });
  };

  const create = useMutation({
    mutationFn: () =>
      api<MCPServer>("/api/v1/mcp-servers", {
        method: "POST",
        body: {
          name: form.name,
          description: form.description,
          transport: form.transport,
          endpoint: form.transport === "STDIO" ? "" : form.endpoint,
          command: form.transport === "STDIO" ? form.command : "",
          command_args:
            form.transport === "STDIO"
              ? form.command_args.split(/\s+/).filter(Boolean)
              : [],
          auth_type: form.auth_type,
          credential: form.credential,
          environment: form.environment,
          timeout_ms: form.timeout_ms,
        },
      }),
    onSuccess: (server) => {
      toast.success("MCP server saved");
      setOpen(false);
      setSelected(server.id);
      setForm({
        name: "",
        description: "",
        transport: "STREAMABLE_HTTP",
        endpoint: "",
        command: "",
        command_args: "",
        auth_type: "NONE",
        credential: "",
        environment: "development",
        timeout_ms: 20000,
      });
      invalidate();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save"),
  });

  const test = useMutation({
    mutationFn: (id: string) =>
      api<{ ok: boolean; detail: string; tool_count?: number }>(`/api/v1/mcp-servers/${id}/test`, {
        method: "POST",
      }),
    onSuccess: (result) => {
      if (result.ok) toast.success("Connection OK", { description: result.detail });
      else toast.error("Connection failed", { description: result.detail });
      invalidate();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Test failed"),
  });

  const discover = useMutation({
    mutationFn: (id: string) =>
      api<{ tools: MCPDiscoveredTool[]; discovered: number }>(
        `/api/v1/mcp-servers/${id}/discover`,
        { method: "POST" },
      ),
    onSuccess: (result) => {
      toast.success(`Discovered ${result.discovered} tools`, {
        description: "New tools stay disabled until an administrator enables them.",
      });
      invalidate();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Discovery failed"),
  });

  const setEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api<MCPServer>(`/api/v1/mcp-servers/${id}`, { method: "PATCH", body: { enabled } }),
    onSuccess: () => {
      toast.success("Connection updated");
      invalidate();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Update failed"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/v1/mcp-servers/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("MCP server removed");
      setSelected(null);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Delete failed"),
  });

  const setToolStatus = useMutation({
    mutationFn: ({ serverId, toolId, status }: { serverId: string; toolId: string; status: string }) =>
      api(`/api/v1/mcp-servers/${serverId}/tools/${toolId}`, {
        method: "PATCH",
        body: { status },
      }),
    onSuccess: () => invalidate(),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Update failed"),
  });

  const active = detail.data;

  return (
    <>
      <PageHeader
        title="MCP integrations"
        description="Connect downstream MCP servers. AgentTrust discovers their tools but enables nothing until you allow it. Credentials stay encrypted on the server."
      />

      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <Plug className="h-4 w-4" /> Connected servers
            </CardTitle>
            <Button size="sm" variant="outline" onClick={() => setOpen((value) => !value)}>
              <Plus className="h-3.5 w-3.5" /> Add server
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {servers.isLoading ? (
              <div className="space-y-2 p-4">
                <div className="h-12 animate-pulse rounded bg-muted" />
                <div className="h-12 animate-pulse rounded bg-muted" />
              </div>
            ) : (servers.data?.servers.length ?? 0) === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <Plug className="h-7 w-7 text-muted-foreground/50" />
                <p className="mt-2 text-xs font-medium">No MCP servers connected</p>
                <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">
                  Add a Streamable HTTP, SSE or administrator-managed STDIO server to discover its tools.
                </p>
              </div>
            ) : (
              <div className="divide-y">
                {servers.data?.servers.map((server) => (
                  <div key={server.id} className="flex items-center gap-3 px-4 py-3">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        server.status === "CONNECTED"
                          ? "bg-emerald-500"
                          : server.status === "ERROR"
                            ? "bg-red-500"
                            : "bg-muted-foreground/40"
                      }`}
                    />
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => setSelected(server.id)}
                    >
                      <p className="truncate text-xs font-medium">{server.name}</p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {server.transport} · {server.endpoint || server.command || "no endpoint"}
                      </p>
                    </button>
                    <Badge variant="secondary" className="shrink-0 font-mono text-[9px]">
                      {server.status}
                    </Badge>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {server.tool_count ?? 0} tools
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              {active ? active.name : open ? "Add MCP server" : "Connection detail"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {open ? (
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  create.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="mcp-name">Server name</Label>
                  <Input
                    id="mcp-name"
                    required
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    placeholder="Example MCP server"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="mcp-desc">Description</Label>
                  <Input
                    id="mcp-desc"
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-transport">Transport</Label>
                    <select
                      id="mcp-transport"
                      className={selectClass}
                      value={form.transport}
                      onChange={(event) => setForm({ ...form, transport: event.target.value })}
                    >
                      <option value="STREAMABLE_HTTP">Streamable HTTP</option>
                      <option value="SSE">SSE (legacy)</option>
                      <option value="STDIO">STDIO (admin only)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-env">Environment</Label>
                    <select
                      id="mcp-env"
                      className={selectClass}
                      value={form.environment}
                      onChange={(event) => setForm({ ...form, environment: event.target.value })}
                    >
                      <option value="development">development</option>
                      <option value="staging">staging</option>
                      <option value="production">production</option>
                    </select>
                  </div>
                </div>
                {form.transport === "STDIO" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-command">Command (OWNER/ADMIN only)</Label>
                    <Input
                      id="mcp-command"
                      value={form.command}
                      onChange={(event) => setForm({ ...form, command: event.target.value })}
                      placeholder="python"
                    />
                    <Input
                      value={form.command_args}
                      onChange={(event) => setForm({ ...form, command_args: event.target.value })}
                      placeholder="-m my_mcp_server"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-endpoint">Endpoint URL</Label>
                    <Input
                      id="mcp-endpoint"
                      required
                      value={form.endpoint}
                      onChange={(event) => setForm({ ...form, endpoint: event.target.value })}
                      placeholder="https://mcp.example.com/mcp"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-auth">Authentication</Label>
                    <select
                      id="mcp-auth"
                      className={selectClass}
                      value={form.auth_type}
                      onChange={(event) => setForm({ ...form, auth_type: event.target.value })}
                    >
                      <option value="NONE">None</option>
                      <option value="BEARER">Bearer token</option>
                      <option value="API_KEY">API key</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-timeout">Timeout (ms)</Label>
                    <Input
                      id="mcp-timeout"
                      type="number"
                      min={100}
                      value={form.timeout_ms}
                      onChange={(event) =>
                        setForm({ ...form, timeout_ms: Number(event.target.value) || 0 })
                      }
                    />
                  </div>
                </div>
                {form.auth_type !== "NONE" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-credential">Credential</Label>
                    <Textarea
                      id="mcp-credential"
                      rows={2}
                      className="font-mono text-[11px]"
                      value={form.credential}
                      onChange={(event) => setForm({ ...form, credential: event.target.value })}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Encrypted at rest. Never returned to agents or the browser after saving.
                    </p>
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={create.isPending}>
                    {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Save integration
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : active ? (
              <div className="space-y-4">
                <dl className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd className="font-mono">{active.status}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Transport</dt>
                    <dd className="font-mono">{active.transport}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Last connected</dt>
                    <dd className="truncate font-mono">{active.last_connected_at ?? "never"}</dd>
                  </div>
                  {active.last_error ? (
                    <div className="rounded-md border border-red-500/30 bg-red-500/5 p-2 text-[10.5px] text-red-600">
                      <p className="flex items-center gap-1 font-medium">
                        <ShieldAlert className="h-3 w-3" /> Last error
                      </p>
                      <p className="mt-1 break-words">{active.last_error}</p>
                    </div>
                  ) : null}
                </dl>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={test.isPending}
                    onClick={() => test.mutate(active.id)}
                  >
                    <RefreshCw className={test.isPending ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
                    Test connection
                  </Button>
                  <Button size="sm" onClick={() => discover.mutate(active.id)} disabled={discover.isPending}>
                    {discover.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Discover tools
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEnabled.mutate({ id: active.id, enabled: active.status !== "CONNECTED" })
                    }
                  >
                    {active.status === "CONNECTED" ? "Disable" : "Enable"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => remove.mutate(active.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>

                <div className="border-t pt-3">
                  <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Discovered tools · {active.tools?.length ?? 0}
                  </p>
                  {!active.tools?.length ? (
                    <p className="rounded-md border border-dashed p-3 text-center text-[10.5px] text-muted-foreground">
                      No tools discovered yet. Run Discover tools.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {active.tools.map((tool) => (
                        <li key={tool.id} className="rounded-md border px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
                              {tool.name}
                            </span>
                            <Badge
                              variant={
                                tool.status === "ENABLED"
                                  ? "success"
                                  : tool.status === "ERROR"
                                    ? "danger"
                                    : "secondary"
                              }
                              className="text-[9px]"
                            >
                              {tool.status}
                            </Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[10px]"
                              onClick={() =>
                                setToolStatus.mutate({
                                  serverId: active.id,
                                  toolId: tool.id,
                                  status: tool.status === "ENABLED" ? "DISABLED" : "ENABLED",
                                })
                              }
                            >
                              {tool.status === "ENABLED" ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3" />
                              )}
                              {tool.status === "ENABLED" ? "Disable" : "Enable"}
                            </Button>
                          </div>
                          {tool.description ? (
                            <p className="mt-1 truncate text-[10px] text-muted-foreground">
                              {tool.description}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed text-center">
                <Plug className="h-7 w-7 text-muted-foreground/50" />
                <p className="mt-2 text-[11px] font-medium">Select a server</p>
                <p className="mt-1 max-w-xs text-[10px] text-muted-foreground">
                  Test the connection, discover tools and control which tools are enabled.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
