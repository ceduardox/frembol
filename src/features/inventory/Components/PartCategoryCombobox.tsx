'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export function PartCategoryCombobox({
  id,
  value,
  categories,
  onChange,
  placeholder,
  disabled = false,
  className,
}: {
  id?: string
  value: string | null
  categories: string[]
  onChange: (value: string) => void
  placeholder: string
  disabled?: boolean
  className?: string
}) {
  const t = useTranslations('inventory.form')
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const current = value ?? ''
  const trimmed = search.trim()
  const canCreate =
    trimmed.length > 0 &&
    !categories.some((category) => category.toLowerCase() === trimmed.toLowerCase())

  const select = (category: string) => {
    onChange(category)
    setSearch('')
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'h-7 w-full justify-between px-2 text-xs font-normal',
            className
          )}
        >
          <span className={cn('truncate', !current && 'text-muted-foreground')}>
            {current || placeholder}
          </span>
          <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-56 p-0"
        align="start"
      >
        <Command>
          <CommandInput
            placeholder={t('categorySearch')}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {trimmed ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onClick={() => select(trimmed)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('categoryCreate', { name: trimmed })}
                </button>
              ) : (
                <span className="text-muted-foreground px-2 py-2 text-xs">
                  {t('categoryNone')}
                </span>
              )}
            </CommandEmpty>
            <CommandGroup>
              {categories.map((category) => (
                <CommandItem key={category} value={category} onSelect={() => select(category)}>
                  <Check
                    className={cn(
                      'mr-2 h-3.5 w-3.5',
                      current === category ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {category}
                </CommandItem>
              ))}
              {canCreate && (
                <CommandItem value={`create:${trimmed}`} onSelect={() => select(trimmed)}>
                  <Plus className="mr-2 h-3.5 w-3.5" />
                  {t('categoryCreate', { name: trimmed })}
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
