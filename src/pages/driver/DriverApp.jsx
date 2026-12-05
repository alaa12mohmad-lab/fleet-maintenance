// src/pages/driver/DriverApp.jsx
// واجهة السائق (المرحلة 1: عرض المعدة فقط — الإدخال في المرحلة 2)
import { useEffect, useState } from 'react'
import { Routes, Route, Navigate, Outlet, NavLink, useNavigate } from 'react-router-dom'
import { doc, onSnapshot } from 'firebase/firestore'
import { Truck, LogOut, Gauge, Droplets, User } from 'lucide-react'
import toast from 'react-hot-toast'
import { db } from '../../firebase/config'
import { logoutUser } from '../../firebase/auth'
import { useAuth } from '../../context/AuthContext'
import { LoadingSpinner } from '../../components/Common'
import Profile from '../Profile'

function DriverLayout() {
  const { userProfile } = useAuth()
  const navigate = useNavigate()
  const logout = async () => { await logoutUser(); navigate('/login'); toast.success('تم تسجيل الخروج') }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <header className="h-14 bg-slate-900 border-b border-slate-700 flex items-center justify-between px-4">
        <div className="flex items-center gap-2 text-white font-bold text-sm"><Truck className="w-5 h-5 text-primary-400" /> {userProfile?.displayName}</div>
        <div className="flex items-center gap-1">
          <NavLink to="/profile" className="btn-ghost p-2"><User className="w-5 h-5" /></NavLink>
          <button onClick={logout} className="btn-ghost p-2"><LogOut className="w-5 h-5" /></button>
        </div>
      </header>
      <main className="flex-1 p-4 max-w-xl w-full mx-auto"><Outlet /></main>
    </div>
  )
}

function DriverHome() {
  const { userProfile } = useAuth()
  const [item, setItem] = useState(null)
  const [loading, setLoading] = useState(true)
  const { assignedItemId, assignedItemType } = userProfile || {}

  useEffect(() => {
    if (!assignedItemId) { setItem(null); setLoading(false); return }
    const coll = assignedItemType === 'vehicle' ? 'vehicles' : 'equipments'
    return onSnapshot(doc(db, coll, assignedItemId),
      s => { setItem(s.exists() ? { id: s.id, ...s.data() } : null); setLoading(false) },
      () => { setItem(null); setLoading(false) })
  }, [assignedItemId, assignedItemType])

  if (loading) return <LoadingSpinner />

  if (!item) return (
    <div className="card text-center">
      <div className="text-4xl mb-3">🚧</div>
      <h2 className="text-white font-bold mb-1">لا توجد معدة مسندة لك</h2>
      <p className="text-slate-400 text-sm">تواصل مع المدير لتحديد المعدة.</p>
    </div>
  )

  const unit = item.meterType === 'hours' ? 'ساعة' : 'كم'
  return (
    <div className="space-y-4">
      <div className="card">
        <div className="text-xs text-slate-500 mb-1">معدتك</div>
        <div className="text-xl font-bold text-white">{item.name}</div>
        {item.plateNumber && <div className="text-sm text-slate-400 mt-1">لوحة: {item.plateNumber}</div>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="card">
          <Gauge className="w-5 h-5 text-primary-400 mb-2" />
          <div className="text-xs text-slate-500">القراءة الحالية</div>
          <div className="text-lg font-bold text-white">{Number(item.currentReading || 0).toLocaleString()} {unit}</div>
        </div>
        <div className="card">
          <Droplets className="w-5 h-5 text-amber-400 mb-2" />
          <div className="text-xs text-slate-500">آخر تغيير زيت</div>
          <div className="text-lg font-bold text-white">{Number(item.lastOilChangeReading || 0).toLocaleString()} {unit}</div>
        </div>
      </div>
      <div className="card text-center text-sm text-slate-400">إدخال القراءات وتغيير الزيت وبلاغات الأعطال — قريبًا.</div>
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
