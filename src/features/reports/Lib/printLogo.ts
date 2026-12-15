import { readFile } from 'fs/promises'
import { db } from '@/lib/db'
import { resolveUploadPath } from '@/lib/resolve-upload-path'
import {
  designSourceFromSettings,
  designSourceFromStored,
} from '@/features/invoice-designer/Lib/designSource'
import { getFrembolLogo } from '@/features/invoice-designer/Lib/frembolAssets'

/** Marks the built-in Frembol shield the work order's frembol letterhead prints. */
const FREMBOL_SHIELD = 'frembol:shield'

/** Settings a document needs to resolve the workshop's printed logo. */
export const PRINT_LOGO_SETTING_KEYS = [
  'workshop.logo',
  'work_order.activeDesign',
  'work_order.logo',
  'work_order.headerStyle',
] as const

/**
 * The logo the workshop's work order sheet prints: its active design's logo,
 * else the work order logo setting, else the company logo. Profit reports use
 * the same mark as the work order so every printed sheet carries one identity.
 */
export async function resolvePrintLogoPath(
  organizationId: string,
  settingsMap: Record<string, string | undefined>
): Promise<string> {
  let source = null
  const activeDesign = settingsMap['work_order.activeDesign']
  if (activeDesign?.startsWith('design:')) {
    const row = await db.documentDesign.findFirst({
      where: {
        id: activeDesign.slice('design:'.length),
        organizationId,
        documentType: 'work_order',
      },
      select: { layout: true, template: true },
    })
    source = row ? designSourceFromStored(row.layout, row.template) : null
  }
  if (!source) source = designSourceFromSettings(settingsMap, 'work_order')
  // The frembol letterhead prints its own shield regardless of the logo
  // setting; the profit sheet uses the same mark as the work order.
  if (source.template.headerStyle === 'frembol') return FREMBOL_SHIELD
  const path = source.template.logoUrl?.trim() || settingsMap['workshop.logo']?.trim() || ''
  return path
}

export interface PrintLogoFile {
  buffer: Buffer
  extension: string
  mime: string
  dataUri: string
}

export async function loadPrintLogo(path: string | undefined): Promise<PrintLogoFile | null> {
  if (!path) return null
  if (path === FREMBOL_SHIELD) {
    const dataUri = getFrembolLogo()
    const base64 = dataUri.includes(',') ? dataUri.slice(dataUri.indexOf(',') + 1) : null
    if (!base64) return null
    const buffer = Buffer.from(base64, 'base64')
    return { buffer, extension: 'png', mime: 'image/png', dataUri }
  }
  try {
    const buffer = await readFile(resolveUploadPath(path))
    const rawExtension = path.split('.').pop()?.toLowerCase() || 'png'
    const extension = rawExtension === 'jpg' ? 'jpeg' : rawExtension
    const mime =
      extension === 'png'
        ? 'image/png'
        : extension === 'webp'
          ? 'image/webp'
          : extension === 'svg'
            ? 'image/svg+xml'
            : extension === 'gif'
              ? 'image/gif'
              : 'image/jpeg'
    return {
      buffer,
      extension,
      mime,
      dataUri: `data:${mime};base64,${buffer.toString('base64')}`,
    }
  } catch {
    return null
  }
}
