// src/firebase/driverPhotos.js
// صور السائقين على Supabase: آخر 5 صور فقط لكل معدة (صور المستندات خارج هذا الحد)
import { createClient } from '@supabase/supabase-js'
import { compressImage } from '../utils/imageUtils'

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)

const BUCKET = 'fleet-documents'
const ROOT = 'driver-photos'
export const MAX_PHOTOS_PER_ITEM = 5

export async function uploadDriverPhoto(itemId, file, kind) {
  const blob = await compressImage(file)
  const path = `${ROOT}/${itemId}/${Date.now()}_${kind}.jpg`
  const { error } = await supabase.storage.from(BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw new Error('فشل رفع الصورة: ' + error.message)
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return { photoUrl: data.publicUrl, photoPath: path }
}

// يمسح ما زاد عن آخر 5 صور (الأسماء تبدأ بالوقت فالترتيب التنازلي = الأحدث أولًا)
export async function pruneDriverPhotos(itemId) {
  try {
    const folder = `${ROOT}/${itemId}`
    const { data, error } = await supabase.storage.from(BUCKET)
      .list(folder, { limit: 200, sortBy: { column: 'name', order: 'desc' } })
    if (error || !data) return
    const old = data.filter(f => f.name).slice(MAX_PHOTOS_PER_ITEM).map(f => `${folder}/${f.name}`)
    if (old.length) await supabase.storage.from(BUCKET).remove(old)
  } catch (e) {
    console.warn('prune failed', e)
  }
}
