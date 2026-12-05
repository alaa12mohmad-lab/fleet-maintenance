// src/context/AuthContext.jsx
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '../firebase/config'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase/config'
import { ADMIN_EMAIL, getAdminPermissions } from '../firebase/auth'

const AuthContext = createContext(null)

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const profileUnsub = useRef(null)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (profileUnsub.current) { profileUnsub.current(); profileUnsub.current = null }
      setCurrentUser(user)
      if (user) {
        try {
          if (user.email === ADMIN_EMAIL) {
            setUserProfile({
              uid: user.uid,
              email: user.email,
              displayName: 'علاء - المدير',
              role: 'admin',
              isActive: true,
              permissions: getAdminPermissions(),
            })
          } else {
            // متابعة حية لملف المستخدم (يتحدث فورًا لو تغيّرت المعدة أو التفعيل)
            await new Promise((resolve) => {
              let first = true
              profileUnsub.current = onSnapshot(doc(db, 'users', user.uid), (snap) => {
                const profile = snap.exists() ? { id: snap.id, ...snap.data() } : null
                setUserProfile(profile && profile.isActive ? profile : null)
                if (first) { first = false; resolve() }
              }, () => { setUserProfile(null); if (first) { first = false; resolve() } })
            })
          }
        } catch (err) {
          console.error('Error fetching user profile:', err)
          setUserProfile(null)
        }
      } else {
        setUserProfile(null)
      }
      setLoading(false)
    })
    return () => { unsub(); if (profileUnsub.current) profileUnsub.current() }
  }, [])

  const isAdmin = userProfile?.role === 'admin' || currentUser?.email === ADMIN_EMAIL
  const hasPermission = (perm) => isAdmin || userProfile?.permissions?.[perm] === true

  const value = {
    currentUser,
    userProfile,
    loading,
    isAdmin,
    hasPermission,
  }

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  )
}
