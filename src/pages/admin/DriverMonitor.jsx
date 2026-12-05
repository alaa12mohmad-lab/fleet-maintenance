// src/pages/admin/DriverMonitor.jsx — متابعة السائقين (المرحلة 3)
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  collection, query, orderBy, limit, onSnapshot, doc, updateDoc, addDoc, serverTimestamp,
} from 'firebase/firestore'
import { Activity, Gauge, Droplets, AlertTriangle, Clock, Pencil, CheckCircle2, Repeat } from 'lucide-react'
import toast from 'react-hot-toast'
import { db } from '../../firebase/config'
import { getAllUsers } from '../../firebase/firestore'
import { useAuth } from '../../context/AuthContext'
import { Modal } from '../../components/Common'
import { resolveTransfer } from '../../firebase/drivers'

const fmtNum = (n) => Number(n || 0).toLocaleString('en-US')
const fmtTime = (ts) => (ts?.toDate ? ts.toDate().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '...')
const daysSince = (ts) => (ts?.toDate ? Math.floor((Date.now() - ts.toDate().getTime()) / 86400000) : null)
const collOf = (type) => (type === 'vehicle' ? 'vehicles' : 'equipments')

function useLive(coll, n = 100) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    const q = query(collection(db, coll), orderBy('createdAt', 'desc'), limit(n))
    return onSnapshot(q, s => setRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setRows([]))
  }, [coll, n])
  return rows
}

function Thumb({ url }) {
  const [broken, setBroken] = useState(false)
  if (!url) return <div className="w-12 h-12 rounded-lg bg-slate-800 flex-shrink-0" />
  if (broken) return <div className="w-12 h-12 rounded-lg bg-slate-800 flex items-center justify-center text-[9px] text-slate-500 text-center flex-shrink-0">الصورة محذوفة</div>
  return <a href={url} target="_blank" rel="noreferrer" className="flex-shrink-0"><img src={url} alt="" onError={() => setBroken(true)} className="w-12 h-12 rounded-lg object-cover" /></a>
}

function EditReadingModal({ record, onClose, equipment, vehicles }) {
  const { currentUser, userProfile } = useAuth()
  const [value, setValue] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => { if (record) setValue(String(record.reading)) }, [record])

  const save = async () => {
    const v = Number(value)
    if (!(v >= 0) || value === '') return toast.error('أدخل قراءة صحيحة')
    setLoading(true)
    try {
      await updateDoc(doc(db, 'meter_readings', record.id), { reading: v, editedAt: serverTimestamp(), editedBy: currentUser.uid })
      const list = record.equipmentType === 'vehicle' ? vehicles : equipment
      const item = list.find(i => i.id === record.equipmentId)
      if (item && Number(item.currentReading) === Number(record.reading)) {
        await updateDoc(doc(db, collOf(record.equipmentType), item.id), { currentReading: v, updatedAt: serverTimestamp() })
      }
      await addDoc(collection(db, 'audit_log'), {
        action: 'edit_reading', recordId: record.id, itemId: record.equipmentId, itemName: record.itemName || '',
        before: Number(record.reading), after: v, driverName: record.driverName || '',
        by: currentUser.uid, byName: userProfile?.displayName || '', at: serverTimestamp(),
      })
      toast.success('تم التعديل وتسجيله في سجل المراجعة')
      onClose()
    } catch (e) { toast.error('حدث خطأ: ' + e.message) } finally { setLoading(false) }
  }

  return (
    <Modal isOpen={!!record} onClose={onClose} title={`تعديل قراءة: ${record?.itemName || ''}`} size="sm">
      <div className="space-y-4">
        <div className="text-xs text-slate-400">القراءة المسجلة: {fmtNum(record?.reading)} — بواسطة {record?.driverName || '—'}</div>
        <input type="number" className="input-field text-xl font-bold" value={value} onChange={e => setValue(e.target.value)} />
        <p className="text-xs text-slate-500">التعديل بيتسجل (القيمة قبل وبعد وباسمك).</p>
        <div className="flex gap-3">
          <button onClick={onClose} className="btn-secondary flex-1">إلغاء</button>
          <button onClick={save} disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'جاري الحفظ...' : 'حفظ'}</button>
        </div>
      </div>
    </Modal>
  )
}

function FeedTab({ equipment, vehicles }) {
  const readings = useLive('meter_readings')
  const oils = useLive('oil_changes')
  const [edit, setEdit] = useState(null)

  const feed = useMemo(() => [
    ...readings.map(r => ({ ...r, _kind: 'reading' })),
    ...oils.map(o => ({ ...o, _kind: 'oil' })),
  ].sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)).slice(0, 100), [readings, oils])

  return (
    <div className="space-y-2">
      {feed.length === 0 && <div className="card text-center text-slate-500 text-sm">لا توجد سجلات</div>}
      {feed.map(r => (
        <div key={r._kind + r.id} className="card p-3 flex items-center gap-3">
          <Thumb url={r.photoUrl} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {r._kind === 'reading' ? <Gauge className="w-4 h-4 text-primary-400" /> : <Droplets className="w-4 h-4 text-amber-400" />}
              <span className="text-white font-bold text-sm">{r.itemName || '—'}</span>
              <span className="text-white text-sm">{fmtNum(r.reading)}</span>
              <span className="text-xs text-slate-500">{r._kind === 'reading' ? 'قراءة' : 'تغيير زيت'}</span>
              {r.editedAt && <span className="badge-blue">معدّلة</span>}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {r.driverName ? `السائق: ${r.driverName}` : 'مدخل من الإدارة'} · {fmtTime(r.createdAt)}
            </div>
          </div>
          {r._kind === 'reading' && <button onClick={() => setEdit(r)} className="btn-ghost p-2"><Pencil className="w-4 h-4" /></button>}
        </div>
      ))}
      <EditReadingModal record={edit} onClose={() => setEdit(null)} equipment={equipment} vehicles={vehicles} />
    </div>
  )
}

function StaleTab({ equipment, vehicles }) {
  const [days, setDays] = useState(3)
  const [drivers, setDrivers] = useState([])
  useEffect(() => { getAllUsers().then(u => setDrivers(u.filter(x => x.role === 'driver' && x.isActive && !x.replacedBy))).catch(() => {}) }, [])

  const rows = useMemo(() => {
    const all = [
      ...equipment.map(i => ({ ...i, _type: 'equipment' })),
      ...vehicles.map(i => ({ ...i, _type: 'vehicle' })),
    ].map(i => ({
      ...i,
      driver: drivers.find(d => d.assignedItemId === i.id),
      since: daysSince(i.lastReadingDate),
    }))
    return all.filter(i => i.since === null || i.since >= days)
      .sort((a, b) => (b.since ?? 9999) - (a.since ?? 9999))
  }, [equipment, vehicles, drivers, days])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-slate-300">
        بدون قراءة منذ
        <select value={days} onChange={e => setDays(Number(e.target.value))} className="input-field w-auto">
          {[1, 3, 7, 14, 30].map(d => <option key={d} value={d}>{d} يوم</option>)}
        </select>
        <span className="text-slate-500">({rows.length})</span>
      </div>
      {rows.length === 0 && <div className="card text-center text-slate-500 text-sm">كل المعدات سجّلت قراءة حديثة</div>}
      {rows.map(i => (
        <div key={i.id} className="card p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-white font-bold text-sm">{i.name}{i.plateNumber ? ` — ${i.plateNumber}` : ''}</div>
            <div className="text-xs text-slate-400">{i.driver ? `السائق: ${i.driver.displayName}` : 'بدون سائق مسند'}</div>
          </div>
          <span className={i.since === null || i.since >= 7 ? 'badge-red' : 'badge-blue'}>
            {i.since === null ? 'لا توجد قراءة' : `${i.since} يوم`}
          </span>
        </div>
      ))}
    </div>
  )
}

const STATUS = { open: ['جديد', 'badge-red'], in_progress: ['قيد المعالجة', 'badge-blue'], resolved: ['تم الحل', 'badge-green'] }

function TransfersTab({ equipment, vehicles }) {
  const { currentUser } = useAuth()
  const reqs = useLive('transfer_requests')
  const [users, setUsers] = useState([])
  const [override, setOverride] = useState({})
  const [busy, setBusy] = useState('')
  const [filter, setFilter] = useState('pending')

  useEffect(() => { getAllUsers().then(setUsers).catch(() => {}) }, [])
  const findDriver = (r) => users.find(u => (u.driverId || u.id) === r.driverId && u.isActive && !u.replacedBy)
  const labelOf = (i) => `${i.name}${i.plateNumber ? ' — ' + i.plateNumber : ''}`

  const finish = async (r, approve) => {
    setBusy(r.id)
    try {
      let finalItem = null
      if (approve) {
        const sel = override[r.id] || `${r.toItemType}:${r.toItemId}`
        const [type, id] = sel.split(':')
        const found = (type === 'vehicle' ? vehicles : equipment).find(i => i.id === id)
        if (!found) throw new Error('المعدة غير موجودة')
        finalItem = { id, type, name: found.name }
      }
      const drv = findDriver(r)
      if (approve && !drv) throw new Error('حساب السائق غير موجود أو معطل')
      await resolveTransfer(r, drv, finalItem, currentUser.uid)
      toast.success(approve ? 'تم النقل' : 'تم الرفض')
    } catch (e) { toast.error(e.message) } finally { setBusy('') }
  }

  const rows = reqs.filter(r => (filter === 'pending' ? r.status === 'pending' : true))
  const STAT = { pending: ['قيد المراجعة', 'badge-blue'], approved: ['موافق عليه', 'badge-green'], rejected: ['مرفوض', 'badge-red'] }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {[['pending', 'المعلّقة'], ['all', 'الكل']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={filter === k ? 'btn-primary' : 'btn-secondary'}>{l}</button>
        ))}
      </div>
      {rows.length === 0 && <div className="card text-center text-slate-500 text-sm">لا توجد طلبات</div>}
      {rows.map(r => {
        const [label, cls] = STAT[r.status] || STAT.pending
        return (
          <div key={r.id} className="card p-3 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-white font-bold text-sm">{r.driverName}</span>
              <span className={cls}>{label}</span>
              <span className="text-xs text-slate-500">{fmtTime(r.createdAt)}</span>
            </div>
            <div className="text-sm text-slate-300">
              من: {r.fromItemName || 'بدون معدة'} ← إلى: <b className="text-white">{r.toItemName}</b>
            </div>
            {r.note && <div className="text-xs text-slate-400">ملاحظة: {r.note}</div>}
            {r.status === 'approved' && <div className="text-xs text-emerald-300">النقل النهائي: {r.finalItemName}{r.edited ? ' (معدّل)' : ''}</div>}
            {r.status === 'pending' && (
              <>
                <select className="input-field" value={override[r.id] || `${r.toItemType}:${r.toItemId}`} onChange={e => setOverride(o => ({ ...o, [r.id]: e.target.value }))}>
                  <optgroup label="المعدات">{equipment.map(i => <option key={i.id} value={`equipment:${i.id}`}>{labelOf(i)}</option>)}</optgroup>
                  <optgroup label="السيارات">{vehicles.map(i => <option key={i.id} value={`vehicle:${i.id}`}>{labelOf(i)}</option>)}</optgroup>
                </select>
                <div className="flex gap-2">
                  <button disabled={busy === r.id} onClick={() => finish(r, false)} className="btn-secondary flex-1 justify-center">رفض</button>
                  <button disabled={busy === r.id} onClick={() => finish(r, true)} className="btn-primary flex-1 justify-center">موافقة</button>
                </div>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

function FaultsTab() {
  const faults = useLive('fault_reports')
  const [filter, setFilter] = useState('active')

  const setStatus = async (f, status) => {
    try {
      await updateDoc(doc(db, 'fault_reports', f.id), {
        status, ...(status === 'resolved' ? { resolvedAt: serverTimestamp() } : {}),
      })
    } catch { toast.error('حدث خطأ') }
  }

  const rows = faults.filter(f => (filter === 'active' ? f.status !== 'resolved' : filter === 'resolved' ? f.status === 'resolved' : true))

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {[['active', 'المفتوحة'], ['resolved', 'المحلولة'], ['all', 'الكل']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={filter === k ? 'btn-primary' : 'btn-secondary'}>{l}</button>
        ))}
      </div>
      {rows.length === 0 && <div className="card text-center text-slate-500 text-sm">لا توجد بلاغات</div>}
      {rows.map(f => {
        const [label, cls] = STATUS[f.status] || STATUS.open
        return (
          <div key={f.id} className="card p-3 space-y-2">
            <div className="flex items-start gap-3">
              <Thumb url={f.photoUrl} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-white font-bold text-sm">{f.itemName}</span>
                  <span className={cls}>{label}</span>
                </div>
                <div className="text-sm text-slate-200 mt-1 whitespace-pre-wrap">{f.description}</div>
                <div className="text-xs text-slate-500 mt-1">{f.driverName} · {fmtTime(f.createdAt)}</div>
              </div>
            </div>
            {f.status !== 'resolved' && (
              <div className="flex gap-2">
                {f.status === 'open' && <button onClick={() => setStatus(f, 'in_progress')} className="btn-secondary flex-1 justify-center text-xs">قيد المعالجة</button>}
                <button onClick={() => setStatus(f, 'resolved')} className="btn-primary flex-1 justify-center text-xs"><CheckCircle2 className="w-4 h-4" /> تم الحل</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function DriverMonitor() {
  const { equipment = [], vehicles = [] } = useOutletContext() || {}
  const [tab, setTab] = useState('feed')
  const tabs = [['feed', 'آخر العمليات', Activity], ['stale', 'بدون قراءة', Clock], ['faults', 'بلاغات الأعطال', AlertTriangle], ['transfers', 'طلبات النقل', Repeat]]

  return (
    <div className="space-y-5 animate-in">
      <div className="page-header">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Activity className="w-6 h-6" /> متابعة السائقين</h1>
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map(([k, l, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={`${tab === k ? 'btn-primary' : 'btn-secondary'} whitespace-nowrap`}>
            <Icon className="w-4 h-4" /> {l}
          </button>
        ))}
      </div>
      {tab === 'feed' && <FeedTab equipment={equipment} vehicles={vehicles} />}
      {tab === 'stale' && <StaleTab equipment={equipment} vehicles={vehicles} />}
      {tab === 'faults' && <FaultsTab />}
      {tab === 'transfers' && <TransfersTab equipment={equipment} vehicles={vehicles} />}
    </div>
  )
}
