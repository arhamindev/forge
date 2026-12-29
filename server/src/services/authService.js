import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { HttpError } from '../middleware/http.js'

export const SESSION_COOKIE = 'forge_session'
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return { passwordSalt: salt, passwordHash: hash }
}

export function verifyPassword(password, user) {
  if (!user?.passwordSalt || !user?.passwordHash) return false
  const candidate = scryptSync(password, user.passwordSalt, 64)
  const expected = Buffer.from(user.passwordHash, 'hex')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function createSessionToken() {
  const token = randomBytes(32).toString('hex')
  return { token, tokenHash: hashSessionToken(token) }
}

export function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    country: user.country,
    city: user.city,
    areaCode: user.areaCode,
    address: user.address,
    createdAt: user.createdAt,
  }
}

function asString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function collectFieldErrors(raw, { requireEmail = false } = {}) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const values = {
    fullName: asString(source.fullName ?? source.recipientName),
    email: asString(source.email).toLowerCase(),
    phone: asString(source.phone),
    country: asString(source.country),
    city: asString(source.city),
    areaCode: asString(source.areaCode),
    address: asString(source.address),
    password: typeof source.password === 'string' ? source.password : '',
    confirmPassword: typeof source.confirmPassword === 'string' ? source.confirmPassword : '',
  }
  const errors = {}

  if (values.fullName.length < 2 || values.fullName.length > 120) {
    errors.fullName = 'Enter your full name (2–120 characters).'
  }
  if (requireEmail || source.email !== undefined) {
    if (!EMAIL_PATTERN.test(values.email) || values.email.length > 254) {
      errors.email = 'Enter a valid email address.'
    }
  }
  const phoneDigits = values.phone.replace(/\D/g, '')
  if (!/^[+()\d\s.-]{7,24}$/.test(values.phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phone = 'Enter a valid phone number (7–15 digits).'
  }
  if (values.country.length < 2 || values.country.length > 80) {
    errors.country = 'Enter your country.'
  }
  if (values.city.length < 2 || values.city.length > 80) {
    errors.city = 'Enter your city.'
  }
  if (values.areaCode.length < 2 || values.areaCode.length > 16 || !/^[A-Za-z0-9][A-Za-z0-9\s-]*$/.test(values.areaCode)) {
    errors.areaCode = 'Enter a valid city or area code (2–16 characters).'
  }
  if (values.address.length < 8 || values.address.length > 300) {
    errors.address = 'Enter your complete delivery address (8–300 characters).'
  }
  if (source.password !== undefined || source.confirmPassword !== undefined || source.email !== undefined) {
    if (values.password.length < 8 || values.password.length > 128) {
      errors.password = 'Password must be 8–128 characters.'
    } else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
      errors.password = 'Password must include at least one letter and one number.'
    }
    if (values.confirmPassword !== values.password) {
      errors.confirmPassword = 'Passwords do not match.'
    }
  }

  return { values, errors }
}

function throwIfInvalid(errors) {
  const keys = Object.keys(errors)
  if (keys.length) {
    throw new HttpError(400, 'validation_error', errors[keys[0]], errors)
  }
}

export function validateRegistration(body) {
  const { values, errors } = collectFieldErrors(body, { requireEmail: true })
  throwIfInvalid(errors)
  return {
    fullName: values.fullName,
    email: values.email,
    phone: values.phone,
    country: values.country,
    city: values.city,
    areaCode: values.areaCode,
    address: values.address,
    password: values.password,
  }
}

export function validateProfileUpdate(body) {
  const { values, errors } = collectFieldErrors(body)
  delete errors.email
  throwIfInvalid(errors)
  return {
    fullName: values.fullName,
    phone: values.phone,
    country: values.country,
    city: values.city,
    areaCode: values.areaCode,
    address: values.address,
  }
}

export function validateDelivery(body) {
  const { values, errors } = collectFieldErrors(body)
  delete errors.email
  throwIfInvalid(errors)
  return {
    recipientName: values.fullName,
    phone: values.phone,
    country: values.country,
    city: values.city,
    areaCode: values.areaCode,
    address: values.address,
  }
}

export function validateLogin(body) {
  const source = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const email = asString(source.email).toLowerCase()
  const password = typeof source.password === 'string' ? source.password : ''
  const errors = {}
  if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address.'
  if (!password) errors.password = 'Enter your password.'
  throwIfInvalid(errors)
  return { email, password }
}
