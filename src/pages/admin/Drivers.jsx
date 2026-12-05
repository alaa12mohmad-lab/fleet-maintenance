// src/pages/admin/Drivers.jsx
import { useState, useEffect, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Truck, UserPlus, KeyRound, Repeat, ToggleLeft, ToggleRight, Copy } from 'lucide-react'
import toast from 'react-hot-toast'
import { getAllUsers, toggleUserStatus } from '../../firebase/firestore'
import { createDriver, assignDriverToItem, replaceDriverAccount, emailToUsername } from '../../firebase/drivers'
import { useAuth } from '../../context/AuthContext'
import { Modal, LoadingSpinner } from '../../components/Common'
import { formatDate } from '../../utils/calculations'

const itemLabel = (i) => `${i.name}${i.plateNumber ? ' — ' + i.plateNumber : ''}`

function ItemSelect({ value, onChange, equipment, vehicles }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className="input-field">
      <option value="">— بدون معدة —</option>
      <optgroup label="المعدات">
        {equipment.map(i => <option key={i.id} value={`equipment:${i.id}`}>{itemLabel(i)}</option>)}
      </optgroup>
      <optgroup label="السيارات">
        {vehicles.map(i => <option key={i.id} value={`vehicle:${i.id}`}>{itemLabel(i)}</option>)}
      </optgroup>
    </select>
  )
}

const splitSel = (v) => { const [t, id] = (v || '').split(':'); return { itemType: t || '', itemId: id || '' } }

function Credentials({ username, password, onClose }) {
  const text = `اسم المستخدم: ${username}\nكلمة السر: ${password}\nالرابط: https://fleet-maintenance-6f3c2.web.app`
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-300">تم الإنشاء. أرسل البيانات دي للسائق (مش هتظهر تاني):</p>
      <pre className="p-3 bg-slate-900 rounded-xl text-sm text-white whitespace-pre-wrap" dir="ltr">{text}</pre>
      <div className="flex gap-3">
        <button className="btn-secondary flex-1 justify-center" onClick={() => { navigator.clipboard?.writeText(text); toast.success('تم النسخ') }}>
          <Copy className="w-4 h-4" /> نسخ
        </button>
        <button className="btn-primary flex-1 justify-center" onClick={onClose}>تم</button>
      </div>
    </div>
  )
}

function AddDriverModal({ isOpen, onClose, onDone, equipment, vehicles }) {
  const { currentUser } = useAuth()
  const [form, setForm] = useState({ displayName: '', username: '', password: '', sel: '' })
  const [loading, setLoading] = useState(false)
  const [created, setCreated] = useState(null)

  useEffect(() => { if (isOpen) { setForm({ displayName: '', username: '', password: '', sel: '' }); setCreated(null) } }, [isOpen])
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await createDriver({ ...form, ...splitSel(form.sel) }, currentUser.uid)
      setCreated({ username: form.username.trim().toLowerCase(), password: form.password })
      onDone()
    } catch (err) {
      toast.error(err.code === 'auth/email-already-in-use' ? 'اسم المستخدم مستخدم قبل كده' : err.message)
    } finally { setLoading(false) }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="إضافة سائق" size="md">
      {created ? <Credentials {...created} onClose={onClose} /> : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">اسم السائق *</label>
            <input className="input-field" value={form.displayName} onChange={e => set('displayName', e.target.value)} required />
          </div>
          <div>
            <label className="label">اسم المستخدم (إنجليزي) *</label>
            <input className="input-field" dir="ltr" value={form.username} onChange={e => set('username', e.target.value)} placeholder="ahmad1" required />
          </div>
          <div>
            <label className="label">كلمة السر * (6 أحرف على الأقل)</label>
            <input className="input-field" dir="ltr" value={form.password} onChange={e => set('password', e.target.value)} required />
          </div>
          <div>
            <label className="label">المعدة / السيارة</label>
            <ItemSelect value={form.sel} onChange={v => set('sel', v)} equipment={equipment} vehicles={vehicles} />
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">إلغاء</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'جاري الإنشاء...' : 'إنشاء الحساب'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function AssignModal({ driver, onClose, onDone, equipment, vehicles }) {
  const { currentUser } = useAuth()
  const [sel, setSel] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => { if (driver) setSel(driver.assignedItemId ? `${driver.assignedItemType}:${driver.assignedItemId}` : '') }, [driver])

  const save = async () => {
    setLoading(true)
    try {
      const { itemId, itemType } = splitSel(sel)
      await assignDriverToItem(driver, itemId, itemType, currentUser.uid)
      toast.success('تم تغيير المعدة')
      onDone(); onClose()
    } catch (err) { toast.error(err.message) } finally { setLoading(false) }
  }

  return (
    <Modal isOpen={!!driver} onClose={onClose} title={`المعدة المسؤول عنها: ${driver?.displayName || ''}`} size="md">
      <div className="space-y-4">
        <ItemSelect value={sel} onChange={setSel} equipment={equipment} vehicles={vehicles} />
        <p className="text-xs text-slate-500">السجلات القديمة للسائق تفضل باسمه على المعدة السابقة.</p>
        <div className="flex gap-3">
          <button onClick={onClose} className="btn-secondary flex-1">إلغاء</button>
          <button onClick={save} disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'جاري الحفظ...' : 'حفظ'}</button>
        </div>
      </div>
    </Modal>
  )
}

function NewPasswordModal({ driver, onClose, onDone }) {
  const { currentUser } = useAuth()
  const [form, setForm] = useState({ username: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [created, setCreated] = useState(null)

  useEffect(() => {
    if (driver) {
      const base = (driver.username || emailToUsername(driver.email)).replace(/-\d+$/, '')
      setForm({ username: `${base}-${Math.floor(Math.random() * 90 + 10)}`, password: '' })
      setCreated(null)
    }
  }, [driver])

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await replaceDriverAccount(driver, form, currentUser.uid)
      setCreated({ username: form.username.trim().toLowerCase(), password: form.password })
      onDone()
    } catch (err) {
      toast.error(err.code === 'auth/email-already-in-use' ? 'اسم المستخدم مستخدم قبل كده' : err.message)
    } finally { setLoading(false) }
  }

  return (
    <Modal isOpen={!!driver} onClose={onClose} title={`كلمة سر جديدة: ${driver?.displayName || ''}`} size="md">
      {created ? <Credentials {...created} onClose={onClose} /> : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-xs text-amber-300 bg-amber-900/20 p-3 rounded-lg">
            هيتعمل للسائق دخول جديد (اسم مستخدم جديد + كلمة سر)، والدخول القديم هيتعطل. كل سجلاته ومعدته بتفضل زي ما هي.
          </p>
          <div>
            <label className="label">اسم المستخدم الجديد</label>
            <input className="input-field" dir="ltr" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} required />
          </div>
          <div>
            <label className="label">كلمة السر الجديدة</label>
            <input className="input-field" dir="ltr" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">إلغاء</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'جاري الإنشاء...' : 'إنشاء'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default function AdminDrivers() {
  const { equipment = [], vehicles = [] } = useOutletContext() || {}
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [assignTarget, setAssignTarget] = useState(null)
  const [pwTarget, setPwTarget] = useState(null)

  const load = () => getAllUsers().then(d => { setUsers(d); setLoading(false) }).catch(() => setLoading(false))
  useEffect(() => { load() }, [])

  const drivers = useMemo(() => users.filter(u => u.role === 'driver' && !u.replacedBy), [users])

  const findItem = (d) => {
    if (!d.assignedItemId) return null
    const list = d.assignedItemType === 'vehicle' ? vehicles : equipment
    return list.find(i => i.id === d.assignedItemId) || null
  }

  const handleToggle = async (d) => {
    try { await toggleUserStatus(d.id, !d.isActive); toast.success(d.isActive ? 'تم تعطيل السائق' : 'تم تفعيل السائق'); load() }
    catch { toast.error('حدث خطأ') }
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="space-y-5 animate-in">
      <div className="page-header">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Truck className="w-6 h-6" /> السائقون</h1>
          <p className="text-slate-400 text-sm">{drivers.length} سائق</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary"><UserPlus className="w-4 h-4" /> إضافة سائق</button>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="table-header">
                <th className="px-4 py-3 text-right">السائق</th>
                <th className="px-4 py-3 text-right">اسم المستخدم</th>
                <th className="px-4 py-3 text-right">المعدة</th>
                <th className="px-4 py-3 text-right">الحالة</th>
                <th className="px-4 py-3 text-right">آخر دخول</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {drivers.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500 text-sm">لا يوجد سائقون بعد</td></tr>
              )}
              {drivers.map(d => {
                const item = findItem(d)
                const sameItemCount = d.assignedItemId ? drivers.filter(x => x.isActive && x.assignedItemId === d.assignedItemId).length : 0
                return (
                  <tr key={d.id} className="table-row">
                    <td className="px-4 py-3 font-semibold text-white text-sm">{d.displayName}</td>
                    <td className="px-4 py-3 text-sm text-slate-300" dir="ltr">{d.username || emailToUsername(d.email)}</td>
                    <td className="px-4 py-3 text-sm text-slate-300">
                      {item ? itemLabel(item) : <span className="text-slate-500">غير محدد</span>}
                      {sameItemCount > 1 && <span className="badge-red ms-2 mr-2">أكثر من سائق</span>}
                    </td>
                    <td className="px-4 py-3">{d.isActive ? <span className="badge-green">نشط</span> : <span className="badge-red">معطل</span>}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{formatDate(d.lastLogin) || 'لم يدخل بعد'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button title="تغيير المعدة" onClick={() => setAssignTarget(d)} className="btn-ghost p-1.5"><Repeat className="w-4 h-4" /></button>
                        <button title="كلمة سر جديدة" onClick={() => setPwTarget(d)} className="btn-ghost p-1.5"><KeyRound className="w-4 h-4" /></button>
                        <button title="تفعيل/تعطيل" onClick={() => handleToggle(d)} className={`p-1.5 rounded-lg ${d.isActive ? 'text-amber-400 hover:bg-amber-900/20' : 'text-emerald-400 hover:bg-emerald-900/20'}`}>
                          {d.isActive ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AddDriverModal isOpen={showAdd} onClose={() => setShowAdd(false)} onDone={load} equipment={equipment} vehicles={vehicles} />
      <AssignModal driver={assignTarget} onClose={() => setAssignTarget(null)} onDone={load} equipment={equipment} vehicles={vehicles} />
      <NewPasswordModal driver={pwTarget} onClose={() => setPwTarget(null)} onDone={load} />
    </div>
  )
}
