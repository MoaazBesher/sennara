import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth'
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { toArabicError } from '../lib/errors'
import { auth, db } from '../lib/firebase'
import { pingLastActive } from '../lib/students'

const LAST_ACTIVE_PING_KEY = 'sennara:lastActivePing'
const ONE_HOUR_MS = 60 * 60 * 1000

const AuthContext = createContext(null)

async function loadUserProfile(uid) {
  const userSnap = await getDoc(doc(db, 'users', uid))
  if (!userSnap.exists()) {
    return { userProfile: null, studentProfile: null }
  }
  const userData = userSnap.data()
  if (userData.role === 'student') {
    const studentSnap = await getDoc(doc(db, 'studentProfiles', uid))
    const studentData = studentSnap.exists() ? studentSnap.data() : null
    return {
      userProfile: {
        ...userData,
        university: studentData?.university ?? '',
        faculty: studentData?.faculty ?? '',
        year: studentData?.year ?? null,
        serviceAreas: Array.isArray(studentData?.serviceAreas)
          ? studentData.serviceAreas
          : [],
      },
      studentProfile: studentData,
    }
  }
  return { userProfile: userData, studentProfile: null }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [studentProfile, setStudentProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser
    if (!current) {
      setProfile(null)
      setStudentProfile(null)
      return null
    }
    const { userProfile, studentProfile: loadedStudent } = await loadUserProfile(
      current.uid
    )
    setProfile(userProfile)
    setStudentProfile(loadedStudent)
    return userProfile
  }, [])

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser)

      if (!firebaseUser) {
        setProfile(null)
        setStudentProfile(null)
        setLoading(false)
        return
      }

      try {
        const { userProfile, studentProfile: loadedStudent } =
          await loadUserProfile(firebaseUser.uid)
        setProfile(userProfile)
        setStudentProfile(loadedStudent)

        if (userProfile?.role === 'student' && loadedStudent) {
          try {
            const lastPing = Number(localStorage.getItem(LAST_ACTIVE_PING_KEY) || 0)
            if (Date.now() - lastPing >= ONE_HOUR_MS) {
              localStorage.setItem(LAST_ACTIVE_PING_KEY, String(Date.now()))
              pingLastActive(firebaseUser.uid)
            }
          } catch {
            // Ignore storage or ping errors
          }
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load user profile:', err)
        }
        setProfile(null)
        setStudentProfile(null)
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
        const studentDoc = {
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
        }
        await setDoc(doc(db, 'studentProfiles', createdUser.uid), studentDoc)
        setStudentProfile(studentDoc)
      } else {
        setStudentProfile(null)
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

      const message = toArabicError(err)
      setError(message)
      throw err
    }
  }

  async function saveProfile({
    name,
    phone,
    city,
    area,
    bio,
    avatar,
    university,
    faculty,
    year,
    serviceAreas,
  }) {
    const current = auth.currentUser
    if (!current || !profile) {
      throw new Error('المستخدم مش مسجل دخول.')
    }

    if (profile.role === 'student') {
      const batch = writeBatch(db)
      batch.update(doc(db, 'users', current.uid), {
        name,
        phone,
        city,
        bio,
        avatar,
        updatedAt: serverTimestamp(),
      })
      batch.update(doc(db, 'studentProfiles', current.uid), {
        name,
        bio,
        avatar,
        university,
        faculty,
        year: Number(year),
        serviceAreas,
        requiredCaseTypes: Array.isArray(studentProfile?.requiredCaseTypes)
          ? studentProfile.requiredCaseTypes
          : [],
        updatedAt: serverTimestamp(),
      })
      await batch.commit()
    } else {
      await updateDoc(doc(db, 'users', current.uid), {
        name,
        phone,
        city,
        area,
        bio,
        avatar,
        updatedAt: serverTimestamp(),
      })
    }

    if (current.displayName !== name) {
      try {
        await updateProfile(current, { displayName: name })
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to update auth displayName:', err)
        }
      }
    }

    await refreshProfile()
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
      const message = toArabicError(err)
      setError(message)
      throw err
    }
  }

  async function signOut() {
    setError(null)
    try {
      await firebaseSignOut(auth)
      setProfile(null)
      setStudentProfile(null)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Sign out failed:', err)
      }
      const message = toArabicError(err)
      setError(message)
      throw err
    }
  }

  const value = {
    user,
    profile,
    studentProfile,
    role: profile?.role ?? null,
    loading,
    error,
    signUp,
    signIn,
    signOut,
    refreshProfile,
    saveProfile,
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
