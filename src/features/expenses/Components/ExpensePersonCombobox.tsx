'use client'

import { useState } from 'react'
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

export function ExpensePersonCombobox({
  id,
  value,
  people,
  onChange,
  onCreate,
  placeholder,
  disabled = false,
  className,
}: {
  id?: string
  value: string
  people: string[]
  onChange: (value: string) => void
  onCreate: (name: string) => Promise<string | null>
  placeholder: string
  disabled?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const trimmed = search.trim()
  const canCreate =
    trimmed.length > 0 &&
    !people.some((name) => name.toLowerCase() === trimmed.toLowerCase())

  const select = (name: string) => {
    onChange(name)
    setSearch('')
    setOpen(false)
  }

  const create = async (name: string) => {
    if (creating) return
    setCreating(true)
    try {
      const saved = await onCreate(name)
      if (saved) select(saved)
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
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value || placeholder}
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
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50"
                  onClick={() => void create(trimmed)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {trimmed}
                </button>
              ) : (
                <span className="text-muted-foreground block px-2 py-2 text-xs">
                  {placeholder}
                </span>
              )}
            </CommandEmpty>
            <CommandGroup>
              {people.map((name) => (
                <CommandItem key={name} value={name} onSelect={() => select(name)}>
                  <Check
                    className={cn(
                      'mr-2 h-3.5 w-3.5',
                      value.toLowerCase() === name.toLowerCase()
                        ? 'opacity-100'
                        : 'opacity-0'
                    )}
                  />
                  {name}
                </CommandItem>
              ))}
              {canCreate && (
                <CommandItem
                  value={`create:${trimmed}`}
                  onSelect={() => void create(trimmed)}
                >
                  <Plus className="mr-2 h-3.5 w-3.5" />
                  {trimmed}
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
