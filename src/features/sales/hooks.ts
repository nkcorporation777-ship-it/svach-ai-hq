import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase/client"
import { logAudit } from "@/lib/audit"
import { useDemoMode } from "@/features/voice/demoMode"
import type { TablesInsert, TablesUpdate } from "@/types/database"

/** Voice-agent demo mode swaps this list to show ONLY the synthetic demo leads
 * (and hides them otherwise), so a client demo never exposes real records here. */
export function useLeads() {
  const demo = useDemoMode()
  return useQuery({
    queryKey: ["leads", "list", demo],
    queryFn: async () => {
      const q = supabase
        .from("leads")
        .select("*, specialties(name)")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      const { data, error } = await (demo
        ? q.filter("metadata->>is_demo", "eq", "true")
        : q.or("metadata->>is_demo.is.null,metadata->>is_demo.neq.true"))
      if (error) throw error
      return data
    },
  })
}

export function useLead(id: string | undefined) {
  return useQuery({
    queryKey: ["leads", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("*, specialties(name)")
        .eq("id", id!)
        .single()
      if (error) throw error
      return data
    },
    enabled: !!id,
  })
}

export function useCreateLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (lead: TablesInsert<"leads">) => {
      const { data, error } = await supabase.from("leads").insert(lead).select().single()
      if (error) throw error
      await logAudit({
        action: "lead.created",
        entityType: "lead",
        entityId: data.id,
        metadata: { practice_name: data.practice_name },
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] })
    },
  })
}

export function useUpdateLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, changes }: { id: string; changes: TablesUpdate<"leads"> }) => {
      const { data, error } = await supabase.from("leads").update(changes).eq("id", id).select().single()
      if (error) throw error
      await logAudit({
        action: "lead.updated",
        entityType: "lead",
        entityId: id,
        metadata: { practice_name: data.practice_name },
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] })
    },
  })
}

/** Simple stage moves only — not `lost` (needs a reason) or `won` (needs the
 * atomic conversion RPC). Writes the activities row in the same mutation, per
 * DATABASE_SCHEMA.md's "moving a card writes an activities row" rule. */
export function useUpdateLeadStage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      leadId,
      fromStage,
      toStage,
    }: {
      leadId: string
      fromStage: string
      toStage: string
    }) => {
      const { error: updateError } = await supabase
        .from("leads")
        .update({ stage: toStage })
        .eq("id", leadId)
      if (updateError) throw updateError

      const { error: activityError } = await supabase.from("activities").insert({
        entity_type: "lead",
        entity_id: leadId,
        type: "stage_change",
        metadata: { from_stage: fromStage, to_stage: toStage },
      })
      if (activityError) throw activityError

      await logAudit({
        action: "lead.stage_changed",
        entityType: "lead",
        entityId: leadId,
        metadata: { from_stage: fromStage, to_stage: toStage },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] })
      queryClient.invalidateQueries({ queryKey: ["activities", "lead"] })
    },
  })
}

export function useMarkLost() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      leadId,
      fromStage,
      lostReasonCategory,
      lostReasonDetail,
    }: {
      leadId: string
      fromStage: string
      lostReasonCategory: string
      lostReasonDetail?: string
    }) => {
      const { error: updateError } = await supabase
        .from("leads")
        .update({
          stage: "lost",
          lost_reason_category: lostReasonCategory,
          lost_reason_detail: lostReasonDetail ?? null,
        })
        .eq("id", leadId)
      if (updateError) throw updateError

      const { error: activityError } = await supabase.from("activities").insert({
        entity_type: "lead",
        entity_id: leadId,
        type: "stage_change",
        metadata: { from_stage: fromStage, to_stage: "lost", reason: lostReasonCategory },
      })
      if (activityError) throw activityError

      await logAudit({
        action: "lead.stage_changed",
        entityType: "lead",
        entityId: leadId,
        metadata: { from_stage: fromStage, to_stage: "lost", reason: lostReasonCategory },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] })
    },
  })
}

/** Latest-first proposal-send history for a lead — drives the status line
 * on DraftProposalCard ("Sent — awaiting signature" / "Signed by ..."). */
export function useProposals(leadId: string | undefined) {
  return useQuery({
    queryKey: ["proposals", leadId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposals")
        .select("*")
        .eq("lead_id", leadId!)
        .order("sent_at", { ascending: false })
      if (error) throw error
      return data
    },
    enabled: !!leadId,
  })
}

/** Emails a proposal draft to the client via the proposal-send Edge
 * Function — creates a `proposals` row with its own accept token, marks
 * any previous still-`sent` row for this lead as superseded, and may
 * advance the lead's stage server-side (see that function for the rules). */
export function useSendProposal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (params: {
      leadId: string
      content: string
      pricingPath: "hourly" | "tier"
      price: number
      toEmail: string
    }) => {
      const { data, error } = await supabase.functions.invoke("proposal-send", {
        body: {
          lead_id: params.leadId,
          content: params.content,
          pricing_path: params.pricingPath,
          price: params.price,
          to_email: params.toEmail,
        },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      return data as { sent: true; token: string }
    },
    onSuccess: (_data, params) => {
      queryClient.invalidateQueries({ queryKey: ["proposals", params.leadId] })
      queryClient.invalidateQueries({ queryKey: ["leads"] })
      queryClient.invalidateQueries({ queryKey: ["leads", params.leadId] })
      queryClient.invalidateQueries({ queryKey: ["activities", "lead", params.leadId] })
    },
  })
}

/** Soft delete — sets deleted_at (DATABASE_SCHEMA.md conventions), never a hard
 * DELETE. useLeads/useLead already filter on `deleted_at is null`, so a
 * soft-deleted lead simply stops appearing anywhere in the app.
 *
 * A lead that already converted to a client is blocked at the database level
 * (the `trg_prevent_delete_converted_lead` trigger) rather than trusted to
 * every call site to check first — the client's history traces back to this
 * lead via `source_lead_id`, and deleting it would orphan that link. The
 * trigger's error message is written to be shown to the user as-is. */
export function useDeleteLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (leadId: string) => {
      const { error } = await supabase
        .from("leads")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", leadId)
      if (error) throw error
      await logAudit({ action: "lead.deleted", entityType: "lead", entityId: leadId })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] })
    },
  })
}

/** Atomic: lead → client + 5 onboarding steps + activity log, per the
 * `convert_lead_to_client` Postgres function. */
export function useConvertLeadToClient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (leadId: string) => {
      const { data, error } = await supabase.rpc("convert_lead_to_client", {
        p_lead_id: leadId,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] })
      queryClient.invalidateQueries({ queryKey: ["clients"] })
    },
  })
}
