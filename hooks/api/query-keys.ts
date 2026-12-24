/** Everything under `db` is refetched after any write, so screens never keep their own copy. */
export const keys = {
  session: ['session'] as const,
  workspaces: ['db', 'workspaces'] as const,
  projects: ['db', 'projects'] as const,
  jobs: ['db', 'jobs'] as const,
  assets: ['db', 'assets'] as const,
  billing: (workspaceId: string) => ['db', 'billing', workspaceId] as const,
  comments: (thread: string) => ['db', 'comments', thread] as const,
  recurrences: ['db', 'recurrences'] as const,
  managers: ['db', 'managers'] as const,
  folders: ['db', 'folders'] as const,
  activity: ['db', 'activity'] as const,
  public: (slug: string) => ['public', slug] as const,
}
