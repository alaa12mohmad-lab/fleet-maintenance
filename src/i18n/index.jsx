// src/i18n/index.jsx — ترجمة بسيطة عربي/English
import { createContext, useContext, useState, useCallback } from 'react'

const dict = {
  ar: {
    myMachine: 'معدتك', plate: 'لوحة', currentReading: 'القراءة الحالية', lastOil: 'آخر تغيير زيت',
    noMachine: 'لا توجد معدة مسندة لك', noMachineHint: 'تواصل مع المدير لتحديد المعدة.',
    addReading: 'تسجيل قراءة', oilChange: 'تغيير زيت', reportFault: 'بلاغ عطل',
    myRecords: 'سجلاتي', readings: 'القراءات', oilChanges: 'تغييرات الزيت', noRecords: 'لا توجد سجلات',
    newReading: 'القراءة الجديدة', meterPhoto: 'صورة العداد', photoOptional: 'صورة (اختياري)',
    takePhoto: 'التقاط / اختيار صورة', notes: 'ملاحظات', save: 'حفظ', cancel: 'إلغاء', saving: 'جاري الحفظ...',
    edit: 'تعديل', editToday: 'تعديل (اليوم فقط)', date: 'التاريخ', readingAtChange: 'القراءة وقت التغيير',
    faultDesc: 'وصف العطل', send: 'إرسال', logout: 'تسجيل الخروج', language: 'English',
    savedReading: 'تم تسجيل القراءة', updatedReading: 'تم تعديل القراءة', savedOil: 'تم تسجيل تغيير الزيت', sentFault: 'تم إرسال البلاغ',
    invalid_reading: 'أدخل قراءة صحيحة', reading_too_low: 'القراءة أقل من المسجلة سابقًا',
    photo_required: 'صورة العداد إجبارية', description_required: 'اكتب وصف العطل', error: 'حدث خطأ',
    photoDeleted: 'الصورة محذوفة', hours: 'ساعة', km: 'كم', loading: 'جاري التحميل...',
    changePassword: 'حسابي', sentBy: 'سجّلها',
    requestTransfer: 'طلب نقل لمعدة أخرى', chooseMachine: 'اختر المعدة الجديدة', transferSent: 'تم إرسال طلب النقل',
    transferPending: 'طلب نقل قيد المراجعة إلى', transferApproved: 'تمت الموافقة على نقلك إلى', transferRejected: 'تم رفض آخر طلب نقل',
    noteOptional: 'ملاحظة (اختياري)', machine_required: 'اختر المعدة', equipmentGroup: 'المعدات', vehicleGroup: 'السيارات',
  },
  en: {
    myMachine: 'Your machine', plate: 'Plate', currentReading: 'Current reading', lastOil: 'Last oil change',
    noMachine: 'No machine assigned', noMachineHint: 'Contact the manager to assign a machine.',
    addReading: 'Add reading', oilChange: 'Oil change', reportFault: 'Report fault',
    myRecords: 'My records', readings: 'Readings', oilChanges: 'Oil changes', noRecords: 'No records',
    newReading: 'New reading', meterPhoto: 'Meter photo', photoOptional: 'Photo (optional)',
    takePhoto: 'Take / choose photo', notes: 'Notes', save: 'Save', cancel: 'Cancel', saving: 'Saving...',
    edit: 'Edit', editToday: 'Edit (today only)', date: 'Date', readingAtChange: 'Reading at change',
    faultDesc: 'Fault description', send: 'Send', logout: 'Log out', language: 'عربي',
    savedReading: 'Reading saved', updatedReading: 'Reading updated', savedOil: 'Oil change saved', sentFault: 'Report sent',
    invalid_reading: 'Enter a valid reading', reading_too_low: 'Reading is lower than the recorded one',
    photo_required: 'Meter photo is required', description_required: 'Describe the fault', error: 'Something went wrong',
    photoDeleted: 'Photo deleted', hours: 'hrs', km: 'km', loading: 'Loading...',
    changePassword: 'My account', sentBy: 'By',
    requestTransfer: 'Request transfer to another machine', chooseMachine: 'Choose the new machine', transferSent: 'Transfer request sent',
    transferPending: 'Transfer request pending for', transferApproved: 'Your transfer was approved to', transferRejected: 'Your last transfer request was rejected',
    noteOptional: 'Note (optional)', machine_required: 'Choose a machine', equipmentGroup: 'Equipment', vehicleGroup: 'Vehicles',
  },
}

const Ctx = createContext(null)

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem('lang') || 'ar' } catch { return 'ar' }
  })
  const setLang = useCallback((l) => {
    setLangState(l)
    try { localStorage.setItem('lang', l) } catch {}
  }, [])
  const t = useCallback((k) => dict[lang][k] ?? dict.ar[k] ?? k, [lang])
  return <Ctx.Provider value={{ lang, setLang, t, dir: lang === 'ar' ? 'rtl' : 'ltr' }}>{children}</Ctx.Provider>
}

export const useT = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useT must be used within LangProvider')
  return c
}
