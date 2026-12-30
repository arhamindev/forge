import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { authApi } from '../services/auth.js'
import { useBuild } from './BuildContext.jsx'

const AuthContext = createContext(null)

const OFFLINE_MESSAGE = 'The FORGE account service is not reachable right now. Check your connection and try again.'

export function AuthProvider({ children }) {
  const { clearSavedBuildAssociation } = useBuild()
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [bootError, setBootError] = useState('')
  const previousUser = useRef(user)

  useEffect(() => {
    if (previousUser.current && !user) clearSavedBuildAssociation()
    previousUser.current = user
  }, [user, clearSavedBuildAssociation])

  const refreshUser = useCallback(async () => {
    setStatus((current) => current === 'ready' ? current : 'loading')
    try {
      const data = await authApi.me()
      setUser(data?.user ?? null)
      setBootError('')
      setStatus('ready')
      return data?.user ?? null
    } catch (error) {
      setBootError(error?.message || OFFLINE_MESSAGE)
      setStatus('error')
      return null
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    authApi.me(controller.signal)
      .then((data) => {
        if (!active) return
        setUser(data?.user ?? null)
        setBootError('')
        setStatus('ready')
      })
      .catch((error) => {
        if (!active || error?.name === 'AbortError') return
        setBootError(error?.message || OFFLINE_MESSAGE)
        setStatus('error')
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const login = useCallback(async (credentials) => {
    const data = await authApi.login(credentials)
    setUser(data.user)
    setBootError('')
    setStatus('ready')
    return data.user
  }, [])

  const register = useCallback(async (payload) => {
    const data = await authApi.register(payload)
    setUser(data.user)
    setBootError('')
    setStatus('ready')
    return data.user
  }, [])

  const logout = useCallback(async () => {
    await authApi.logout()
    setUser(null)
    setBootError('')
    setStatus('ready')
  }, [])

  const updateProfile = useCallback(async (payload) => {
    const data = await authApi.updateProfile(payload)
    setUser(data.user)
    return data.user
  }, [])

  const applyUser = useCallback((nextUser) => {
    if (!nextUser) return
    setUser(nextUser)
    setBootError('')
    setStatus('ready')
  }, [])

  const value = useMemo(() => ({
    user,
    status,
    bootError,
    refreshUser,
    login,
    register,
    logout,
    updateProfile,
    applyUser,
  }), [user, status, bootError, refreshUser, login, register, logout, updateProfile, applyUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
