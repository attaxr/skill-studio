'use client';

import { ChevronDown } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from '@ui-sdk/react/select';
import { cn } from '@/lib/utils';

export interface Choice {
  value: string;
  label: string;
}

interface ChoiceSelectProps {
  items: readonly Choice[];
  value: string;
  onValueChange: (value: string) => void;
  'aria-label'?: string;
  disabled?: boolean;
  className?: string;
}

/** One choice from a popup list. Put it in a Field for a visible label, or pass aria-label. */
export function ChoiceSelect({ items, value, onValueChange, disabled, className, ...rest }: ChoiceSelectProps) {
  return (
    <Select
      items={[...items]}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
    >
      <SelectTrigger aria-label={rest['aria-label']} className={cn('w-full justify-between', className)}>
        <SelectValue className="truncate" />
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </SelectTrigger>
      <SelectContent className="min-w-(--anchor-width)">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <SelectItemIndicator />
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
