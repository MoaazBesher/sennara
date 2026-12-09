const ERROR_MAP = {
  'permission-denied': 'مش مسموح لك بالعملية دي.',
  unauthenticated: 'لازم تسجل دخول الأول.',
  'not-found': 'البيانات المطلوبة مش موجودة.',
  'already-exists': 'بعتّ طلب على الحالة دي قبل كده.',
  'failed-precondition': 'العملية مش متاحة دلوقتي. حدّث الصفحة وجرّب تاني.',
  unavailable: 'في مشكلة في الاتصال. جرّب تاني.',
  'resource-exhausted': 'في ضغط على الخدمة دلوقتي. جرّب بعد شوية.',
  'auth/network-request-failed': 'في مشكلة في الاتصال. جرّب تاني.',
  'auth/email-already-in-use': 'الإيميل ده مستخدم بالفعل',
  'auth/invalid-credential': 'الإيميل أو الباسورد غلط',
  'auth/wrong-password': 'الإيميل أو الباسورد غلط',
  'auth/user-not-found': 'الإيميل أو الباسورد غلط',
  'auth/invalid-email': 'صيغة الإيميل مش صحيحة',
  'auth/weak-password': 'الباسورد لازم 6 حروف على الأقل',
  'auth/too-many-requests': 'حاولت كتير. استنى شوية وجرّب تاني.',
  'case-missing': 'الحالة مش موجودة.',
  'not-owner': 'مش مسموح لك تعدل الحالة دي.',
  'case-not-open': 'الحالة دي مش مفتوحة دلوقتي.',
  'request-missing': 'الطلب مش موجود.',
  'request-not-pending': 'الطلب ده مش قيد المراجعة.',
  'student-profile-missing': 'ملف الطالب مش موجود.',
  'photo-budget-exceeded': 'الصور كبيرة على الحالة. شيل صورة وجرّب تاني.',
  'invalid-image-type': 'الصور المسموحة JPG أو PNG أو WebP بس.',
  'image-source-too-large': 'الصورة كبيرة أوي. اختار صورة أصغر.',
  'image-compress-failed': 'الصورة لسه كبيرة بعد الضغط. جرّب صورة تانية.',
  'avatar-too-large': 'الصورة كبيرة. جرّب صورة تانية.',
  'image-read-failed': 'مش قادرين نقرأ الصورة. جرّب صورة تانية.',
  'canvas-failed': 'مش قادرين نجهز الصورة. جرّب تاني.',
  'chat-unavailable': 'المحادثة دي مش متاحة.',
  'invalid-message': 'الرسالة غير صالحة.',
  'review-not-allowed': 'مش مسموح تقييم الحالة دي.',
}

const FALLBACK_MESSAGE = 'مش قادرين نكمل العملية. جرّب تاني.'

export function toArabicError(err) {
  const code = err?.code || ''
  if (code && ERROR_MAP[code]) {
    return ERROR_MAP[code]
  }
  const key = err?.message || ''
  if (key && ERROR_MAP[key]) {
    return ERROR_MAP[key]
  }
  return FALLBACK_MESSAGE
}
