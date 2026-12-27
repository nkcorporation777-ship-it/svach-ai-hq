import { useEffect, useMemo, useRef, type ChangeEvent } from "react"
import { Camera, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useVisitingCardUrl } from "./visitingCard"

/** "Take photo" opens the camera on a phone (`capture`); "Upload" picks an
 * existing picture. Computers have no camera capture, so both open the file
 * chooser there. */
export function VisitingCardPicker({
  side,
  file,
  savedPath,
  onPick,
  onRemove,
}: {
  side: "Front" | "Back"
  file: File | null
  savedPath: string | null
  onPick: (file: File) => void
  onRemove: () => void
}) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  const { data: savedUrl } = useVisitingCardUrl(file ? null : savedPath)

  const pickedUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (pickedUrl && URL.revokeObjectURL(pickedUrl)), [pickedUrl])

  const preview = pickedUrl ?? (savedPath ? savedUrl : null)

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0]
    if (picked) onPick(picked)
    e.target.value = "" // so the same photo can be chosen again
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-muted-foreground">{side}</span>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={handleChange} />
      <input ref={uploadRef} type="file" accept="image/*" hidden onChange={handleChange} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => cameraRef.current?.click()}>
          <Camera className="size-4" />
          Take photo
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => uploadRef.current?.click()}>
          <Upload className="size-4" />
          Upload
        </Button>
        {(file || savedPath) && (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
            <X className="size-4" />
            Remove
          </Button>
        )}
      </div>
      {preview && (
        <img
          src={preview}
          alt={`Visiting card, ${side.toLowerCase()}`}
          className="max-h-48 w-fit max-w-full rounded-md border border-border object-contain"
        />
      )}
    </div>
  )
}
