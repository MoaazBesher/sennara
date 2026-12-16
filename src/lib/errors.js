import { getLang } from '../i18n'

const ERROR_MAP = {
  'permission-denied': {
    ar: 'مش مسموح لك بالعملية دي.',
    en: 'You do not have permission for this action.',
  },
  unauthenticated: {
    ar: 'لازم تسجل دخول الأول.',
    en: 'You need to sign in first.',
  },
  'not-found': {
    ar: 'البيانات المطلوبة مش موجودة.',
    en: 'The requested data was not found.',
  },
  'already-exists': {
    ar: 'بعتّ طلب على الحالة دي قبل كده.',
    en: 'You already sent a request for this case.',
  },
  'failed-precondition': {
    ar: 'العملية مش متاحة دلوقتي. حدّث الصفحة وجرّب تاني.',
    en: 'This action is unavailable right now. Refresh and try again.',
  },
  unavailable: {
    ar: 'في مشكلة في الاتصال. جرّب تاني.',
    en: 'Connection problem. Try again.',
  },
  'resource-exhausted': {
    ar: 'في ضغط على الخدمة دلوقتي. جرّب بعد شوية.',
    en: 'Service is busy right now. Try again shortly.',
  },
  'auth/network-request-failed': {
    ar: 'في مشكلة في الاتصال. جرّب تاني.',
    en: 'Connection problem. Try again.',
  },
  'auth/email-already-in-use': {
    ar: 'الإيميل ده مستخدم بالفعل',
    en: 'This email is already in use',
  },
  'auth/invalid-credential': {
    ar: 'الإيميل أو الباسورد غلط',
    en: 'Incorrect email or password',
  },
  'auth/wrong-password': {
    ar: 'الإيميل أو الباسورد غلط',
    en: 'Incorrect email or password',
  },
  'auth/user-not-found': {
    ar: 'الإيميل أو الباسورد غلط',
    en: 'Incorrect email or password',
  },
  'auth/invalid-email': {
    ar: 'صيغة الإيميل مش صحيحة',
    en: 'Invalid email format',
  },
  'auth/weak-password': {
    ar: 'الباسورد لازم 6 حروف على الأقل',
    en: 'Password must be at least 6 characters',
  },
  'auth/too-many-requests': {
    ar: 'حاولت كتير. استنى شوية وجرّب تاني.',
    en: 'Too many attempts. Wait a moment and try again.',
  },
  'case-missing': {
    ar: 'الحالة مش موجودة.',
    en: 'This case does not exist.',
  },
  'not-owner': {
    ar: 'مش مسموح لك تعدل الحالة دي.',
    en: 'You are not allowed to edit this case.',
  },
  'case-not-open': {
    ar: 'الحالة دي مش مفتوحة دلوقتي.',
    en: 'This case is not open right now.',
  },
  'request-missing': {
    ar: 'الطلب مش موجود.',
    en: 'Request not found.',
  },
  'request-not-pending': {
    ar: 'الطلب ده مش قيد المراجعة.',
    en: 'This request is no longer pending.',
  },
  'student-profile-missing': {
    ar: 'ملف الطالب مش موجود.',
    en: 'Student profile not found.',
  },
  'photo-budget-exceeded': {
    ar: 'الصور كبيرة على الحالة. شيل صورة وجرّب تاني.',
    en: 'Photos are too large for the case. Remove one and try again.',
  },
  'invalid-image-type': {
    ar: 'الصور المسموحة JPG أو PNG أو WebP بس.',
    en: 'Only JPG, PNG, or WebP images are allowed.',
  },
  'image-source-too-large': {
    ar: 'الصورة كبيرة أوي. اختار صورة أصغر.',
    en: 'Image is too large. Choose a smaller image.',
  },
  'image-compress-failed': {
    ar: 'الصورة لسه كبيرة بعد الضغط. جرّب صورة تانية.',
    en: 'Image is still too large after compression. Try another image.',
  },
  'avatar-too-large': {
    ar: 'الصورة كبيرة. جرّب صورة تانية.',
    en: 'Image is too large. Try another image.',
  },
  'image-read-failed': {
    ar: 'مش قادرين نقرأ الصورة. جرّب صورة تانية.',
    en: 'Could not read image. Try another image.',
  },
  'canvas-failed': {
    ar: 'مش قادرين نجهز الصورة. جرّب تاني.',
    en: 'Could not process image. Try again.',
  },
  'chat-unavailable': {
    ar: 'المحادثة دي مش متاحة.',
    en: 'This chat is unavailable.',
  },
  'invalid-message': {
    ar: 'الرسالة غير صالحة.',
    en: 'Invalid message.',
  },
  'review-not-allowed': {
    ar: 'مش مسموح تقييم الحالة دي.',
    en: 'Review is not allowed for this case.',
  },
}

const FALLBACK_MESSAGE = {
  ar: 'مش قادرين نكمل العملية. جرّب تاني.',
  en: 'Unable to complete the action. Try again.',
}

export function toErrorMessage(err, lang = getLang()) {
  const locale = lang === 'en' ? 'en' : 'ar'
  const code = err?.code || ''
  if (code && ERROR_MAP[code]) {
    return ERROR_MAP[code][locale]
  }
  const key = err?.message || ''
  if (key && ERROR_MAP[key]) {
    return ERROR_MAP[key][locale]
  }
  return FALLBACK_MESSAGE[locale]
}

export function toArabicError(err) {
  return toErrorMessage(err, getLang())
}
