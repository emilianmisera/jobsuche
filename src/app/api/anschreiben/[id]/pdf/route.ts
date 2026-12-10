import { z } from 'zod'

import { renderCoverLetterPdf, type RenderResult } from '@/lib/cover-letters/pdf'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const cvIdSchema = z.uuid()

const ERRORS: Record<Extract<RenderResult, { ok: false }>['error'], [string, number]> = {
  'no-template': ['Die Vorlage hat keine Basis-PDF.', 422],
  'cv-not-found': ['Lebenslauf nicht gefunden.', 404],
  'cv-unreadable': ['Der Lebenslauf konnte nicht gelesen werden (evtl. passwortgeschützt).', 422],
}

function toSafeFilename(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return new Response('Nicht angemeldet.', { status: 401 })

  const { id } = await params
  const searchParams = new URL(request.url).searchParams

  // Optional: ?cv=<documentId> hängt den CV als Folgeseiten an
  const cvParam = searchParams.get('cv')
  const cvId = cvParam ? cvIdSchema.safeParse(cvParam) : null

  if (cvId && !cvId.success) return new Response('Ungültige CV-ID.', { status: 400 })

  // Titel kommt aus derselben Abfrage, RLS filtert auf den eigenen User
  const { data: letter } = await supabase
    .from('cover_letters')
    .select('title')
    .eq('id', id)
    .single()

  if (!letter) return new Response('Nicht gefunden.', { status: 404 })

  const result = await renderCoverLetterPdf(id, { cvId: cvId?.data })

  if (!result.ok) {
    const [message, status] = ERRORS[result.error]
    return new Response(message, { status })
  }

  const download = searchParams.has('download')
  const suffix = cvId ? '_mit-CV' : ''
  const filename = `${toSafeFilename(letter.title)}${suffix}.pdf`

  return new Response(new Blob([result.bytes as BlobPart], { type: 'application/pdf' }), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Overflow': result.overflow ? '1' : '0',
    },
  })
}
