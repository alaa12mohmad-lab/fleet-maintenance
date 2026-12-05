// src/firebase/driverOps.js
// عمليات السائق: قراءة عداد، تغيير زيت، بلاغ عطل
import { collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore'
import { db } from './config'
import { uploadDriverPhoto, pruneDriverPhotos } from './driverPhotos'
import { riyadhDayNum } from '../utils/imageUtils'

const collOf = (type) => (type === 'vehicle' ? 'vehicles' : 'equipments')

const who = (profile) => ({
  recordedBy: profile.uid,
  driverId: profile.driverId || profile.uid,
  driverName: profile.displayName || '',
})

export async function submitReading({ profile, item, itemType, reading, notes, file }) {
  const value = Number(reading)
  if (!(value >= 0) || reading === '') throw new Error('invalid_reading')
  if (value < Number(item.currentReading || 0)) throw new Error('reading_too_low')
  if (!file) throw new Error('photo_required')

  const photo = await uploadDriverPhoto(item.id, file, 'meter')
  const batch = writeBatch(db)
  batch.set(doc(collection(db, 'meter_readings')), {
    equipmentId: item.id, equipmentType: itemType, itemName: item.name || '',
    reading: value, notes: notes || '', ...photo, ...who(profile),
    source: 'driver', dayNum: riyadhDayNum(), createdAt: serverTimestamp(),
  })
  batch.update(doc(db, collOf(itemType), item.id), {
    currentReading: value, lastReadingDate: serverTimestamp(), updatedAt: serverTimestamp(),
  })
  await batch.commit()
  pruneDriverPhotos(item.id)
}

// تعديل قراءة في نفس يوم تسجيلها فقط (القواعد تتحقق من اليوم)
export async function editReading({ item, itemType, record, newReading, file, minValue = 0, isLatest }) {
  const value = Number(newReading)
  if (!(value >= 0) || newReading === '') throw new Error('invalid_reading')
  if (value < Number(minValue)) throw new Error('reading_too_low')

  const patch = { reading: value, editedAt: serverTimestamp() }
  if (file) Object.assign(patch, await uploadDriverPhoto(item.id, file, 'meter'))

  const batch = writeBatch(db)
  batch.update(doc(db, 'meter_readings', record.id), patch)
  if (isLatest) {
    batch.update(doc(db, collOf(itemType), item.id), { currentReading: value, updatedAt: serverTimestamp() })
  }
  await batch.commit()
  if (file) pruneDriverPhotos(item.id)
}

export async function submitOilChange({ profile, item, itemType, date, reading, notes, file }) {
  const value = Number(reading)
  if (!(value >= 0) || reading === '' || !date) throw new Error('invalid_reading')

  const photo = file ? await uploadDriverPhoto(item.id, file, 'oil') : {}
  const batch = writeBatch(db)
  batch.set(doc(collection(db, 'oil_changes')), {
    equipmentId: item.id, equipmentType: itemType, itemName: item.name || '',
    reading: value, date, notes: notes || '', ...photo, ...who(profile),
    source: 'driver', dayNum: riyadhDayNum(), createdAt: serverTimestamp(),
  })
  const itemPatch = { lastOilChangeReading: value, lastOilChangeDate: date, updatedAt: serverTimestamp() }
  if (value > Number(item.currentReading || 0)) {
    itemPatch.currentReading = value
    itemPatch.lastReadingDate = serverTimestamp()
  }
  batch.update(doc(db, collOf(itemType), item.id), itemPatch)
  await batch.commit()
  if (file) pruneDriverPhotos(item.id)
}

export async function submitFault({ profile, item, itemType, description, file }) {
  if (!description?.trim()) throw new Error('description_required')
  const photo = file ? await uploadDriverPhoto(item.id, file, 'fault') : {}
  const batch = writeBatch(db)
  batch.set(doc(collection(db, 'fault_reports')), {
    equipmentId: item.id, equipmentType: itemType, itemName: item.name || '',
    description: description.trim(), ...photo, ...who(profile),
    status: 'open', dayNum: riyadhDayNum(), createdAt: serverTimestamp(),
  })
  await batch.commit()
  if (file) pruneDriverPhotos(item.id)
}

export async function requestTransfer({ profile, item, itemType, toItem, toType, note }) {
  if (!toItem) throw new Error('machine_required')
  const batch = writeBatch(db)
  batch.set(doc(collection(db, 'transfer_requests')), {
    driverId: profile.driverId || profile.uid, driverDocId: profile.uid, driverName: profile.displayName || '',
    fromItemId: item?.id || '', fromItemType: item ? itemType : '', fromItemName: item?.name || '',
    toItemId: toItem.id, toItemType: toType, toItemName: toItem.name || '',
    note: (note || '').trim(), status: 'pending', dayNum: riyadhDayNum(), createdAt: serverTimestamp(),
  })
  await batch.commit()
}
