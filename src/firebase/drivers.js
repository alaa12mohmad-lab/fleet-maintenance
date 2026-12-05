// src/firebase/drivers.js
// إدارة حسابات السائقين من جهة الأدمن (بدون Cloud Functions)
import { initializeApp, getApps } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, setDoc, updateDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore'
import app, { db } from './config'

export const DRIVER_DOMAIN = 'fleet.local'
const SECONDARY_APP = 'driver-admin'

export const usernameToEmail = (u) => `${String(u).trim().toLowerCase()}@${DRIVER_DOMAIN}`
export const emailToUsername = (e = '') => e.endsWith(`@${DRIVER_DOMAIN}`) ? e.split('@')[0] : e

export const validateUsername = (u) => /^[a-z0-9._-]{3,30}$/.test(String(u).trim().toLowerCase())

// إنشاء حساب Auth عبر نسخة ثانوية حتى لا يخرج الأدمن من جلسته
async function createAuthAccount(email, password) {
  const secondary = getApps().find(a => a.name === SECONDARY_APP) || initializeApp(app.options, SECONDARY_APP)
  const secAuth = getAuth(secondary)
  const cred = await createUserWithEmailAndPassword(secAuth, email, password)
  await signOut(secAuth)
  return cred.user.uid
}

const logAssignment = (driverId, itemId, itemType, previousItemId, adminUid) =>
  addDoc(collection(db, 'driver_assignments'), {
    driverId, itemId: itemId || '', itemType: itemType || '',
    previousItemId: previousItemId || '', by: adminUid, createdAt: serverTimestamp(),
  })

export async function createDriver({ username, password, displayName, itemId, itemType }, adminUid) {
  if (!validateUsername(username)) throw new Error('اسم المستخدم: 3-30 حرف إنجليزي أو أرقام (يسمح بـ . _ -)')
  if (!password || password.length < 6) throw new Error('كلمة السر 6 أحرف على الأقل')
  if (!displayName?.trim()) throw new Error('أدخل اسم السائق')

  const email = usernameToEmail(username)
  const uid = await createAuthAccount(email, password)

  await setDoc(doc(db, 'users', uid), {
    uid, email,
    username: username.trim().toLowerCase(),
    displayName: displayName.trim(),
    role: 'driver',
    permissions: {},
    isActive: true,
    driverId: uid,
    assignedItemId: itemId || '',
    assignedItemType: itemType || '',
    createdAt: serverTimestamp(),
    createdBy: adminUid,
    lastLogin: null,
  })
  if (itemId) await logAssignment(uid, itemId, itemType, '', adminUid)
  return uid
}

// تغيير المعدة المسؤول عنها السائق
export async function assignDriverToItem(driver, itemId, itemType, adminUid) {
  await updateDoc(doc(db, 'users', driver.id), {
    assignedItemId: itemId || '',
    assignedItemType: itemType || '',
    assignedAt: serverTimestamp(),
  })
  await logAssignment(driver.driverId || driver.id, itemId, itemType, driver.assignedItemId, adminUid)
}

// كلمة سر جديدة: حساب جديد بنفس هوية السائق (driverId) فتبقى سجلاته القديمة باسمه
export async function replaceDriverAccount(oldDriver, { username, password }, adminUid) {
  if (!validateUsername(username)) throw new Error('اسم المستخدم: 3-30 حرف إنجليزي أو أرقام (يسمح بـ . _ -)')
  if (!password || password.length < 6) throw new Error('كلمة السر 6 أحرف على الأقل')

  const email = usernameToEmail(username)
  const uid = await createAuthAccount(email, password)
  const driverId = oldDriver.driverId || oldDriver.id

  await setDoc(doc(db, 'users', uid), {
    uid, email,
    username: username.trim().toLowerCase(),
    displayName: oldDriver.displayName,
    role: 'driver',
    permissions: {},
    isActive: true,
    driverId,
    assignedItemId: oldDriver.assignedItemId || '',
    assignedItemType: oldDriver.assignedItemType || '',
    createdAt: serverTimestamp(),
    createdBy: adminUid,
    lastLogin: null,
  })
  await updateDoc(doc(db, 'users', oldDriver.id), { isActive: false, replacedBy: uid })
  return uid
}

// الموافقة على طلب نقل (ممكن بمعدة مختلفة عن المطلوبة) أو رفضه
export async function resolveTransfer(req, driverDoc, finalItem, adminUid) {
  if (finalItem && driverDoc) {
    await assignDriverToItem(driverDoc, finalItem.id, finalItem.type, adminUid)
  }
  await updateDoc(doc(db, 'transfer_requests', req.id), {
    status: finalItem ? 'approved' : 'rejected',
    finalItemId: finalItem?.id || '', finalItemType: finalItem?.type || '', finalItemName: finalItem?.name || '',
    edited: !!finalItem && finalItem.id !== req.toItemId,
    resolvedBy: adminUid, resolvedAt: serverTimestamp(),
  })
}
