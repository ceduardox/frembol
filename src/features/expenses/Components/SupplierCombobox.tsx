'use client'

import { useState } from 'react'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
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

export interface SupplierOption {
  id: string
  name: string
}

export function SupplierCombobox({
  id,
  value,
  suppliers,
  onChange,
  onCreate,
  placeholder,
  disabled = false,
  className,
}: {
  id?: string
  value: string
  suppliers: SupplierOption[]
  onChange: (id: string) => void
  onCreate: (name: string) => Promise<SupplierOption | null>
  placeholder: string
  disabled?: boolean
  className?: string
}) {
  const t = useTranslations('expenses')
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const selected = suppliers.find((supplier) => supplier.id === value)
  const trimmed = search.trim()
  const canCreate =
    trimmed.length > 0 &&
    !suppliers.some((supplier) => supplier.name.toLowerCase() === trimmed.toLowerCase())

  const select = (id: string) => {
    onChange(id)
    setSearch('')
    setOpen(false)
  }

  const create = async (name: string) => {
    if (creating) return
    setCreating(true)
    try {
      const saved = await onCreate(name)
      if (saved) select(saved.id)
    } finally {
      setCreating(false)
    }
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
          className={cn('w-full justify-between px-3 font-normal', className)}
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>
            {selected?.name || placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-60 p-0"
        align="start"
      >
        <Command>
          <CommandInput
            placeholder={placeholder}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {trimmed ? (
                <button
                  type="button"
                  disabled={creating}
                  className="hover:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm disabled:opacity-50"
                  onClick={() => void create(trimmed)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('supplierCreate', { name: trimmed })}
                </button>
              ) : (
                <span className="text-muted-foreground block px-2 py-2 text-xs">
                  {placeholder}
                </span>
              )}
            </CommandEmpty>
            <CommandGroup>
              {suppliers.map((supplier) => (
                <CommandItem
                  key={supplier.id}
                  value={supplier.name}
                  onSelect={() => select(supplier.id)}
                >
                  <Check
                    className={cn(
                      'mr-2 h-3.5 w-3.5',
                      value === supplier.id ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {supplier.name}
                </CommandItem>
              ))}
              {canCreate && (
                <CommandItem
                  value={`create:${trimmed}`}
                  onSelect={() => void create(trimmed)}
                >
                  <Plus className="mr-2 h-3.5 w-3.5" />
                  {t('supplierCreate', { name: trimmed })}
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
