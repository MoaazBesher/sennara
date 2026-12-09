import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'

const AuthContext = createContext(null)

const AUTH_ERROR_MESSAGES = {
  'auth/email-already-in-use': 'الإيميل ده مستخدم بالفعل',
  'auth/invalid-credential': 'الإيميل أو الباسورد غلط',
  'auth/wrong-password': 'الإيميل أو الباسورد غلط',
  'auth/user-not-found': 'الإيميل أو الباسورد غلط',
  'auth/invalid-email': 'صيغة الإيميل مش صحيحة',
  'auth/weak-password': 'الباسورد لازم 6 حروف على الأقل',
  'auth/network-request-failed': 'في مشكلة في الاتصال. جرّب تاني.',
  'auth/too-many-requests': 'حاولت كتير. استنى شوية وجرّب تاني.',
}

function mapAuthError(err) {
  const code = err?.code || ''
  if (AUTH_ERROR_MESSAGES[code]) {
    return AUTH_ERROR_MESSAGES[code]
  }
  return 'مش قادرين نكمّل العملية دلوقتي. جرّب تاني.'
}

async function loadUserProfile(uid) {
  const userSnap = await getDoc(doc(db, 'users', uid))
  if (!userSnap.exists()) {
    return null
  }
  const userData = userSnap.data()
  if (userData.role === 'student') {
    const studentSnap = await getDoc(doc(db, 'studentProfiles', uid))
    const studentData = studentSnap.exists() ? studentSnap.data() : null
    return {
      ...userData,
      university: studentData?.university ?? '',
      faculty: studentData?.faculty ?? '',
      year: studentData?.year ?? null,
      serviceAreas: Array.isArray(studentData?.serviceAreas)
        ? studentData.serviceAreas
        : [],
    }
  }
  return userData
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser
    if (!current) {
      setProfile(null)
      return null
    }
    const loaded = await loadUserProfile(current.uid)
    setProfile(loaded)
    return loaded
  }, [])

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser)

      if (!firebaseUser) {
        setProfile(null)
        setLoading(false)
        return
      }

      try {
        const loaded = await loadUserProfile(firebaseUser.uid)
        setProfile(loaded)
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load user profile:', err)
        }
        setProfile(null)
      } finally {
        setLoading(false)
      }
    })

    return () => unsubscribe()
  }, [])

  async function signUp({
    email,
    password,
    name,
    phone,
    city,
    role,
    university,
    faculty,
    year,
    serviceAreas,
  }) {
    setError(null)
    let createdUser = null

    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password)
      createdUser = credential.user

      await updateProfile(createdUser, { displayName: name })

      const userDoc = {
        role,
        name,
        phone,
        city,
        isAnonymousDefault: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }

      // Write users/{uid} before studentProfiles/{uid} because security rules
      // read the role from users/{uid}.
      await setDoc(doc(db, 'users', createdUser.uid), userDoc)

      const resolvedAreas =
        Array.isArray(serviceAreas) && serviceAreas.length > 0
          ? serviceAreas
          : [city]

      if (role === 'student') {
        await setDoc(doc(db, 'studentProfiles', createdUser.uid), {
          uid: createdUser.uid,
          name,
          university,
          faculty,
          year: Number(year),
          serviceAreas: resolvedAreas,
          requiredCaseTypes: [],
          completedCases: 0,
          ratingAvg: 0,
          ratingCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      }

      setProfile({
        role,
        name,
        phone,
        city,
        isAnonymousDefault: true,
        ...(role === 'student'
          ? {
              university,
              faculty,
              year: Number(year),
              serviceAreas: resolvedAreas,
            }
          : {}),
      })

      return createdUser
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Sign up failed:', err)
      }

      if (createdUser) {
        try {
          await firebaseSignOut(auth)
        } catch (signOutErr) {
          if (import.meta.env.DEV) {
            console.error('Failed to sign out after profile error:', signOutErr)
          }
        }
      }

      const message = mapAuthError(err)
      setError(message)
      throw new Error(message)
    }
  }

  async function signIn(email, password) {
    setError(null)
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password)
      return credential.user
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Sign in failed:', err)
      }
      const message = mapAuthError(err)
      setError(message)
      throw new Error(message)
    }
  }

  async function signOut() {
    setError(null)
    try {
      await firebaseSignOut(auth)
      setProfile(null)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Sign out failed:', err)
      }
      const message = mapAuthError(err)
      setError(message)
      throw new Error(message)
    }
  }

  const value = {
    user,
    profile,
    role: profile?.role ?? null,
    loading,
    error,
    signUp,
    signIn,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
