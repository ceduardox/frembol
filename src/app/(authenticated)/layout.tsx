import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { NoAccess } from './no-access'
import { AppSidebar } from '@/components/app-sidebar'
import { FeatureHintProvider } from '@/components/feature-hint'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { cookies } from 'next/headers'
import { SearchCommand } from '@/features/search/Components/SearchCommand'
import { NotificationInitializer } from '@/features/notifications/Components/NotificationInitializer'
import { ConfirmProvider } from '@/components/confirm-dialog'
import { getLayoutData } from '@/lib/get-layout-data'
import { SETTING_KEYS } from '@/features/settings/Schema/settingsSchema'
import { announcementsToShow, parseHintIds } from '@/features/settings/Lib/featureHints'
import { getFeatures, isCloudMode } from '@/lib/features'
import { WhiteLabelCtaProvider } from '@/components/white-label-cta-context'
import { DateSettingsProvider } from '@/components/date-settings-context'
import { UpdateBanner } from '@/components/update-banner'
import { BroadcastLive } from '@/components/broadcast-live'
import { CurrencySettingsProvider } from '@/components/currency-settings-context'
import { getCachedMembership } from '@/lib/cached-session'
import { hasPermission, PermissionAction, PermissionSubject } from '@/lib/permissions'
import { OnlineTracker } from '@/components/online-tracker'
import { InstallBanner } from '@/components/pwa-install-prompt'
import { MobileBottomNav } from '@/components/mobile-bottom-nav'
import { SupportBubble } from '@/features/support/Components/SupportBubble'
import { isSupportEnabled } from '@/lib/support'
import { ServiceTypeProvider } from '@/components/service-type-context'
import { TypeKeyProvider } from '@/components/type-key-context'
import { LicenseExpiryProvider } from '@/components/license-expiry-context'
import {
  LICENSE_TOKEN_MAX_AGE_DAYS,
  LICENSE_TOKEN_WARN_AGE_DAYS,
  verifyLicenseToken,
} from '@/lib/license/token'
import { db } from '@/lib/db'
import { isDemoMode } from '@/lib/demo'
import { isTireHotelEnabled } from '@/features/tire-hotel/Lib/tireHotelSettings'
import { findLookupConnection } from '@/features/integrations/Lib/vehicle-lookup'
import { isAiConfigured } from '@/features/integrations/Lib/ai'
import { WORKSHOP_CHAT_ENABLED } from '@/features/ai/constants'
import { getManifest } from '@/integrations/registry'
import { PlateLookupProvider } from '@/components/plate-lookup-context'
import { PermissionsProvider } from '@/components/permissions-context'
import { PlateLookupCommand } from '@/features/vehicles/Components/PlateLookupCommand'
import { OPEN_SERVICE_STATUSES } from '@/lib/service-record'
import { countUnreadMessages } from '@/features/messaging/Lib/unreadCount'
import { addZonedDays, safeTimeZone, startOfZonedDay } from '@/lib/timezone'
import { technicianIdsForUser } from '@/features/time-tracking/Lib/timeEntries'
import { TimeClockProvider } from '@/features/time-tracking/Components/TimeClockProvider'
import { RealtimeProvider } from '@/features/realtime/RealtimeProvider'
import { SaveShortcutListener } from '@/components/save-shortcut-listener'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const data = await getLayoutData()
  // Render the sidebar in its saved state from the first paint: without this
  // the server always renders it expanded, and collapsed-sidebar users get a
  // ~300px layout shift after hydration (which also mismeasured the
  // dashboard grid).
  const sidebarOpen = (await cookies()).get('sidebar_state')?.value !== 'false'

  if (data.status === 'unauthenticated') redirect('/auth/sign-in')
  if (data.status === 'no-organization') redirect('/onboarding')

  // Check email verification requirement (super admins bypass this)
  if (!data.isSuperAdmin && !data.emailVerified) {
    const verificationSetting = await db.systemSetting.findUnique({
      where: { key: 'email.verificationRequired' },
      select: { value: true },
    })
    if (verificationSetting?.value === 'true') {
      redirect('/auth/verify-email')
    }
  }

  const features = await getFeatures(data.organizationId)
  const showWhiteLabelCta = !isCloudMode() && !features.brandingRemoved && !isDemoMode
  // Cloud only, and off until a platform admin turns it on. Resolved here so
  // the widget's code never reaches a self-hosted install's page.
  const supportEnabled = await isSupportEnabled()

  // Tire hotel is opt-in, so the nav entry only exists once a workshop has
  // switched the module on.
  const tireHotelEnabled = await isTireHotelEnabled(data.organizationId)

  // The assistant link appears only when a provider is connected and the
  // plan includes AI, the same rule as every AI button in the app.
  const aiEnabled =
    WORKSHOP_CHAT_ENABLED &&
    features.ai &&
    (await isAiConfigured(data.organizationId).catch(() => false))

  // Read here so the first paint already knows, and a hint that was dismissed
  // months ago never flashes up before the client can suppress it.
  const hintRows = await db.appSetting.findMany({
    where: {
      organizationId: data.organizationId,
      key: { in: [SETTING_KEYS.FEATURE_HINTS_SEEN, SETTING_KEYS.FEATURE_HINTS_PENDING] },
    },
    select: { key: true, value: true },
  })
  const hintValues = new Map(hintRows.map((row) => [row.key, row.value]))
  const seenHints = parseHintIds(hintValues.get(SETTING_KEYS.FEATURE_HINTS_SEEN))
  const pendingHints = parseHintIds(hintValues.get(SETTING_KEYS.FEATURE_HINTS_PENDING))

  // Determine which subjects the user can access (for sidebar visibility)
  const isOwnerOrAdmin =
    data.role === 'owner' || data.role === 'admin' || data.role === 'super_admin'
  const allSubjects = Object.values(PermissionSubject)
  let visibleSubjects: string[] = allSubjects

  // Read once: the role name, the home panel and the sidebar visibility all
  // come from the same membership. Owners and admins may have none, which is
  // why the built-in role word is the fallback below.
  const membership = await getCachedMembership(data.userId)
  const tNav = await getTranslations('navigation')

  /**
   * Whether this account can reach anything at all.
   *
   * Kept separate from what the sidebar shows, because the two answer
   * different questions and conflating them is what made a roleless account
   * look like a broken product: the nav offered every screen and every screen
   * refused, one at a time.
   */
  let hasAnyAccess = true
  /** Whether the plate lookup may offer to add a vehicle it did not find. */
  let canCreateVehicles = true
  /**
   * What the quick-create menu may offer. Read access is not enough: creating
   * a record is its own permission, and offering the entry anyway turns the
   * menu into a list of refusals.
   */
  let creatableSubjects: string[] = isOwnerOrAdmin ? allSubjects : []
  let canManageSettings = isOwnerOrAdmin

  if (!isOwnerOrAdmin) {
    if (!membership?.roleId) {
      /**
       * A member with no role at all.
       *
       * `withAuth` refuses every permissioned action for these accounts, so
       * offering the whole application would be the sidebar of refusals this
       * screen was built to replace — and the team page already promises the
       * opposite in as many words: "Without a role, this member cannot do
       * anything." An invitation may still be sent without a role, so this
       * account can be created at any time.
       *
       * On an install that already holds one, that person now lands here
       * instead of on a broken-looking app, and an owner or an admin gives
       * them a role. That is the same end state the action layer arrived at.
       */
      visibleSubjects = []
      canCreateVehicles = false
      hasAnyAccess = false
    } else {
      const userPermissions = membership?.customRole?.permissions ?? []
      visibleSubjects = allSubjects.filter((subject) =>
        hasPermission(userPermissions, {
          action: PermissionAction.READ,
          subject: subject as PermissionSubject,
        })
      )
      canCreateVehicles = hasPermission(userPermissions, {
        action: PermissionAction.CREATE,
        subject: PermissionSubject.VEHICLES,
      })
      creatableSubjects = allSubjects.filter((subject) =>
        hasPermission(userPermissions, {
          action: PermissionAction.CREATE,
          subject: subject as PermissionSubject,
        })
      )
      canManageSettings = hasPermission(userPermissions, {
        action: PermissionAction.MANAGE,
        subject: PermissionSubject.SETTINGS,
      })
      // A role that grants nothing readable. Every page behind the nav would
      // answer "Your role does not allow this", so say it once instead.
      hasAnyAccess = visibleSubjects.length > 0

      // The wash desk has customers and vehicles in its own order form, not as
      // separate directories: those directories carry the whole workshop's
      // history and would show mechanics and brakes work.
      if (membership?.customRole?.homePanel === 'wash') {
        visibleSubjects = visibleSubjects.filter(
          (subject) => subject !== PermissionSubject.CUSTOMERS && subject !== PermissionSubject.VEHICLES
        )
      }
    }
  }

  if (!hasAnyAccess) {
    const org = data.organizations.find((o) => o.id === data.organizationId)
    return <NoAccess organizationName={org?.name ?? ''} />
  }

  // What the top bar and the sidebar call this person. A custom role keeps its
  // own name ("Mecánico", "Encargado de lavadero"); the built-in tiers fall
  // back to the words the sidebar already uses.
  const roleName =
    membership?.customRole?.name ??
    (data.isSuperAdmin
      ? tNav('sidebar.superAdmin')
      : data.role === 'owner'
        ? tNav('sidebar.roles.owner')
        : data.role === 'admin'
          ? tNav('sidebar.roles.admin')
          : tNav('sidebar.roles.member'))

  // Live work for the sidebar pills. Each is a count of things still in hand,
  // never a running total, so the numbers stay small enough to mean
  // something. Only the screens this role can see are counted at all.
  const timeZone = safeTimeZone(data.timezone)
  const endOfToday = startOfZonedDay(addZonedDays(new Date(), 1, timeZone), timeZone)
  const [openWorkOrders, activeInspections, dueReminders, unreadMessages] = await Promise.all([
    visibleSubjects.includes(PermissionSubject.WORK_ORDERS)
      ? db.serviceRecord.count({
          where: {
            organizationId: data.organizationId,
            status: { in: [...OPEN_SERVICE_STATUSES] },
          },
        })
      : 0,
    visibleSubjects.includes(PermissionSubject.INSPECTIONS)
      ? db.inspection.count({
          where: { organizationId: data.organizationId, status: 'in_progress' },
        })
      : 0,
    visibleSubjects.includes(PermissionSubject.VEHICLES)
      ? db.reminder.count({
          where: {
            organizationId: data.organizationId,
            isCompleted: false,
            dueDate: { lt: endOfToday },
          },
        })
      : 0,
    visibleSubjects.includes(PermissionSubject.CUSTOMERS)
      ? countUnreadMessages(data.organizationId)
      : 0,
  ])
  const sidebarCounts = {
    workOrders: openWorkOrders,
    inspections: activeInspections,
    reminders: dueReminders,
    messages: unreadMessages,
  }

  // Product announcements join the same queue as the hints a setting flip
  // raises, so only ever one card shows. They are worked out per request
  // rather than stored, because who may be told depends on the account
  // reading the page, not on anything written when the feature shipped.
  const announcements = announcementsToShow({
    organizationCreatedAt: data.organizationCreatedAt,
    visibleSubjects: isOwnerOrAdmin ? undefined : visibleSubjects,
    features,
    seen: seenHints,
  })

  // Whether this account can clock in from the browser: only when somebody
  // has linked it to a technician row. Resolved here so the header pill and
  // the work order buttons know on first paint.
  const technicianIds = await technicianIdsForUser(data.organizationId, data.userId)

  // The header offers a plate lookup once a vehicle registry is connected.
  // Resolved here so the first paint knows, rather than a button appearing a
  // beat after the page does. Registries answer for road vehicles, so a marine
  // workshop is never offered one: the header button, the palette and its
  // shortcut all read this one flag.
  const lookupConnection =
    data.serviceType !== 'marine' &&
    features.integrations &&
    visibleSubjects.includes(PermissionSubject.VEHICLES)
      ? await findLookupConnection(data.organizationId)
      : null
  const plateLookupAvailable = lookupConnection !== null
  const plateLookupRegistry = lookupConnection
    ? (getManifest(lookupConnection.connectorId)?.name ?? null)
    : null

  // Licence notices for admins and owners. Both clocks come off the signed
  // token: the term itself, and how long since torqvoice.com last confirmed
  // it. An install with a key but nothing verifiable is told so, too.
  let daysUntilExpiry: number | null = null
  let unverifiedDaysLeft: number | null = null
  let licenseExpiryDismissed = false
  if (isOwnerOrAdmin && !isCloudMode()) {
    const licenceSettings = await db.appSetting.findMany({
      where: {
        organizationId: data.organizationId,
        key: { in: ['license.token', 'license.key', 'license.expiryDismissed'] },
      },
      select: { key: true, value: true },
    })
    const licenceMap = new Map(licenceSettings.map((s) => [s.key, s.value]))
    licenseExpiryDismissed = licenceMap.get('license.expiryDismissed') === 'true'
    const verification = verifyLicenseToken(licenceMap.get('license.token'), data.organizationId)
    if (verification.status === 'valid') {
      daysUntilExpiry = verification.daysUntilExpiry
      if (verification.ageDays !== null && verification.ageDays >= LICENSE_TOKEN_WARN_AGE_DAYS) {
        unverifiedDaysLeft = Math.max(0, LICENSE_TOKEN_MAX_AGE_DAYS - verification.ageDays)
      }
    } else if (verification.status === 'stale') {
      unverifiedDaysLeft = 0
    } else if (verification.status === 'expired') {
      daysUntilExpiry = verification.daysUntilExpiry
    }
  }

  return (
    <ServiceTypeProvider serviceType={data.serviceType}>
      <TypeKeyProvider enabled={data.typeKeyEnabled}>
        <LicenseExpiryProvider
          daysUntilExpiry={daysUntilExpiry}
          unverifiedDaysLeft={unverifiedDaysLeft}
          dismissed={licenseExpiryDismissed}
        >
          <WhiteLabelCtaProvider show={showWhiteLabelCta}>
            {/* Accent line along the very top of the viewport — the card hairline at
        page scale: primary on the left, gone by the far edge. Marks where the
        app begins against the browser chrome. */}
            <div
              aria-hidden
              className="pointer-events-none fixed inset-x-0 top-0 z-50 h-px bg-linear-to-r from-primary via-primary/35 to-transparent"
            />
            {/* Watches for a notice posted while this page is already open. Here
              rather than beside the banner because the socket authenticates on
              the session cookie, which the sign-in page does not have. */}
            <BroadcastLive />
            {/* The demo banner already occupies the header, and demo image tags
        (demo-abc1234) are not versions a visitor should be notified about. */}
            {!isDemoMode && (
              <UpdateBanner
                currentVersion={process.env.APP_VERSION || 'development'}
                lastSeenVersion={data.lastSeenVersion}
                shownVersion={data.updateBannerVersion}
                shownAt={data.updateBannerShownAt?.toISOString() ?? null}
                releaseNotesUrl={
                  process.env.RELEASE_NOTES_URL || 'https://github.com/Torqvoice/torqvoice/releases'
                }
              />
            )}
            <SidebarProvider
              key={data.organizationId}
              defaultOpen={sidebarOpen}
              style={
                {
                  '--sidebar-width': '19rem',
                } as React.CSSProperties
              }
            >
              <DateSettingsProvider
                dateFormat={data.dateFormat}
                timeFormat={data.timeFormat}
                timezone={data.timezone}
                weekStartDay={data.weekStartDay}
              >
                <CurrencySettingsProvider
                  currencyCode={data.currencyCode}
                  currencyFormat={data.currencyFormat}
                >
                  <ConfirmProvider>
                    <PlateLookupProvider
                      value={{
                        available: plateLookupAvailable,
                        canCreate: canCreateVehicles,
                        registryName: plateLookupRegistry,
                      }}
                    >
                      <FeatureHintProvider
                        initialSeen={seenHints}
                        pending={[...pendingHints, ...announcements]}
                      >
                        {/* One socket for the whole app: record changes, who
                          else is on a record, and the older workshop-wide
                          channels the remaining pages still read. */}
                        <RealtimeProvider>
                          <TimeClockProvider technicianIds={technicianIds}>
                            <SaveShortcutListener />
                            <AppSidebar
                              companyLogo={data.companyLogo}
                              organizations={data.organizations}
                              activeOrgId={data.organizationId}
                              isSuperAdmin={data.isSuperAdmin}
                              features={features}
                              tireHotelEnabled={tireHotelEnabled}
                              aiEnabled={aiEnabled}
                              visibleSubjects={visibleSubjects}
                              announcement={announcements[0] ?? null}
                              isAdminOrOwner={isOwnerOrAdmin}
                              counts={sidebarCounts}
                              isTechnician={technicianIds.length > 0}
                              roleName={roleName}
                            />
                            <SidebarInset>
                              {/* A flex column with a real height, so the `flex-1` every
                          page already writes on its wrapper actually resolves.
                          Without it a page that wants to fill the window (the
                          work board's week timeline) stopped at its content and
                          left the rest of the screen blank. */}
                              <div className="flex min-h-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
                                <PermissionsProvider
                                  creatableSubjects={creatableSubjects}
                                  canManageSettings={canManageSettings}
                                  roleName={roleName}
                                >
                                  {children}
                                </PermissionsProvider>
                              </div>
                            </SidebarInset>
                            <SearchCommand />
                            <PlateLookupCommand />
                            {isOwnerOrAdmin && <NotificationInitializer />}
                            <OnlineTracker />
                            <InstallBanner />
                          </TimeClockProvider>
                        </RealtimeProvider>
                      </FeatureHintProvider>
                    </PlateLookupProvider>
                  </ConfirmProvider>
                </CurrencySettingsProvider>
              </DateSettingsProvider>
            </SidebarProvider>
            <MobileBottomNav
              isSuperAdmin={data.isSuperAdmin}
              tireHotelEnabled={tireHotelEnabled}
              visibleSubjects={visibleSubjects}
            />
            {supportEnabled && <SupportBubble />}
          </WhiteLabelCtaProvider>
        </LicenseExpiryProvider>
      </TypeKeyProvider>
    </ServiceTypeProvider>
  )
}
