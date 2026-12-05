export const paths = {
  home: '/',
  consumption: '/consumption',
  consumptionObject: (id: string) => `/consumption/${encodeURIComponent(id)}`,
  consumptionImport: (id: string) => `/consumption/${encodeURIComponent(id)}/import`,
  // The route patterns of the two object pages, for the router.
  consumptionObjectPattern: '/consumption/:id',
  consumptionImportPattern: '/consumption/:id/import',
  about: '/about',
  signUp: '/sign-up',
  checkEmail: '/check-email',
  // The email links open /confirm-email and /reset-password with `?id=&token=`.
  confirmEmail: '/confirm-email',
  signIn: '/sign-in',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  changePassword: '/change-password',
  devices: '/devices',
  settings: '/settings',
} as const
