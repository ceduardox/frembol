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
import { expenseCategories } from '../Schema/expenseSchema'

export function ExpenseCategoryCombobox({
  id,
  value,
  customCategories,
  onChange,
  placeholder,
  disabled = false,
}: {
  id?: string
  value: string
  customCategories: string[]
  onChange: (value: string) => void
  placeholder: string
  disabled?: boolean
}) {
  const t = useTranslations('expenses')
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const known = expenseCategories as readonly string[]
  const options = [
    ...expenseCategories.map((key) => ({ value: key, label: t(`categories.${key}`) })),
    ...[...new Set([...customCategories, value])]
      .filter((category) => category && !known.includes(category))
      .map((category) => ({ value: category, label: category })),
  ]
  const selected = options.find((option) => option.value === value)
  const trimmed = search.trim()
  const canCreate =
    trimmed.length > 0 &&
    !options.some(
      (option) =>
        option.label.toLowerCase() === trimmed.toLowerCase() ||
        option.value.toLowerCase() === trimmed.toLowerCase()
    )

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
          className="h-9 w-full justify-between font-normal"
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>
            {selected?.label || placeholder}
          </span>
          <ChevronsUpDown className="ml-1 h-4 w-4 shrink-0 opacity-50" />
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
                  className="hover:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm"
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
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={`${option.label} ${option.value}`}
                  onSelect={() => select(option.value)}
                >
                  <Check
                    className={cn(
                      'mr-2 h-3.5 w-3.5',
                      value === option.value ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {option.label}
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

