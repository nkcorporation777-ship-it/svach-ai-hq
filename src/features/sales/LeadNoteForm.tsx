import { useState, type FormEvent } from "react"
import { useAuth } from "@/app/providers/useAuth"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCreateActivity } from "@/hooks/useActivities"
import { logAudit } from "@/lib/audit"

/** What a hand-written entry can be about (`activities.type`). */
const KINDS = [
  { value: "note", label: "Note" },
  { value: "call", label: "Call" },
  { value: "meeting", label: "Meeting" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
]

/** Records what was discussed with a lead, or what's planned next. */
export function LeadNoteForm({ leadId }: { leadId: string }) {
  const { session } = useAuth()
  const createActivity = useCreateActivity("lead", leadId)
  const [kind, setKind] = useState("note")
  const [text, setText] = useState("")

  function save(e: FormEvent) {
    e.preventDefault()
    const content = text.trim()
    if (!content) return
    createActivity.mutate(
      // Without created_by an entry counts as AI-generated.
      { type: kind, content, created_by: session?.user.id ?? null },
      {
        onSuccess: () => {
          setText("")
          setKind("note")
          void logAudit({ action: "lead.note_added", entityType: "lead", entityId: leadId })
        },
      }
    )
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <Textarea
        aria-label="New note"
        rows={3}
        placeholder="What did you discuss, or what's next?"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select value={kind} onValueChange={(v) => v && setKind(v)}>
          <SelectTrigger aria-label="Kind of note">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {KINDS.map((k) => (
              <SelectItem key={k.value} value={k.value}>
                {k.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" size="sm" disabled={!text.trim() || createActivity.isPending}>
          {createActivity.isPending ? "Saving…" : "Save note"}
        </Button>
      </div>
      {createActivity.error && <p className="text-xs text-status-error">{createActivity.error.message}</p>}
    </form>
  )
}
