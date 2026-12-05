// src/pages/driver/DriverApp.jsx — واجهة السائق (المرحلة 2)
import { useEffect, useMemo, useRef, useState } from 'react'
import { Routes, Route, Navigate, Outlet, NavLink, useNavigate } from 'react-router-dom'
import { doc, onSnapshot, collection, query, where } from 'firebase/firestore'
import { Truck, LogOut, Gauge, Droplets, User, Camera, AlertTriangle, Pencil, Languages, Repeat } from 'lucide-react'
import toast from 'react-hot-toast'
import { db } from '../../firebase/config'
import { logoutUser } from '../../firebase/auth'
import { useAuth } from '../../context/AuthContext'
import { useT } from '../../i18n'
import { Modal, LoadingSpinner } from '../../components/Common'
import { submitReading, editReading, submitOilChange, submitFault, requestTransfer } from '../../firebase/driverOps'
import { riyadhDayNum, riyadhDateString } from '../../utils/imageUtils'
import Profile from '../Profile'

const fmtNum = (n) => Number(n || 0).toLocaleString('en-US')
const toMillis = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now())

function DriverLayout() {
  const { userProfile } = useAuth()
  const { t, lang, setLang, dir } = useT()
  const navigate = useNavigate()

  useEffect(() => {
    document.documentElement.dir = dir
    document.documentElement.lang = lang
    return () => { document.documentElement.dir = 'rtl'; document.documentElement.lang = 'ar' }
  }, [dir, lang])

  const logout = async () => { await logoutUser(); navigate('/login') }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <header className="h-14 bg-slate-900 border-b border-slate-700 flex items-center justify-between px-4">
        <div className="flex items-center gap-2 text-white font-bold text-sm">
          <Truck className="w-5 h-5 text-primary-400" /> {userProfile?.displayName}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="btn-ghost px-2 py-1.5 text-xs flex items-center gap-1">
            <Languages className="w-4 h-4" /> {t('language')}
          </button>
          <NavLink to="/profile" className="btn-ghost p-2"><User className="w-5 h-5" /></NavLink>
          <button onClick={logout} className="btn-ghost p-2" title={t('logout')}><LogOut className="w-5 h-5" /></button>
        </div>
      </header>
      <main className="flex-1 p-4 max-w-xl w-full mx-auto"><Outlet /></main>
    </div>
  )
}

function PhotoPicker({ label, file, onChange, required }) {
  const ref = useRef(null)
  const { t } = useT()
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  return (
    <div>
      <label className="label">{label}{required && ' *'}</label>
      <input ref={ref} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={e => onChange(e.target.files?.[0] || null)} />
      <button type="button" onClick={() => ref.current?.click()}
        className="w-full border-2 border-dashed border-slate-600 rounded-xl p-3 text-slate-300 text-sm flex items-center justify-center gap-2 hover:border-primary-500">
        <Camera className="w-5 h-5" /> {file ? file.name : t('takePhoto')}
      </button>
      {preview && <img src={preview} alt="" className="mt-2 rounded-xl max-h-48 mx-auto" />}
    </div>
  )
}

function useSubmit(t, onSuccess) {
  const [loading, setLoading] = useState(false)
  const run = async (fn, okMsg) => {
    setLoading(true)
    try { await fn(); toast.success(t(okMsg)); onSuccess() }
    catch (e) { toast.error(t(e.message) !== e.message ? t(e.message) : `${t('error')}: ${e.message}`) }
    finally { setLoading(false) }
  }
  return [loading, run]
}

function Actions({ onCancel, loading, t, label }) {
  return (
    <div className="flex gap-3 pt-1">
      <button type="button" onClick={onCancel} className="btn-secondary flex-1 justify-center">{t('cancel')}</button>
      <button type="submit" disabled={loading} className="btn-primary flex-1 justify-center">{loading ? t('saving') : (label || t('save'))}</button>
    </div>
  )
}

function ReadingModal({ isOpen, onClose, ctx, edit }) {
  const { t } = useT()
  const [value, setValue] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState(null)
  const [loading, run] = useSubmit(t, onClose)
  useEffect(() => { if (isOpen) { setValue(edit ? String(edit.record.reading) : ''); setNotes(''); setFile(null) } }, [isOpen, edit])
  const unit = ctx.item.meterType === 'hours' ? t('hours') : t('km')

  const submit = (e) => {
    e.preventDefault()
    if (edit) run(() => editReading({ item: ctx.item, itemType: ctx.itemType, record: edit.record, newReading: value, file, minValue: edit.minValue, isLatest: true }), 'updatedReading')
    else run(() => submitReading({ profile: ctx.profile, item: ctx.item, itemType: ctx.itemType, reading: value, notes, file }), 'savedReading')
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={edit ? t('editToday') : t('addReading')}>
      <form onSubmit={submit} className="space-y-4">
        <div className="p-3 bg-slate-900 rounded-xl text-sm text-slate-400">
          {t('currentReading')}: <span className="text-white font-bold">{fmtNum(ctx.item.currentReading)} {unit}</span>
        </div>
        <div>
          <label className="label">{t('newReading')} ({unit}) *</label>
          <input type="number" inputMode="decimal" className="input-field text-xl font-bold" value={value} onChange={e => setValue(e.target.value)} required autoFocus />
        </div>
        <PhotoPicker label={t('meterPhoto')} file={file} onChange={setFile} required={!edit} />
        {!edit && <div><label className="label">{t('notes')}</label><input className="input-field" value={notes} onChange={e => setNotes(e.target.value)} /></div>}
        <Actions onCancel={onClose} loading={loading} t={t} />
      </form>
    </Modal>
  )
}

function OilModal({ isOpen, onClose, ctx }) {
  const { t } = useT()
  const [form, setForm] = useState({ date: '', reading: '', notes: '' })
  const [file, setFile] = useState(null)
  const [loading, run] = useSubmit(t, onClose)
  useEffect(() => { if (isOpen) { setForm({ date: riyadhDateString(), reading: String(ctx.item.currentReading || ''), notes: '' }); setFile(null) } }, [isOpen])
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const unit = ctx.item.meterType === 'hours' ? t('hours') : t('km')

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('oilChange')}>
      <form onSubmit={e => { e.preventDefault(); run(() => submitOilChange({ profile: ctx.profile, item: ctx.item, itemType: ctx.itemType, ...form, file }), 'savedOil') }} className="space-y-4">
        <div><label className="label">{t('date')} *</label><input type="date" className="input-field" value={form.date} onChange={e => set('date', e.target.value)} required /></div>
        <div><label className="label">{t('readingAtChange')} ({unit}) *</label><input type="number" inputMode="decimal" className="input-field" value={form.reading} onChange={e => set('reading', e.target.value)} required /></div>
        <PhotoPicker label={t('photoOptional')} file={file} onChange={setFile} />
        <div><label className="label">{t('notes')}</label><input className="input-field" value={form.notes} onChange={e => set('notes', e.target.value)} /></div>
        <Actions onCancel={onClose} loading={loading} t={t} />
      </form>
    </Modal>
  )
}

function FaultModal({ isOpen, onClose, ctx }) {
  const { t } = useT()
  const [desc, setDesc] = useState('')
  const [file, setFile] = useState(null)
  const [loading, run] = useSubmit(t, onClose)
  useEffect(() => { if (isOpen) { setDesc(''); setFile(null) } }, [isOpen])
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('reportFault')}>
      <form onSubmit={e => { e.preventDefault(); run(() => submitFault({ profile: ctx.profile, item: ctx.item, itemType: ctx.itemType, description: desc, file }), 'sentFault') }} className="space-y-4">
        <div><label className="label">{t('faultDesc')} *</label><textarea rows={3} className="input-field" value={desc} onChange={e => setDesc(e.target.value)} required /></div>
        <PhotoPicker label={t('photoOptional')} file={file} onChange={setFile} />
        <Actions onCancel={onClose} loading={loading} t={t} label={t('send')} />
      </form>
    </Modal>
  )
}

function TransferModal({ isOpen, onClose, ctx }) {
  const { t } = useT()
  const [sel, setSel] = useState('')
  const [note, setNote] = useState('')
  const [eq, setEq] = useState([])
  const [vh, setVh] = useState([])
  const [loading, run] = useSubmit(t, onClose)

  useEffect(() => {
    if (!isOpen) return
    setSel(''); setNote('')
    const u1 = onSnapshot(collection(db, 'equipments'), s => setEq(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => {})
    const u2 = onSnapshot(collection(db, 'vehicles'), s => setVh(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => {})
    return () => { u1(); u2() }
  }, [isOpen])

  const label = (i) => `${i.name}${i.plateNumber ? ' — ' + i.plateNumber : ''}`
  const submit = (e) => {
    e.preventDefault()
    const [type, id] = sel.split(':')
    const toItem = (type === 'vehicle' ? vh : eq).find(i => i.id === id)
    run(() => requestTransfer({ profile: ctx.profile, item: ctx.item, itemType: ctx.itemType, toItem, toType: type, note }), 'transferSent')
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('requestTransfer')}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">{t('chooseMachine')} *</label>
          <select className="input-field" value={sel} onChange={e => setSel(e.target.value)} required>
            <option value="">—</option>
            <optgroup label={t('equipmentGroup')}>{eq.filter(i => i.id !== ctx.item?.id).map(i => <option key={i.id} value={`equipment:${i.id}`}>{label(i)}</option>)}</optgroup>
            <optgroup label={t('vehicleGroup')}>{vh.filter(i => i.id !== ctx.item?.id).map(i => <option key={i.id} value={`vehicle:${i.id}`}>{label(i)}</option>)}</optgroup>
          </select>
        </div>
        <div><label className="label">{t('noteOptional')}</label><input className="input-field" value={note} onChange={e => setNote(e.target.value)} /></div>
        <Actions onCancel={onClose} loading={loading} t={t} label={t('send')} />
      </form>
    </Modal>
  )
}

function TransferStatus({ transfers }) {
  const { t } = useT()
  const last = transfers[0]
  if (!last) return null
  if (last.status === 'pending') return <div className="p-3 rounded-xl bg-amber-900/20 text-amber-300 text-sm">{t('transferPending')} <b>{last.toItemName}</b></div>
  if (last.status === 'approved' && Date.now() - (last.resolvedAt?.toMillis?.() || 0) < 2 * 86400000)
    return <div className="p-3 rounded-xl bg-emerald-900/20 text-emerald-300 text-sm">{t('transferApproved')} <b>{last.finalItemName || last.toItemName}</b></div>
  if (last.status === 'rejected' && Date.now() - (last.resolvedAt?.toMillis?.() || 0) < 2 * 86400000)
    return <div className="p-3 rounded-xl bg-red-900/20 text-red-300 text-sm">{t('transferRejected')}</div>
  return null
}

function Thumb({ url }) {
  const { t } = useT()
  const [broken, setBroken] = useState(false)
  if (!url) return null
  if (broken) return <span className="text-[10px] text-slate-500">{t('photoDeleted')}</span>
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" onError={() => setBroken(true)} className="w-10 h-10 rounded-lg object-cover" /></a>
}

function useMyRecords(coll, profile, itemId) {
  const [rows, setRows] = useState([])
  const driverId = profile.driverId || profile.uid
  useEffect(() => {
    if (!itemId) return
    const q = query(collection(db, coll), where('driverId', '==', driverId), where('equipmentId', '==', itemId))
    return onSnapshot(q, s => setRows(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))), () => setRows([]))
  }, [coll, driverId, itemId])
  return rows
}

function useMyTransfers(profile) {
  const [rows, setRows] = useState([])
  const driverId = profile.driverId || profile.uid
  useEffect(() => {
    const q = query(collection(db, 'transfer_requests'), where('driverId', '==', driverId))
    return onSnapshot(q, s => setRows(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))), () => setRows([]))
  }, [driverId])
  return rows
}

function DriverHome() {
  const { userProfile } = useAuth()
  const { t } = useT()
  const [item, setItem] = useState(null)
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null) // 'reading' | 'oil' | 'fault'
  const [editTarget, setEditTarget] = useState(null)
  const { assignedItemId, assignedItemType } = userProfile
  const itemType = assignedItemType === 'vehicle' ? 'vehicle' : 'equipment'

  useEffect(() => {
    if (!assignedItemId) { setItem(null); setLoading(false); return }
    const coll = itemType === 'vehicle' ? 'vehicles' : 'equipments'
    return onSnapshot(doc(db, coll, assignedItemId),
      s => { setItem(s.exists() ? { id: s.id, ...s.data() } : null); setLoading(false) },
      () => { setItem(null); setLoading(false) })
  }, [assignedItemId, itemType])

  const readings = useMyRecords('meter_readings', userProfile, assignedItemId)
  const oils = useMyRecords('oil_changes', userProfile, assignedItemId)
  const transfers = useMyTransfers(userProfile)
  const hasPending = transfers[0]?.status === 'pending'

  if (loading) return <LoadingSpinner />
  if (!item) return (
    <div className="space-y-3">
      <TransferStatus transfers={transfers} />
      <div className="card text-center">
        <div className="text-4xl mb-3">🚧</div>
        <h2 className="text-white font-bold mb-1">{t('noMachine')}</h2>
        <p className="text-slate-400 text-sm">{t('noMachineHint')}</p>
        {!hasPending && <button onClick={() => setModal('transfer')} className="btn-secondary justify-center mt-4 w-full"><Repeat className="w-4 h-4" /> {t('requestTransfer')}</button>}
      </div>
      <TransferModal isOpen={modal === 'transfer'} onClose={() => setModal(null)} ctx={{ item: null, itemType, profile: userProfile }} />
    </div>
  )

  const unit = item.meterType === 'hours' ? t('hours') : t('km')
  const ctx = { item, itemType, profile: userProfile }
  const today = riyadhDayNum()
  const latest = readings[0]
  const canEdit = (r, i) => i === 0 && r.dayNum === today && Number(r.reading) === Number(item.currentReading)
  const openEdit = (r, i) => {
    setEditTarget({ record: r, minValue: Number(readings[i + 1]?.reading || 0) })
    setModal('reading')
  }
  const close = () => { setModal(null); setEditTarget(null) }

  return (
    <div className="space-y-4">
      <TransferStatus transfers={transfers} />
      <div className="card">
        <div className="text-xs text-slate-500 mb-1">{t('myMachine')}</div>
        <div className="text-xl font-bold text-white">{item.name}</div>
        {item.plateNumber && <div className="text-sm text-slate-400 mt-1">{t('plate')}: {item.plateNumber}</div>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card"><Gauge className="w-5 h-5 text-primary-400 mb-2" />
          <div className="text-xs text-slate-500">{t('currentReading')}</div>
          <div className="text-lg font-bold text-white">{fmtNum(item.currentReading)} {unit}</div></div>
        <div className="card"><Droplets className="w-5 h-5 text-amber-400 mb-2" />
          <div className="text-xs text-slate-500">{t('lastOil')}</div>
          <div className="text-lg font-bold text-white">{fmtNum(item.lastOilChangeReading)} {unit}</div></div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <button onClick={() => setModal('reading')} className="btn-primary justify-center py-4 text-base"><Gauge className="w-5 h-5" /> {t('addReading')}</button>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setModal('oil')} className="btn-secondary justify-center py-3"><Droplets className="w-5 h-5" /> {t('oilChange')}</button>
          <button onClick={() => setModal('fault')} className="btn-secondary justify-center py-3"><AlertTriangle className="w-5 h-5" /> {t('reportFault')}</button>
        </div>
      </div>

      <div className="card space-y-2">
        <div className="text-sm font-bold text-white">{t('myRecords')} — {t('readings')}</div>
        {readings.length === 0 && <div className="text-sm text-slate-500">{t('noRecords')}</div>}
        {readings.slice(0, 8).map((r, i) => (
          <div key={r.id} className="flex items-center gap-3 p-2 bg-slate-900 rounded-xl">
            <Thumb url={r.photoUrl} />
            <div className="flex-1 min-w-0">
              <div className="text-white font-bold text-sm">{fmtNum(r.reading)} {unit}</div>
              <div className="text-xs text-slate-500">{r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString('en-GB') : '...'}</div>
            </div>
            {canEdit(r, i) && <button onClick={() => openEdit(r, i)} className="btn-ghost p-2" title={t('editToday')}><Pencil className="w-4 h-4" /></button>}
          </div>
        ))}
      </div>

      <div className="card space-y-2">
        <div className="text-sm font-bold text-white">{t('myRecords')} — {t('oilChanges')}</div>
        {oils.length === 0 && <div className="text-sm text-slate-500">{t('noRecords')}</div>}
        {oils.slice(0, 5).map(o => (
          <div key={o.id} className="flex items-center gap-3 p-2 bg-slate-900 rounded-xl">
            <Thumb url={o.photoUrl} />
            <div className="flex-1">
              <div className="text-white font-bold text-sm">{fmtNum(o.reading)} {unit}</div>
              <div className="text-xs text-slate-500">{o.date}</div>
            </div>
          </div>
        ))}
      </div>

      {!hasPending && (
        <button onClick={() => setModal('transfer')} className="btn-ghost w-full justify-center text-slate-400 text-sm"><Repeat className="w-4 h-4" /> {t('requestTransfer')}</button>
      )}

      <TransferModal isOpen={modal === 'transfer'} onClose={close} ctx={ctx} />
      <ReadingModal isOpen={modal === 'reading'} onClose={close} ctx={ctx} edit={editTarget} />
      <OilModal isOpen={modal === 'oil'} onClose={close} ctx={ctx} />
      <FaultModal isOpen={modal === 'fault'} onClose={close} ctx={ctx} />
    </div>
  )
}

export default function DriverRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<DriverLayout />}>
        <Route index element={<DriverHome />} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
