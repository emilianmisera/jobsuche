'use client'

import { ChevronDown, FileStack, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type CvOption = { id: string; title: string }

type CvBundleMenuProps = {
  letterId: string
  cvs: CvOption[]
  /** Ungespeicherte Änderungen landen nicht im PDF, darauf hinweisen */
  dirty: boolean
}

function filenameFrom(response: Response): string {
  const header = response.headers.get('Content-Disposition') ?? ''
  return /filename="([^"]+)"/.exec(header)?.[1] ?? 'Anschreiben.pdf'
}

export function CvBundleMenu({ letterId, cvs, dirty }: CvBundleMenuProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null)

  // fetch statt Link, damit Fehler als Toast kommen und nicht als Textseite
  async function handleDownload(cv: CvOption) {
    setLoadingId(cv.id)

    try {
      const response = await fetch(
        `/api/anschreiben/${letterId}/pdf?download&cv=${encodeURIComponent(cv.id)}`,
      )

      if (!response.ok) {
        toast.error((await response.text()) || 'Download fehlgeschlagen.')
        return
      }

      if (response.headers.get('X-Overflow') === '1') {
        toast.warning('Der Text läuft in die Wortmarke. Kürzen oder Layout anpassen.')
      }

      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = filenameFrom(response)
      link.click()

      // Safari braucht einen Tick, bevor die URL freigegeben werden darf
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      toast.error('Download fehlgeschlagen.')
    } finally {
      setLoadingId(null)
    }
  }

  const loading = loadingId !== null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" disabled={loading} />}
        aria-label="Mit Lebenslauf herunterladen"
      >
        {loading ? <LoaderCircle className="animate-spin" /> : <FileStack />}
        Mit CV
        <ChevronDown data-icon="inline-end" className="text-muted-foreground" />
      </DropdownMenuTrigger>

      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {dirty ? 'Lädt den gespeicherten Stand' : 'Anschreiben + Lebenslauf als PDF'}
          </DropdownMenuLabel>

          {cvs.length === 0 ? (
            <DropdownMenuItem disabled>Noch kein Lebenslauf hochgeladen</DropdownMenuItem>
          ) : (
            cvs.map((cv) => (
              <DropdownMenuItem key={cv.id} onClick={() => void handleDownload(cv)}>
                <span className="truncate">{cv.title}</span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
