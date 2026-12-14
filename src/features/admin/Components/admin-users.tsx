'use client'

import { useTableKeyboardNav } from '@/hooks/use-table-keyboard-nav'
import { interactiveRow } from '@/lib/interactive-row'
import { useDebouncedSearch } from '@/hooks/use-debounced-search'

import { useCallback, useState, useTransition } from 'react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { useConfirm } from '@/components/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DataTablePagination } from '@/components/data-table-pagination'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BadgeCheck,
  Building2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react'
import { useFormatDate } from '@/lib/use-format-date'
import { toggleSuperAdmin } from '../Actions/toggleSuperAdmin'
import { deleteUser } from '../Actions/deleteUser'
import { EditUserDialog } from './edit-user-dialog'

type UserRow = {
  id: string
  name: string
  email: string
  phone: string | null
  isSuperAdmin: boolean
  emailVerified: boolean
  createdAt: string
  lastSeen: string | null
  organizationCount: number
}

function OnlineDot({ lastSeen }: { lastSeen: string | null }) {
  if (!lastSeen) return null
  const isOnline = Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000
  if (!isOnline) return null
  return (
    <span className="relative flex h-2 w-2" title="Online">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
    </span>
  )
}

type PaginatedData = {
  users: UserRow[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export function AdminUsers({
  data,
  search,
  sortBy,
  sortOrder,
}: {
  data: PaginatedData
  search: string
  sortBy: string
  sortOrder: 'asc' | 'desc'
}) {
  const t = useTranslations('admin')
  const tCommon = useTranslations('common')
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const confirm = useConfirm()
  const { formatDate, formatDateTime } = useFormatDate()
  const [isPending, startTransition] = useTransition()
  const [editingUser, setEditingUser] = useState<UserRow | null>(null)
  const tableNav = useTableKeyboardNav()

  const navigate = useCallback(
    (params: Record<string, string | number | undefined>) => {
      const newParams = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === '') {
          newParams.delete(key)
        } else {
          newParams.set(key, String(value))
        }
      }
      if (!('page' in params) && 'search' in params) {
        newParams.delete('page')
      }
      startTransition(() => {
        router.push(`${pathname}?${newParams.toString()}`)
      })
    },
    [router, pathname, searchParams]
  )

  // Live search: filters as you type, no Enter required. Submitting the
  // form (Enter) commits immediately, bypassing the debounce.
  const {
    value: searchInput,
    setValue: setSearchInput,
    commitNow: handleSearch,
  } = useDebouncedSearch(search, (term) => navigate({ search: term }))

  const handleSort = useCallback(
    (column: string) => {
      const newOrder = sortBy === column && sortOrder === 'asc' ? 'desc' : 'asc'
      navigate({ sortBy: column, sortOrder: newOrder, page: undefined })
    },
    [navigate, sortBy, sortOrder]
  )

  const SortIcon = ({ column }: { column: string }) => {
    if (sortBy !== column) return <ArrowUpDown className="ml-1 h-3 w-3 opacity-50" />
    return sortOrder === 'asc' ? (
      <ArrowUp className="ml-1 h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 h-3 w-3" />
    )
  }

  const handleToggleSuperAdmin = async (user: UserRow) => {
    const action = user.isSuperAdmin ? 'demote' : 'promote'
    const confirmed = await confirm({
      title: action === 'promote' ? t('users.promoteTitle') : t('users.demoteTitle'),
      description:
        action === 'promote'
          ? t('users.promoteConfirm', { name: user.name })
          : t('users.demoteConfirm', { name: user.name }),
      confirmLabel: action === 'promote' ? t('users.promote') : t('users.demote'),
      destructive: action === 'demote',
    })

    if (!confirmed) return

    startTransition(async () => {
      const result = await toggleSuperAdmin({
        userId: user.id,
        isSuperAdmin: !user.isSuperAdmin,
      })

      if (result.success) {
        toast.success(action === 'promote' ? t('users.promotedSuccess') : t('users.demotedSuccess'))
        router.refresh()
      } else {
        toast.error(result.error ?? t('users.failedUpdate'))
      }
    })
  }

  const handleDeleteUser = async (user: UserRow) => {
    const confirmed = await confirm({
      title: t('users.deleteTitle'),
      description: t('users.deleteConfirm', { name: user.name, email: user.email }),
      confirmLabel: t('users.delete'),
      destructive: true,
    })

    if (!confirmed) return

    startTransition(async () => {
      const result = await deleteUser({ userId: user.id })
      if (result.success) {
        toast.success(t('users.deletedSuccess'))
        router.refresh()
      } else {
        toast.error(result.error ?? t('users.failedDelete'))
      }
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 items-center gap-2">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t('users.searchPlaceholder')}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-9 pl-9"
            {...tableNav.searchInputProps}
          />
        </form>
        {isPending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      {/* Card list (phones + small tablets) */}
      <div className="space-y-2 md:hidden">
        {data.users.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            {search ? t('users.noResults') : t('users.noUsers')}
          </div>
        ) : (
          data.users.map((user) => (
            <div
              key={user.id}
              className="flex items-start gap-3 rounded-xl border bg-card p-3 shadow-sm"
            >
              <div className="bg-primary/10 text-primary ring-primary/15 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-1">
                {user.name?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => router.push(`/admin/users/${user.id}`)}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 text-sm font-semibold leading-snug break-words">
                    {user.name}
                  </span>
                  {user.isSuperAdmin ? (
                    <Badge variant="default" className="shrink-0 gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      {t('users.superAdmin')}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="shrink-0">
                      {t('users.user')}
                    </Badge>
                  )}
                </div>
                <span className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <span className="min-w-0 break-all">{user.email}</span>
                  {user.emailVerified && (
                    <span title={t('users.emailVerified')}>
                      <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                    </span>
                  )}
                </span>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {t('users.orgs')}: {user.organizationCount}
                  </span>
                  <span>{formatDate(user.createdAt)}</span>
                  {user.lastSeen &&
                  Date.now() - new Date(user.lastSeen).getTime() < 5 * 60 * 1000 ? (
                    <span className="flex items-center gap-1.5">
                      <OnlineDot lastSeen={user.lastSeen} />
                      <span className="text-green-600 dark:text-green-400">
                        {t('users.online')}
                      </span>
                    </span>
                  ) : (
                    user.lastSeen && <span>{formatDateTime(user.lastSeen)}</span>
                  )}
                </div>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 shrink-0 rounded-full"
                    disabled={isPending}
                    aria-label={t('common.openMenu')}
                  >
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem className="py-2.5" onClick={() => setEditingUser(user)}>
                    <Pencil className="mr-2 h-4 w-4" />
                    {tCommon('buttons.edit')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="py-2.5"
                    onClick={() => handleToggleSuperAdmin(user)}
                  >
                    {user.isSuperAdmin ? (
                      <>
                        <ShieldOff className="mr-2 h-4 w-4" />
                        {t('users.demoteFromSuperAdmin')}
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="mr-2 h-4 w-4" />
                        {t('users.promoteToSuperAdmin')}
                      </>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleDeleteUser(user)}
                    className="text-destructive focus:text-destructive py-2.5"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    {t('users.deleteUser')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))
        )}
      </div>

      {/* Table (md and up) - only the rows scroll */}
      <div
        className="hidden min-h-0 flex-1 flex-col overflow-hidden rounded-lg border md:flex"
        {...tableNav.containerProps}
      >
        <Table className="table-fixed text-xs" containerClassName="min-h-0 flex-1 overflow-x-hidden">
          <TableHeader sticky>
            <TableRow>
              <TableHead className="w-[13%]">
                <button
                  type="button"
                  className="flex items-center whitespace-normal text-left hover:text-foreground"
                  onClick={() => handleSort('name')}
                >
                  {t('users.name')}
                  <SortIcon column="name" />
                </button>
              </TableHead>
              <TableHead className="w-[25%]">
                <button
                  type="button"
                  className="flex items-center whitespace-normal text-left hover:text-foreground"
                  onClick={() => handleSort('email')}
                >
                  {t('users.email')}
                  <SortIcon column="email" />
                </button>
              </TableHead>
              <TableHead className="w-[15%]">
                <button
                  type="button"
                  className="flex items-center whitespace-normal text-left hover:text-foreground"
                  onClick={() => handleSort('isSuperAdmin')}
                >
                  {t('users.role')}
                  <SortIcon column="isSuperAdmin" />
                </button>
              </TableHead>
              <TableHead className="w-[7%] text-center">
                <span
                  className="inline-flex items-center justify-center"
                  title={t('users.orgs')}
                  aria-label={t('users.orgs')}
                  role="img"
                >
                  <Building2 className="h-4 w-4" />
                </span>
              </TableHead>
              <TableHead className="w-[12%]">
                <button
                  type="button"
                  className="flex items-center whitespace-normal text-left hover:text-foreground"
                  onClick={() => handleSort('createdAt')}
                >
                  {t('users.created')}
                  <SortIcon column="createdAt" />
                </button>
              </TableHead>
              <TableHead className="w-[22%]">
                <button
                  type="button"
                  className="flex items-center whitespace-normal text-left hover:text-foreground"
                  onClick={() => handleSort('lastSeen')}
                >
                  {t('users.lastSeen')}
                  <SortIcon column="lastSeen" />
                </button>
              </TableHead>
              <TableHead className="w-[6%] p-0" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                  {search ? t('users.noResults') : t('users.noUsers')}
                </TableCell>
              </TableRow>
            ) : (
              data.users.map((user) => (
                <TableRow
                  key={user.id}
                  className="cursor-pointer"
                  {...interactiveRow(() => router.push(`/admin/users/${user.id}`))}
                >
                  <TableCell className="font-medium">
                    <span className="block truncate" title={user.name}>
                      {user.name}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate" title={user.email}>
                        {user.email}
                      </span>
                      {user.emailVerified && (
                        <span className="shrink-0" title={t('users.emailVerified')}>
                          <BadgeCheck className="h-4 w-4 text-blue-500" />
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    {user.isSuperAdmin ? (
                      <Badge variant="default" className="min-w-0 max-w-full gap-1 text-[10px]">
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t('users.superAdmin')}</span>
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">
                        {t('users.user')}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-center">{user.organizationCount}</TableCell>
                  <TableCell>{formatDate(user.createdAt)}</TableCell>
                  <TableCell>
                    {user.lastSeen &&
                    Date.now() - new Date(user.lastSeen).getTime() < 5 * 60 * 1000 ? (
                      <span className="flex items-center gap-1.5">
                        <OnlineDot lastSeen={user.lastSeen} />
                        <span className="text-xs text-green-600 dark:text-green-400">
                          {t('users.online')}
                        </span>
                      </span>
                    ) : (
                      <span
                        className="block truncate text-xs text-muted-foreground"
                        title={user.lastSeen ? formatDateTime(user.lastSeen) : undefined}
                      >
                        {user.lastSeen ? formatDateTime(user.lastSeen) : '—'}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="p-0 text-center" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 xl:h-8 xl:w-8"
                          disabled={isPending}
                          aria-label={t('common.openMenu')}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setEditingUser(user)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          {tCommon('buttons.edit')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleToggleSuperAdmin(user)}>
                          {user.isSuperAdmin ? (
                            <>
                              <ShieldOff className="mr-2 h-4 w-4" />
                              {t('users.demoteFromSuperAdmin')}
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="mr-2 h-4 w-4" />
                              {t('users.promoteToSuperAdmin')}
                            </>
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleDeleteUser(user)}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t('users.deleteUser')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
        totalPages={data.totalPages}
        onNavigate={navigate}
      />

      <EditUserDialog
        user={editingUser}
        open={!!editingUser}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null)
        }}
      />
    </div>
  )
}
