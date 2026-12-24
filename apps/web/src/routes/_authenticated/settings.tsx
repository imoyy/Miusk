import { createFileRoute, useRouter } from '@tanstack/react-router'
import { PageHeader } from '@/components/layout/page-header'
import { AppearanceSection } from '@/components/settings/appearance-section'
import { PasswordSection } from '@/components/settings/password-section'
import { ProfileSection } from '@/components/settings/profile-section'
import { SessionsSection } from '@/components/settings/sessions-section'
import { SubsonicSection } from '@/components/settings/subsonic-section'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import {
  getSubsonicStatusFn,
  listApiKeysFn,
  listSessionsFn,
} from '@/server/auth.functions'

export type SettingsTab =
  | 'appearance'
  | 'profile'
  | 'password'
  | 'sessions'
  | 'subsonic'

const VALID_TABS: readonly SettingsTab[] = [
  'appearance',
  'profile',
  'password',
  'sessions',
  'subsonic',
]

function sanitizeTab(raw: unknown): SettingsTab {
  if (typeof raw === 'string' && VALID_TABS.includes(raw as SettingsTab)) {
    return raw as SettingsTab
  }
  return 'appearance'
}

export const Route = createFileRoute('/_authenticated/settings')({
  validateSearch: (search: Record<string, unknown>): { tab?: SettingsTab } => ({
    tab: search.tab ? sanitizeTab(search.tab) : undefined,
  }),
  loader: async () => {
    const [sessionsRes, subsonicRes, apiKeysRes] = await Promise.all([
      listSessionsFn(),
      getSubsonicStatusFn(),
      listApiKeysFn(),
    ])
    return {
      sessions: sessionsRes.ok ? sessionsRes.data : [],
      subsonicStatus: subsonicRes.ok
        ? subsonicRes.data
        : { hasSubsonicPassword: false, activeApiKeyCount: 0 },
      apiKeys: apiKeysRes.ok ? apiKeysRes.data : [],
    }
  },
  component: SettingsPage,
})

function SettingsPage() {
  const { user } = Route.useRouteContext()
  const { sessions, subsonicStatus, apiKeys } = Route.useLoaderData()
  const { tab } = Route.useSearch()
  const router = useRouter()

  const activeTab: SettingsTab = tab ?? 'appearance'

  const handleTabChange = (nextValue: string | number | null) => {
    const nextTab = sanitizeTab(nextValue)
    void router.navigate({
      to: '/settings',
      search: { tab: nextTab },
      replace: true,
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        description="管理外观主题、个人资料、登录安全、活跃设备与音乐客户端凭据"
        title="设置"
      />

      <Tabs
        className="gap-6"
        onValueChange={handleTabChange}
        value={activeTab}
      >
        <div className="overflow-x-auto border-b">
          <TabsList className="w-fit gap-1" variant="underline">
            <TabsTab value="appearance">外观与主题</TabsTab>
            <TabsTab value="profile">个人资料</TabsTab>
            <TabsTab value="password">修改密码</TabsTab>
            <TabsTab value="sessions">
              <span>登录设备</span>
              <span className="ms-1 rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground text-[11px] leading-none tabular-nums">
                {sessions.length}
              </span>
            </TabsTab>
            <TabsTab value="subsonic">Subsonic 凭据</TabsTab>
          </TabsList>
        </div>

        <TabsPanel value="appearance">
          <AppearanceSection />
        </TabsPanel>

        <TabsPanel value="profile">
          <ProfileSection user={user} />
        </TabsPanel>

        <TabsPanel value="password">
          <PasswordSection />
        </TabsPanel>

        <TabsPanel value="sessions">
          <SessionsSection sessions={sessions} />
        </TabsPanel>

        <TabsPanel value="subsonic">
          <SubsonicSection
            apiKeys={apiKeys}
            subsonicStatus={subsonicStatus}
          />
        </TabsPanel>
      </Tabs>
    </div>
  )
}
