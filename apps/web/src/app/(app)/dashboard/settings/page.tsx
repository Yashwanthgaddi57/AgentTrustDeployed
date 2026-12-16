"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, ClipboardCopy, KeyRound, Laptop, LogOut, Power, ShieldAlert, Trash2, UserPlus, Users } from "lucide-react";

import { ErrorState, TableSkeleton } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import type { GatewayStatus, Organization, Project } from "@/lib/types";

interface Member {
  id: string;
  user_id: string;
  role: string;
  status: string;
  joined_at: string;
  email: string | null;
  full_name: string | null;
}

const roles = [
  "OWNER",
  "ADMIN",
  "SECURITY_ENGINEER",
  "POLICY_MANAGER",
  "DEVELOPER",
  "APPROVER",
  "AUDITOR",
  "VIEWER",
];

interface UserSessionRow {
  id: string;
  user_agent: string;
  ip_address: string;
  created_at: string;
  expires_at: string;
  revoked: boolean;
}

export default function SettingsPage() {
  const { orgId, refresh, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const queryClient = useQueryClient();
  const [orgName, setOrgName] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("DEVELOPER");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [killConfirm, setKillConfirm] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");

  const org = useQuery({
    queryKey: ["current-org", orgId],
    queryFn: () => api<Organization>("/api/v1/organizations/current"),
    enabled: Boolean(orgId),
  });
  const members = useQuery({
    queryKey: ["members", orgId],
    queryFn: () => api<{ members: Member[] }>("/api/v1/members"),
    enabled: Boolean(orgId),
  });
  const projects = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => api<{ projects: Project[] }>("/api/v1/projects"),
    enabled: Boolean(orgId),
  });
  const gateway = useQuery({
    queryKey: ["gateway-status", orgId],
    queryFn: () => api<GatewayStatus>("/api/v1/gateway/status"),
    enabled: Boolean(orgId),
  });
  const sessions = useQuery({
    queryKey: ["account-sessions"],
    queryFn: () => api<{ sessions: UserSessionRow[] }>("/api/v1/auth/sessions"),
  });

  const changePassword = useMutation({
    mutationFn: () => {
      if (newPassword.length < 12) throw new Error("New password must be at least 12 characters.");
      if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
        throw new Error("Password must include upper case, lower case, a number and a symbol.");
      }
      if (newPassword !== confirmPassword) throw new Error("The new passwords do not match.");
      return api("/api/v1/auth/change-password", {
        method: "POST",
        body: { current_password: currentPassword, new_password: newPassword },
      });
    },
    onSuccess: async () => {
      toast.success("Password changed. Sign in again with your new password.");
      await logout();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not change password"),
  });

  const revokeSession = useMutation({
    mutationFn: (sessionId: string) => api(`/api/v1/auth/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Session revoked");
      void queryClient.invalidateQueries({ queryKey: ["account-sessions"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not revoke session"),
  });

  const revokeAllSessions = useMutation({
    mutationFn: () => api("/api/v1/auth/sessions/revoke-all", { method: "POST", body: {} }),
    onSuccess: async () => {
      toast.success("All devices signed out");
      await logout();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not sign out sessions"),
  });

  useEffect(() => {
    if (org.data?.name) setOrgName(org.data.name);
  }, [org.data]);

  const saveOrg = useMutation({
    mutationFn: () => api("/api/v1/organizations/current", { method: "PATCH", body: { name: orgName } }),
    onSuccess: () => {
      toast.success("Workspace updated");
      void queryClient.invalidateQueries({ queryKey: ["current-org"] });
      void refresh();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not update workspace"),
  });

  const invite = useMutation({
    mutationFn: () =>
      api<{ invite_token: string }>("/api/v1/members/invite", {
        method: "POST",
        body: { email: inviteEmail, role: inviteRole },
      }),
    onSuccess: (data) => {
      setInviteToken(data.invite_token);
      void queryClient.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not invite member"),
  });

  const changeRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: string }) =>
      api(`/api/v1/members/${memberId}`, { method: "PATCH", body: { role } }),
    onSuccess: () => {
      toast.success("Role updated");
      void queryClient.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not update role"),
  });

  const removeMember = useMutation({
    mutationFn: (memberId: string) => api(`/api/v1/members/${memberId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Member removed");
      void queryClient.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not remove member"),
  });

  const createProject = useMutation({
    mutationFn: () =>
      api<Project>("/api/v1/projects", {
        method: "POST",
        body: { name: projectName, description: projectDescription },
      }),
    onSuccess: () => {
      toast.success("Project created");
      setProjectOpen(false);
      setProjectName("");
      setProjectDescription("");
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not create project"),
  });

  const killSwitch = useMutation({
    mutationFn: (enabled: boolean) =>
      api("/api/v1/gateway/kill-switch", { method: "POST", body: { enabled } }),
    onSuccess: () => {
      toast.success("Gateway control updated");
      setKillConfirm(false);
      void queryClient.invalidateQueries({ queryKey: ["gateway-status"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not update the gateway"),
  });

  return (
    <>
      <PageHeader
        title="Settings"
        description="Workspace-level configuration. Agent credentials, policies and audit retention are scoped to this organization."
      />

      <Tabs defaultValue="general">
        <TabsList className="mb-4">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="gateway">Gateway</TabsTrigger>
          <TabsTrigger value="security">Account security</TabsTrigger>
        </TabsList>

        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm"><Building2 className="h-4 w-4" /> Organization</CardTitle>
              <CardDescription>Shown in the workspace switcher and on agent passports.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {org.isError ? (
                <ErrorState message={org.error instanceof Error ? org.error.message : "Could not load organization"} />
              ) : (
                <form onSubmit={(event) => { event.preventDefault(); saveOrg.mutate(); }} className="max-w-md space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="org-name">Workspace name</Label>
                    <Input id="org-name" value={orgName} onChange={(event) => setOrgName(event.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <p className="text-muted-foreground">Slug</p>
                      <p className="font-mono">{org.data?.slug ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Your role</p>
                      <p className="font-mono">{org.data?.role ?? "—"}</p>
                    </div>
                  </div>
                  <Button type="submit" size="sm" disabled={saveOrg.isPending || orgName === org.data?.name}>
                    Save changes
                  </Button>
                </form>
              )}
              <Separator />
              <div className="text-[11px] text-muted-foreground">
                <p className="font-medium text-foreground">Data isolation</p>
                <p className="mt-1">
                  Every query is scoped by the authenticated organization. Changing the workspace in the top bar
                  changes the scope of all dashboard queries.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="members">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm"><Users className="h-4 w-4" /> Members</CardTitle>
                <CardDescription>Roles determine who can manage policy, decide approvals and read audit data.</CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => { setInviteOpen(true); setInviteToken(null); setInviteEmail(""); }}>
                <UserPlus className="h-3.5 w-3.5" /> Invite
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {members.isLoading ? (
                <TableSkeleton rows={3} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(members.data?.members ?? []).map((member) => (
                      <TableRow key={member.id}>
                        <TableCell>
                          <p className="text-[11px] font-medium">{member.full_name || member.email}</p>
                          <p className="text-[10px] text-muted-foreground">{member.email}</p>
                        </TableCell>
                        <TableCell>
                          <select
                            value={member.role}
                            onChange={(event) => changeRole.mutate({ memberId: member.id, role: event.target.value })}
                            className="h-7 rounded-md border border-input bg-background px-1.5 text-[10.5px]"
                            aria-label={`Role for ${member.email}`}
                          >
                            {roles.map((role) => <option key={role} value={role}>{role}</option>)}
                          </select>
                        </TableCell>
                        <TableCell className="text-[10.5px] text-muted-foreground">{formatDate(member.joined_at)}</TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground"
                            aria-label={`Remove ${member.email}`}
                            onClick={() => removeMember.mutate(member.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="projects">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-sm">Projects</CardTitle>
                <CardDescription>Agents and tools belong to a project with its own environments.</CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => setProjectOpen(true)}>New project</Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {(projects.data?.projects ?? []).map((project) => (
                  <div key={project.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-[11px] font-medium">{project.name}</p>
                      <p className="text-[10px] text-muted-foreground">{project.description || "No description"}</p>
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground">{project.slug}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="gateway">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm"><Power className="h-4 w-4" /> Kill switch</CardTitle>
                <CardDescription>
                  When engaged, the gateway denies every action for this organization regardless of policy.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-[11px] font-medium">Deny all agent actions</p>
                    <p className="text-[10px] text-muted-foreground">
                      Current: {gateway.data?.kill_switch ? "ENGAGED" : "not engaged"}
                    </p>
                  </div>
                  <Switch
                    checked={Boolean(gateway.data?.kill_switch)}
                    onCheckedChange={(checked) => {
                      if (checked) setKillConfirm(true);
                      else killSwitch.mutate(false);
                    }}
                  />
                </div>
                <div className="rounded-md border border-amber-500/25 bg-amber-500/5 p-3 text-[10.5px] leading-5 text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium text-foreground"><ShieldAlert className="h-3.5 w-3.5 text-amber-500" /> Fail closed</span>
                  The kill switch is auditable. It does not revoke credentials; it changes the decision outcome.
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-sm">Gateway state</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-[11px]">
                {[
                  ["Enforcement", gateway.data?.enforcement ?? "—"],
                  ["Active agents", String(gateway.data?.active_agents ?? 0)],
                  ["Protected tools", String(gateway.data?.protected_tools ?? 0)],
                  ["Decisions recorded", String(gateway.data?.decisions_recorded ?? 0)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between border-b pb-2 last:border-0">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-mono">{value}</span>
                  </div>
                ))}
                <p className="pt-1 text-[10px] leading-4 text-muted-foreground">
                  The gateway process must be running for agent tool calls to resolve. If it is unreachable, calls
                  fail — they do not fall back to direct execution.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="security">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <KeyRound className="h-4 w-4" /> Change password
                </CardTitle>
                <CardDescription>
                  Changing your password signs out every active session, including this one.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    changePassword.mutate();
                  }}
                  className="max-w-sm space-y-3"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="current-password">Current password</Label>
                    <Input
                      id="current-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password">New password</Label>
                    <Input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-new-password">Confirm new password</Label>
                    <Input
                      id="confirm-new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                    />
                  </div>
                  <p className="text-[10.5px] leading-5 text-muted-foreground">
                    At least 12 characters, upper and lower case, a number and a symbol.
                  </p>
                  <Button type="submit" size="sm" disabled={changePassword.isPending}>
                    Change password
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Laptop className="h-4 w-4" /> Sessions
                  </CardTitle>
                  <CardDescription>Devices with a refresh session for your account.</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => revokeAllSessions.mutate()}
                  disabled={revokeAllSessions.isPending}
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out all devices
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {sessions.isLoading ? (
                  <p className="text-[11px] text-muted-foreground">Loading sessions…</p>
                ) : sessions.isError ? (
                  <ErrorState
                    message={sessions.error instanceof Error ? sessions.error.message : "Could not load sessions"}
                  />
                ) : (
                  (sessions.data?.sessions ?? []).map((session) => {
                    const expired = new Date(session.expires_at).getTime() < Date.now();
                    const active = !session.revoked && !expired;
                    return (
                      <div
                        key={session.id}
                        className="flex items-start justify-between gap-3 rounded-lg border p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-medium">
                            {session.user_agent || "Unknown device"}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {session.ip_address || "unknown IP"} · started {formatDate(session.created_at)} · expires{" "}
                            {formatDate(session.expires_at)}
                          </p>
                          <p
                            className={
                              active
                                ? "mt-1 text-[10px] font-medium text-emerald-600"
                                : "mt-1 text-[10px] text-muted-foreground"
                            }
                          >
                            {active ? "Active" : session.revoked ? "Revoked" : "Expired"}
                          </p>
                        </div>
                        {active ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-[10.5px]"
                            onClick={() => revokeSession.mutate(session.id)}
                            disabled={revokeSession.isPending}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    );
                  })
                )}
                {!sessions.isLoading && !sessions.isError && (sessions.data?.sessions ?? []).length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">No sessions recorded yet.</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

      </Tabs>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Invite a member</DialogTitle>
            <DialogDescription>
              Email delivery is not configured. The invitation token is returned once so you can deliver it out of band.
            </DialogDescription>
          </DialogHeader>
          {inviteToken ? (
            <div className="space-y-3">
              <p className="text-[11px] text-muted-foreground">Share this token with {inviteEmail}. It expires in 7 days.</p>
              <div className="relative">
                <pre className="overflow-auto rounded-md bg-muted p-3 pr-10 font-mono text-[10px]">{inviteToken}</pre>
                <button
                  onClick={() => { void navigator.clipboard.writeText(inviteToken); toast.success("Invite token copied"); }}
                  className="absolute right-2 top-2 rounded border bg-background p-1.5 text-muted-foreground hover:text-foreground"
                  aria-label="Copy invite token"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                </button>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setInviteOpen(false)}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={(event) => { event.preventDefault(); invite.mutate(); }} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" required value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Role</Label>
                <select id="invite-role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs">
                  {roles.filter((role) => role !== "OWNER").map((role) => <option key={role} value={role}>{role}</option>)}
                </select>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={invite.isPending}>Create invitation</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={projectOpen} onOpenChange={setProjectOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>Development, staging and production environments are created automatically.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); createProject.mutate(); }} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="project-name">Name</Label>
              <Input id="project-name" required value={projectName} onChange={(event) => setProjectName(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-desc">Description</Label>
              <Input id="project-desc" value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProjectOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createProject.isPending}>Create project</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={killConfirm} onOpenChange={setKillConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Deny every agent action?</DialogTitle>
            <DialogDescription>
              This engages the organization-wide kill switch. All gateway requests will be denied until it is
              turned off. In-flight executions are not interrupted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setKillConfirm(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => killSwitch.mutate(true)} disabled={killSwitch.isPending}>
              Engage kill switch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
