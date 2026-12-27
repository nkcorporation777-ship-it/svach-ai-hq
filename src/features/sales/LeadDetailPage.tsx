import { useState } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import { ArrowLeft, Pencil, Sparkles, Trash2 } from "lucide-react"
import { Card } from "@/components/shared/Card"
import { ActivityTimeline } from "@/components/shared/ActivityTimeline"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { supabase } from "@/lib/supabase/client"
import { getFunctionErrorMessage } from "@/lib/functionsError"
import { formatRupees } from "@/lib/format"
import { websiteHref } from "@/lib/website"
import { telHref, whatsappHref } from "@/lib/phone"
import { useLead, useDeleteLead } from "./hooks"
import { DraftProposalCard } from "./DraftProposalCard"
import { LeadFormDialog } from "./LeadFormDialog"
import { LeadNoteForm } from "./LeadNoteForm"
import { useVisitingCardUrl } from "./visitingCard"
import { EntityAppointmentsCard } from "@/features/voice/EntityAppointmentsCard"

/** AI_ARCHITECTURE.md's "AI-Assist Architecture" — task_types valid for a lead. */
const AI_TASKS = [
  { value: "draft_outreach_email", label: "Draft outreach email" },
  { value: "summarize_call", label: "Summarize latest call" },
  { value: "suggest_next_action", label: "Suggest next action" },
]

/** INFORMATION_ARCHITECTURE.md §4.3. */
/** A number that can be tapped; plain text if it can't be turned into a link. */
function PhoneLink({ value, href, newTab }: { value: string | null; href: string | null; newTab?: boolean }) {
  if (!href) return <>{value || "—"}</>
  return (
    <a
      href={href}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      className="inline-block py-1 text-brand-cyan hover:underline"
    >
      {value}
    </a>
  )
}

/** One side of the visiting card; opens full size in a new tab. */
function CardImage({ path, alt }: { path: string | null; alt: string }) {
  const { data: url } = useVisitingCardUrl(path)
  if (!path) return null
  if (!url) return <span>Loading…</span>
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title="Open full size">
      <img src={url} alt={alt} className="max-h-48 max-w-full rounded-md border border-border object-contain" />
    </a>
  )
}

export function LeadDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: lead, isLoading } = useLead(id)
  const deleteLead = useDeleteLead()
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)

  const [aiTaskType, setAiTaskType] = useState(AI_TASKS[0].value)
  const [aiResult, setAiResult] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (!lead) return <p className="text-sm text-muted-foreground">Lead not found.</p>

  const specialtyName = (lead as { specialties?: { name: string } | null }).specialties?.name

  const websiteLink = websiteHref(lead.website)

  async function handleGenerate() {
    setAiLoading(true)
    setAiError(null)
    setAiResult(null)
    const { data, error } = await supabase.functions.invoke("ai-assist", {
      body: { task_type: aiTaskType, entity_type: "lead", entity_id: lead!.id },
    })
    setAiLoading(false)
    if (error) {
      setAiError(await getFunctionErrorMessage(error, "Draft failed, try again."))
      return
    }
    if (data?.error) {
      setAiError(data.error)
      return
    }
    setAiResult(data?.text ?? "")
  }

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/sales"
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to Pipeline
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-[1.68px] text-brand-cyan">
            {lead.stage.replace(/_/g, " ")}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold">
            {lead.practice_name}
          </h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="size-4" />
            Edit
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
            <Trash2 className="size-4 text-status-error" />
            Delete
          </Button>
        </div>
      </header>

      <LeadFormDialog key={lead.id} lead={lead} open={editOpen} onOpenChange={setEditOpen} />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={(open) => {
          setConfirmDeleteOpen(open)
          if (!open) deleteLead.reset()
        }}
        title="Delete this lead?"
        description={`"${lead.practice_name}" will be removed from the pipeline. This is a soft delete, not permanent.`}
        confirmLabel="Delete"
        isSubmitting={deleteLead.isPending}
        errorMessage={deleteLead.error?.message}
        onConfirm={() => {
          deleteLead.mutate(lead.id, { onSuccess: () => navigate("/sales") })
        }}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <h2 className="font-display text-base font-semibold">Notes &amp; activity</h2>
            <div className="mt-4 flex flex-col gap-4">
              <LeadNoteForm key={lead.id} leadId={lead.id} />
              <ActivityTimeline entityType="lead" entityId={lead.id} />
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="font-display text-base font-semibold">Profile</h2>
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Contact</dt>
                <dd>{lead.contact_name || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd>{lead.contact_email || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd>
                  <PhoneLink value={lead.contact_phone} href={telHref(lead.contact_phone)} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">WhatsApp</dt>
                <dd>
                  <PhoneLink value={lead.whatsapp_number} href={whatsappHref(lead.whatsapp_number)} newTab />
                </dd>
              </div>
              {(lead.secondary_contact_name || lead.secondary_contact_email || lead.secondary_contact_phone) && (
                <div>
                  <dt className="text-xs text-muted-foreground">Contact 2</dt>
                  <dd>{lead.secondary_contact_name || "—"}</dd>
                  {lead.secondary_contact_email && <dd>{lead.secondary_contact_email}</dd>}
                  {lead.secondary_contact_phone && (
                    <dd>
                      <PhoneLink value={lead.secondary_contact_phone} href={telHref(lead.secondary_contact_phone)} />
                    </dd>
                  )}
                </div>
              )}
              <div>
                <dt className="text-xs text-muted-foreground">Website</dt>
                <dd className="break-all">
                  {websiteLink ? (
                    <a
                      href={websiteLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand-cyan hover:underline"
                    >
                      {lead.website}
                    </a>
                  ) : (
                    lead.website || "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">State</dt>
                <dd>{lead.state || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">City</dt>
                <dd>{lead.city || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Area</dt>
                <dd>{lead.area || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Address</dt>
                <dd className="break-words whitespace-pre-line">{lead.address || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Pincode</dt>
                <dd>{lead.pincode || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Specialty</dt>
                <dd>{specialtyName || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Branches</dt>
                <dd>{lead.branch_count ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Source</dt>
                <dd>{lead.source || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Value</dt>
                <dd>{formatRupees(lead.value)}</dd>
              </div>
              {lead.stage === "lost" && (
                <div>
                  <dt className="text-xs text-muted-foreground">Lost reason</dt>
                  <dd className="capitalize">
                    {lead.lost_reason_category?.replace(/_/g, " ")}
                    {lead.lost_reason_detail && ` — ${lead.lost_reason_detail}`}
                  </dd>
                </div>
              )}
              {(lead.visiting_card_path || lead.visiting_card_back_path) && (
                <div>
                  <dt className="text-xs text-muted-foreground">Visiting card</dt>
                  <dd className="mt-1 flex flex-col gap-2">
                    <CardImage path={lead.visiting_card_path} alt={`Visiting card of ${lead.practice_name}, front`} />
                    <CardImage path={lead.visiting_card_back_path} alt={`Visiting card of ${lead.practice_name}, back`} />
                  </dd>
                </div>
              )}
            </dl>
          </Card>

          <EntityAppointmentsCard entityType="lead" entityId={lead.id} />

          <Card>
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-brand-cyan" />
              <h2 className="font-display text-base font-semibold">AI Assist</h2>
            </div>
            <div className="mt-4 flex flex-col gap-3">
              <Select
                value={aiTaskType}
                onValueChange={(v) => {
                  setAiTaskType(v)
                  setAiResult(null)
                  setAiError(null)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {AI_TASKS.find((t) => t.value === aiTaskType)?.label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {AI_TASKS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" onClick={handleGenerate} disabled={aiLoading}>
                {aiLoading ? "Generating…" : "Generate"}
              </Button>
              {aiError && <p className="text-xs text-status-error">{aiError}</p>}
              {aiResult && (
                <div className="flex flex-col gap-2">
                  <Textarea readOnly rows={8} value={aiResult} className="text-xs" />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigator.clipboard.writeText(aiResult)}
                  >
                    Copy
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      <DraftProposalCard lead={lead} />
    </div>
  )
}
