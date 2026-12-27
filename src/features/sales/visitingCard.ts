import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase/client"

/** Private Storage bucket; see DATABASE_SCHEMA.md `leads.visiting_card_path`. */
const BUCKET = "lead-cards"
const MAX_SIDE = 1600

/** Phone cameras produce several-megabyte photos. A card stays readable at
 * 1600px, so shrink it before upload. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("Couldn't read that picture. Try a JPG or PNG photo.")
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#fff" // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
  if (!blob) throw new Error("Couldn't prepare that picture. Try another photo.")
  return blob
}

/** Returns the path to store on the lead. */
export async function uploadVisitingCard(file: File): Promise<string> {
  const photo = await shrinkPhoto(file)
  const path = `${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, photo, { contentType: "image/jpeg" })
  if (error) throw new Error(`Couldn't upload the card photo: ${error.message}`)
  return path
}

/** A signed link that works for an hour. */
export function useVisitingCardUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["visitingCard", path],
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path!, 3600)
      if (error) throw error
      return data.signedUrl
    },
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
  })
}
