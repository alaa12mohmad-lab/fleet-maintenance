// src/utils/imageUtils.js
// ضغط الصور قبل الرفع (≈150-250KB) + رقم اليوم بتوقيت الرياض

export async function compressImage(file, maxSide = 1280, quality = 0.72) {
  if (!file || !file.type.startsWith('image/')) throw new Error('الملف ليس صورة')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
  const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', quality))
  if (!blob) throw new Error('فشل ضغط الصورة')
  return blob
}

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit',
})

// 2026-12-05 (بتوقيت الرياض)
export const riyadhDateString = (d = new Date()) => fmt.format(d)
// 20261205 — نفس الحساب الموجود في قواعد Firestore
export const riyadhDayNum = (d = new Date()) => Number(riyadhDateString(d).replace(/-/g, ''))
