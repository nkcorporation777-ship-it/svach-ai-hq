import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useSpecialties } from "@/hooks/useSpecialties"
import { websiteHref } from "@/lib/website"
import type { Tables } from "@/types/database"
import { useCreateLead, useUpdateLead } from "./hooks"
import { STATES, areasIn, citiesIn } from "./places"
import { PlaceSelect } from "./PlaceSelect"
import { VisitingCardPicker } from "./VisitingCardPicker"
import { uploadVisitingCard } from "./visitingCard"

const SOURCES = ["LinkedIn", "Upwork", "Cold Outreach", "Reference", "Walk-in"]
/** Dropdown entry that clears a choice (a Select item can't have an empty value). */
const NONE = "__none"

const optionalEmail = z.string().email("Enter a valid email").optional().or(z.literal(""))

/** Mirrors the DB constraints (DATABASE_SCHEMA.md `leads`) — practice_name
 * required, at least one contact method required. The DB is the real
 * enforcement; this just avoids a doomed round-trip. */
const schema = z
  .object({
    practice_name: z.string().min(1, "Required"),
    branch_count: z
      .string()
      .optional()
      .refine((v) => !v || (Number.isInteger(Number(v)) && Number(v) >= 1), {
        message: "Enter a whole number, 1 or more",
      }),
    contact_name: z.string().optional(),
    contact_email: optionalEmail,
    contact_phone: z.string().optional(),
    whatsapp_number: z.string().optional(),
    secondary_contact_name: z.string().optional(),
    secondary_contact_email: optionalEmail,
    secondary_contact_phone: z.string().optional(),
    website: z
      .string()
      .optional()
      .refine((v) => !v?.trim() || !!websiteHref(v), {
        message: "Enter a web address like abcdental.com",
      }),
    area: z.string().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    pincode: z
      .string()
      .optional()
      .refine((v) => !v?.trim() || /^[1-9]\d{5}$/.test(v.replace(/\s/g, "")), {
        message: "Enter a 6-digit pincode",
      }),
    specialty_id: z.string().optional(),
    source: z.string().optional(),
    value: z.string().optional().refine((v) => !v || Number(v) >= 0, {
      message: "Must be zero or more",
    }),
  })
  .refine((data) => [data.contact_email, data.contact_phone, data.whatsapp_number].some((v) => v?.trim()), {
    message: "Add an email, phone or WhatsApp number",
    path: ["contact_email"],
  })

type FormValues = z.infer<typeof schema>

function formValues(lead?: Tables<"leads">): FormValues {
  return {
    practice_name: lead?.practice_name ?? "",
    branch_count: lead?.branch_count != null ? String(lead.branch_count) : "",
    contact_name: lead?.contact_name ?? "",
    contact_email: lead?.contact_email ?? "",
    contact_phone: lead?.contact_phone ?? "",
    whatsapp_number: lead?.whatsapp_number ?? "",
    secondary_contact_name: lead?.secondary_contact_name ?? "",
    secondary_contact_email: lead?.secondary_contact_email ?? "",
    secondary_contact_phone: lead?.secondary_contact_phone ?? "",
    website: lead?.website ?? "",
    area: lead?.area ?? "",
    address: lead?.address ?? "",
    city: lead?.city ?? "",
    state: lead?.state ?? "",
    pincode: lead?.pincode ?? "",
    specialty_id: lead?.specialty_id ?? "",
    source: lead?.source ?? "",
    value: lead?.value != null ? String(lead.value) : "",
  }
}

/** A lead can already hold a source or area set elsewhere (e.g. "Website Chat"
 * from the voice agents); keep it selectable so editing doesn't drop it. */
function withCurrent(options: string[], current: string | null | undefined) {
  return current && !options.includes(current) ? [current, ...options] : options
}

const SIDES = ["Front", "Back"] as const
type Side = (typeof SIDES)[number]
/** A newly chosen picture, or that the saved one was removed. */
type CardChange = { file: File | null; removed: boolean }
const UNCHANGED: CardChange = { file: null, removed: false }

/** New lead when `lead` is omitted, otherwise edits that lead. */
export function LeadFormDialog({
  lead,
  open,
  onOpenChange,
}: {
  lead?: Tables<"leads">
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: specialties } = useSpecialties()
  const createLead = useCreateLead()
  const updateLead = useUpdateLead()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: formValues(lead) })

  const [cards, setCards] = useState<Record<Side, CardChange>>({ Front: UNCHANGED, Back: UNCHANGED })
  const savedCards: Record<Side, string | null> = {
    Front: lead?.visiting_card_path ?? null,
    Back: lead?.visiting_card_back_path ?? null,
  }
  const [saveError, setSaveError] = useState<string | null>(null)

  function clearCard() {
    setCards({ Front: UNCHANGED, Back: UNCHANGED })
    setSaveError(null)
  }

  // Editing always starts from what is saved, not from an abandoned edit.
  useEffect(() => {
    if (open && lead) {
      reset(formValues(lead))
      clearCard()
    }
    // Only when the dialog opens: a background refetch must not wipe typing.
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function onSubmit(values: FormValues) {
    setSaveError(null)
    try {
      const cardPath = async (side: Side) => {
        const { file, removed } = cards[side]
        if (file) return uploadVisitingCard(file)
        return removed ? null : savedCards[side]
      }
      const [front, back] = await Promise.all(SIDES.map(cardPath))

      const text = (v: string | undefined) => v?.trim() || null
      const fields = {
        practice_name: values.practice_name.trim(),
        branch_count: values.branch_count ? Number(values.branch_count) : null,
        contact_name: text(values.contact_name),
        contact_email: text(values.contact_email),
        contact_phone: text(values.contact_phone),
        whatsapp_number: text(values.whatsapp_number),
        secondary_contact_name: text(values.secondary_contact_name),
        secondary_contact_email: text(values.secondary_contact_email),
        secondary_contact_phone: text(values.secondary_contact_phone),
        website: text(values.website),
        area: values.area || null,
        address: text(values.address),
        city: text(values.city),
        state: values.state || null,
        pincode: values.pincode?.replace(/\s/g, "") || null,
        specialty_id: values.specialty_id || null,
        source: values.source || null,
        value: values.value ? Number(values.value) : null,
        visiting_card_path: front,
        visiting_card_back_path: back,
      }
      if (lead) await updateLead.mutateAsync({ id: lead.id, changes: fields })
      else await createLead.mutateAsync(fields)

      reset(formValues())
      clearCard()
      onOpenChange(false)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : (err as { message?: string }).message ?? "Couldn't save the lead.")
    }
  }

  /** The Select also reports "" while it initialises; ignore that. */
  function pick(field: "specialty_id" | "source") {
    return (v: string) => {
      if (v) setValue(field, v === NONE ? "" : v)
    }
  }

  const state = watch("state") ?? ""
  const city = watch("city") ?? ""

  /** Picking a different state or city empties what was chosen under the old one. */
  function pickState(v: string) {
    const previous = getValues("state")
    setValue("state", v)
    if (previous && previous !== v) {
      setValue("city", "")
      setValue("area", "")
    }
  }
  function pickCity(v: string) {
    const previous = getValues("city")
    setValue("city", v)
    if (previous && previous !== v) setValue("area", "")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{lead ? "Edit Lead" : "New Lead"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="practice_name">Practice name</Label>
            <Input id="practice_name" {...register("practice_name")} />
            {errors.practice_name && (
              <p className="text-xs text-status-error">{errors.practice_name.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="branch_count">Number of branches</Label>
            <Input
              id="branch_count"
              type="number"
              step="1"
              min="1"
              inputMode="numeric"
              className="no-spinner"
              {...register("branch_count")}
            />
            {errors.branch_count && <p className="text-xs text-status-error">{errors.branch_count.message}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contact_name">Contact name</Label>
            <Input id="contact_name" {...register("contact_name")} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contact_email">Contact email</Label>
            <Input id="contact_email" type="email" {...register("contact_email")} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contact_phone">Contact phone</Label>
            <Input id="contact_phone" type="tel" {...register("contact_phone")} />
            {errors.contact_email && (
              <p className="text-xs text-status-error">{errors.contact_email.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="whatsapp_number">WhatsApp number</Label>
            <Input id="whatsapp_number" type="tel" {...register("whatsapp_number")} />
          </div>

          <fieldset className="flex flex-col gap-4 border-t border-border pt-4">
            <legend className="pr-2 text-xs text-muted-foreground">Contact 2 (optional)</legend>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="secondary_contact_name">Contact 2 name</Label>
              <Input id="secondary_contact_name" {...register("secondary_contact_name")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="secondary_contact_email">Contact 2 email</Label>
              <Input id="secondary_contact_email" type="email" {...register("secondary_contact_email")} />
              {errors.secondary_contact_email && (
                <p className="text-xs text-status-error">{errors.secondary_contact_email.message}</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="secondary_contact_phone">Contact 2 phone</Label>
              <Input id="secondary_contact_phone" type="tel" {...register("secondary_contact_phone")} />
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5 border-t border-border pt-4">
            <Label>Visiting card</Label>
            {SIDES.map((side) => (
              <VisitingCardPicker
                key={side}
                side={side}
                file={cards[side].file}
                savedPath={cards[side].removed ? null : savedCards[side]}
                onPick={(file) => setCards((c) => ({ ...c, [side]: { file, removed: false } }))}
                onRemove={() => setCards((c) => ({ ...c, [side]: { file: null, removed: true } }))}
              />
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="website">Website</Label>
            <Input id="website" inputMode="url" placeholder="abcdental.com" {...register("website")} />
            {errors.website && <p className="text-xs text-status-error">{errors.website.message}</p>}
          </div>

          <PlaceSelect
            id="state"
            label="State"
            value={state}
            options={STATES}
            clearable={!!lead}
            onPick={pickState}
          />

          <PlaceSelect
            key={`city-${state}`}
            id="city"
            label="City"
            value={city}
            options={citiesIn(state)}
            waitingFor={state ? undefined : "Select a state first"}
            clearable={!!lead}
            allowOther
            onPick={pickCity}
            onType={(v) => setValue("city", v)}
          />

          <PlaceSelect
            key={`area-${areasIn(city).length > 0}`}
            id="area"
            label="Area"
            value={watch("area") ?? ""}
            options={areasIn(city)}
            waitingFor={city ? undefined : "Select a city first"}
            clearable={!!lead}
            allowOther
            onPick={(v) => setValue("area", v)}
            onType={(v) => setValue("area", v)}
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="address">Address</Label>
            <Textarea id="address" rows={2} {...register("address")} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pincode">Pincode</Label>
            <Input id="pincode" inputMode="numeric" maxLength={7} {...register("pincode")} />
            {errors.pincode && <p className="text-xs text-status-error">{errors.pincode.message}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Specialty</Label>
            <Select value={watch("specialty_id") ?? ""} onValueChange={pick("specialty_id")}>
              <SelectTrigger>
                <SelectValue placeholder="Select a specialty" />
              </SelectTrigger>
              <SelectContent>
                {lead && <SelectItem value={NONE}>None</SelectItem>}
                {specialties?.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Source</Label>
            <Select value={watch("source") ?? ""} onValueChange={pick("source")}>
              <SelectTrigger>
                <SelectValue placeholder="Select a source" />
              </SelectTrigger>
              <SelectContent>
                {lead && <SelectItem value={NONE}>None</SelectItem>}
                {withCurrent(SOURCES, lead?.source).map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="value">Deal value</Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                ₹
              </span>
              <Input
                id="value"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                className="no-spinner pl-6"
                {...register("value")}
              />
            </div>
            {errors.value && <p className="text-xs text-status-error">{errors.value.message}</p>}
          </div>

          {saveError && <p className="text-xs text-status-error">{saveError}</p>}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : lead ? "Save changes" : "Create Lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
