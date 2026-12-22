export const keys = {
  user: ['user'] as const,
  workspaces: ['workspaces'] as const,
  jobs: (workspaceId: string) => ['jobs', workspaceId] as const,
}
