import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/** Dropdown entries that aren't a place (a Select item can't have an empty value). */
const NONE = "__none"
const OTHER = "__other"

/** One step of State → City → Area. With no list to offer it is a plain text
 * box; `waitingFor` greys it out until the step above is filled. */
export function PlaceSelect({
  id,
  label,
  value,
  options,
  waitingFor,
  clearable,
  allowOther,
  onPick,
  onType,
}: {
  id: string
  label: string
  value: string
  options: string[]
  waitingFor?: string
  clearable: boolean
  allowOther?: boolean
  onPick: (value: string) => void
  onType?: (value: string) => void
}) {
  const [typing, setTyping] = useState(false)
  // A value saved earlier stays visible even if it isn't in this list.
  const waiting = !!waitingFor && !value && !typing
  const freeText = !waiting && options.length === 0
  const shown = value && !options.includes(value) ? [value, ...options] : options

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {freeText ? (
        <Input id={id} value={value} onChange={(e) => onType?.(e.target.value)} />
      ) : (
        <Select
          value={typing ? OTHER : value}
          disabled={waiting}
          onValueChange={(v) => {
            // The Select also reports "" while it initialises; ignore that.
            if (!v) return
            setTyping(v === OTHER)
            onPick(v === OTHER || v === NONE ? "" : v)
          }}
        >
          <SelectTrigger id={id}>
            <SelectValue placeholder={waiting ? waitingFor : `Select ${label.toLowerCase()}`} />
          </SelectTrigger>
          <SelectContent>
            {clearable && <SelectItem value={NONE}>None</SelectItem>}
            {shown.map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
            {allowOther && <SelectItem value={OTHER}>Other (type it)</SelectItem>}
          </SelectContent>
        </Select>
      )}
      {typing && !freeText && (
        <Input
          aria-label={`${label} name`}
          placeholder={`Type the ${label.toLowerCase()}`}
          autoFocus
          value={value}
          onChange={(e) => onType?.(e.target.value)}
        />
      )}
    </div>
  )
}
