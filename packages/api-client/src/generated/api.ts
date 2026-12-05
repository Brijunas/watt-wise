import { emptyApi as api } from '../empty-api'
const injectedRtkApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAbout: build.query<GetAboutApiResponse, GetAboutApiArg>({
      query: () => ({ url: `/api/v1/about` }),
    }),
    getMe: build.query<GetMeApiResponse, GetMeApiArg>({
      query: () => ({ url: `/api/v1/me` }),
    }),
    register: build.mutation<RegisterApiResponse, RegisterApiArg>({
      query: (queryArg) => ({ url: `/api/v1/auth/register`, method: 'POST', body: queryArg.body }),
    }),
    resendConfirmation: build.mutation<ResendConfirmationApiResponse, ResendConfirmationApiArg>({
      query: (queryArg) => ({
        url: `/api/v1/auth/resend-confirmation`,
        method: 'POST',
        body: queryArg.body,
      }),
    }),
    confirmEmail: build.mutation<ConfirmEmailApiResponse, ConfirmEmailApiArg>({
      query: (queryArg) => ({
        url: `/api/v1/auth/confirm-email`,
        method: 'POST',
        body: queryArg.body,
      }),
    }),
    signIn: build.mutation<SignInApiResponse, SignInApiArg>({
      query: (queryArg) => ({ url: `/api/v1/auth/sign-in`, method: 'POST', body: queryArg.body }),
    }),
    refreshSession: build.mutation<RefreshSessionApiResponse, RefreshSessionApiArg>({
      query: () => ({ url: `/api/v1/auth/refresh`, method: 'POST' }),
    }),
    signOut: build.mutation<SignOutApiResponse, SignOutApiArg>({
      query: () => ({ url: `/api/v1/auth/sign-out`, method: 'POST' }),
    }),
    forgotPassword: build.mutation<ForgotPasswordApiResponse, ForgotPasswordApiArg>({
      query: (queryArg) => ({
        url: `/api/v1/auth/forgot-password`,
        method: 'POST',
        body: queryArg.body,
      }),
    }),
    resetPassword: build.mutation<ResetPasswordApiResponse, ResetPasswordApiArg>({
      query: (queryArg) => ({
        url: `/api/v1/auth/reset-password`,
        method: 'POST',
        body: queryArg.body,
      }),
    }),
    changePassword: build.mutation<ChangePasswordApiResponse, ChangePasswordApiArg>({
      query: (queryArg) => ({
        url: `/api/v1/auth/change-password`,
        method: 'POST',
        body: queryArg.body,
      }),
    }),
    listSessions: build.query<ListSessionsApiResponse, ListSessionsApiArg>({
      query: () => ({ url: `/api/v1/auth/sessions` }),
    }),
    endSession: build.mutation<EndSessionApiResponse, EndSessionApiArg>({
      query: (queryArg) => ({ url: `/api/v1/auth/sessions/${queryArg.id}`, method: 'DELETE' }),
    }),
    signOutEverywhere: build.mutation<SignOutEverywhereApiResponse, SignOutEverywhereApiArg>({
      query: () => ({ url: `/api/v1/auth/sign-out-everywhere`, method: 'POST' }),
    }),
    listConsumptionObjects: build.query<
      ListConsumptionObjectsApiResponse,
      ListConsumptionObjectsApiArg
    >({
      query: () => ({ url: `/api/v1/consumption-objects` }),
    }),
    createConsumptionObject: build.mutation<
      CreateConsumptionObjectApiResponse,
      CreateConsumptionObjectApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects`,
        method: 'POST',
        body: queryArg.body,
      }),
    }),
    updateConsumptionObject: build.mutation<
      UpdateConsumptionObjectApiResponse,
      UpdateConsumptionObjectApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}`,
        method: 'PUT',
        body: queryArg.body,
      }),
    }),
    deleteConsumptionObject: build.mutation<
      DeleteConsumptionObjectApiResponse,
      DeleteConsumptionObjectApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}`,
        method: 'DELETE',
      }),
    }),
    importConsumptionReadings: build.mutation<
      ImportConsumptionReadingsApiResponse,
      ImportConsumptionReadingsApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}/imports`,
        method: 'POST',
        body: queryArg.importReadingsRequest,
      }),
    }),
    listConsumptionReadings: build.query<
      ListConsumptionReadingsApiResponse,
      ListConsumptionReadingsApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}/readings`,
        params: {
          energyType: queryArg.energyType,
          from: queryArg['from'],
          to: queryArg.to,
          cursor: queryArg.cursor,
        },
      }),
    }),
    addConsumptionReading: build.mutation<
      AddConsumptionReadingApiResponse,
      AddConsumptionReadingApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}/readings`,
        method: 'POST',
        body: queryArg.addReadingRequest,
      }),
    }),
    editConsumptionReading: build.mutation<
      EditConsumptionReadingApiResponse,
      EditConsumptionReadingApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}/readings`,
        method: 'PUT',
        body: queryArg.editReadingRequest,
      }),
    }),
    deleteConsumptionReading: build.mutation<
      DeleteConsumptionReadingApiResponse,
      DeleteConsumptionReadingApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}/readings`,
        method: 'DELETE',
        params: {
          energyType: queryArg.energyType,
          startUtc: queryArg.startUtc,
        },
      }),
    }),
    deleteConsumptionReadingRange: build.mutation<
      DeleteConsumptionReadingRangeApiResponse,
      DeleteConsumptionReadingRangeApiArg
    >({
      query: (queryArg) => ({
        url: `/api/v1/consumption-objects/${queryArg.id}/readings/range`,
        method: 'DELETE',
        params: {
          energyType: queryArg.energyType,
          from: queryArg['from'],
          to: queryArg.to,
        },
      }),
    }),
  }),
  overrideExisting: false,
})
export { injectedRtkApi as generatedApi }
export type GetAboutApiResponse = /** status 200 OK */ AboutResponse
export type GetAboutApiArg = void
export type GetMeApiResponse = /** status 200 OK */ Me
export type GetMeApiArg = void
export type RegisterApiResponse = unknown
export type RegisterApiArg = {
  body: (null | null) | RegisterRequest
}
export type ResendConfirmationApiResponse = unknown
export type ResendConfirmationApiArg = {
  body: (null | null) | ResendConfirmationRequest
}
export type ConfirmEmailApiResponse = unknown
export type ConfirmEmailApiArg = {
  body: (null | null) | ConfirmEmailRequest
}
export type SignInApiResponse = /** status 200 OK */ SignedInResponse
export type SignInApiArg = {
  body: (null | null) | SignInRequest
}
export type RefreshSessionApiResponse = /** status 200 OK */ SignedInResponse
export type RefreshSessionApiArg = void
export type SignOutApiResponse = unknown
export type SignOutApiArg = void
export type ForgotPasswordApiResponse = unknown
export type ForgotPasswordApiArg = {
  body: (null | null) | ForgotPasswordRequest
}
export type ResetPasswordApiResponse = unknown
export type ResetPasswordApiArg = {
  body: (null | null) | ResetPasswordRequest
}
export type ChangePasswordApiResponse = /** status 200 OK */ SignedInResponse
export type ChangePasswordApiArg = {
  body: (null | null) | ChangePasswordRequest
}
export type ListSessionsApiResponse = /** status 200 OK */ SessionResponse[]
export type ListSessionsApiArg = void
export type EndSessionApiResponse = unknown
export type EndSessionApiArg = {
  id: string
}
export type SignOutEverywhereApiResponse = unknown
export type SignOutEverywhereApiArg = void
export type ListConsumptionObjectsApiResponse = /** status 200 OK */ ConsumptionObjectResponse[]
export type ListConsumptionObjectsApiArg = void
export type CreateConsumptionObjectApiResponse = /** status 201 Created */ ConsumptionObjectResponse
export type CreateConsumptionObjectApiArg = {
  body: (null | null) | CreateConsumptionObjectRequest
}
export type UpdateConsumptionObjectApiResponse = /** status 200 OK */ ConsumptionObjectResponse
export type UpdateConsumptionObjectApiArg = {
  id: string
  body: (null | null) | UpdateConsumptionObjectRequest
}
export type DeleteConsumptionObjectApiResponse = unknown
export type DeleteConsumptionObjectApiArg = {
  id: string
}
export type ImportConsumptionReadingsApiResponse = /** status 200 OK */ ImportReadingsResponse
export type ImportConsumptionReadingsApiArg = {
  id: string
  importReadingsRequest: ImportReadingsRequest
}
export type ListConsumptionReadingsApiResponse = /** status 200 OK */ ReadingsPageResponse
export type ListConsumptionReadingsApiArg = {
  id: string
  energyType: 'P+' | 'P-'
  from: string
  to: string
  cursor?: string
}
export type AddConsumptionReadingApiResponse =
  /** status 200 OK */ AddReadingResponse | /** status 201 Created */ AddReadingResponse
export type AddConsumptionReadingApiArg = {
  id: string
  addReadingRequest: AddReadingRequest
}
export type EditConsumptionReadingApiResponse = /** status 200 OK */ ReadingResponse
export type EditConsumptionReadingApiArg = {
  id: string
  editReadingRequest: EditReadingRequest
}
export type DeleteConsumptionReadingApiResponse = unknown
export type DeleteConsumptionReadingApiArg = {
  id: string
  energyType: 'P+' | 'P-'
  startUtc: string
}
export type DeleteConsumptionReadingRangeApiResponse =
  /** status 200 OK */ DeleteReadingRangeResponse
export type DeleteConsumptionReadingRangeApiArg = {
  id: string
  energyType: 'P+' | 'P-'
  from: string
  to: string
}
export type AboutResponse = {
  name: string
  version: string
}
export type HttpValidationProblemDetails = {
  type?: string | null
  title?: string | null
  status?: (number | string | (null | null)) | null
  detail?: string | null
  instance?: string | null
  errors?: {
    [key: string]: string[]
  }
}
export type Me = {
  email: string
  language: string
  roles: string[]
  permissions: string[]
}
export type ProblemDetails = {
  type?: string | null
  title?: string | null
  status?: (number | string | (null | null)) | null
  detail?: string | null
  instance?: string | null
}
export type RegisterRequest = {
  email: string | null
  password: string | null
  language: string | null
}
export type ResendConfirmationRequest = {
  email: string | null
}
export type ConfirmEmailRequest = {
  id: string | null
  token: string | null
}
export type SignedInResponse = {
  accessToken: string
  accessTokenExpiresAt: string
}
export type SignInRequest = {
  email: string | null
  password: string | null
}
export type ForgotPasswordRequest = {
  email: string | null
}
export type ResetPasswordRequest = {
  id: string | null
  token: string | null
  newPassword: string | null
}
export type ChangePasswordRequest = {
  currentPassword: string | null
  newPassword: string | null
}
export type SessionResponse = {
  id: string
  deviceLabel: string
  signedInAt: string
  lastUsedAt: string
  current: boolean
}
export type ConsumptionObjectResponse = {
  id: string
  name: string
  permittedPowerKw: number | null
}
export type CreateConsumptionObjectRequest = {
  name: string | null
  permittedPowerKw: number | null
}
export type UpdateConsumptionObjectRequest = {
  name: string | null
  permittedPowerKw: number | null
}
export type EnergyType = 'P+' | 'P-'
export type ReadingSource = 'imported' | 'manual'
export type ImportSampleResponse = {
  energyType: EnergyType
  startUtc: string
  resolutionMinutes: number
  storedKwh: number
  fileKwh: number
  storedSource: ReadingSource
}
export type PermittedPowerChangeResponse = {
  fromKw: number | null
  toKw: number
}
export type ImportReadingsResponse = {
  dryRun: boolean
  newReadings: number
  identicalReadings: number
  differingReadings: number
  differingManualReadings: number
  writtenReadings: number
  samples: ImportSampleResponse[]
  permittedPowerChange: (null | null) | PermittedPowerChangeResponse
}
export type ImportSeriesRequest = {
  energyType: EnergyType
  resolutionMinutes: number
  startUtc: string
  values: (number | null)[]
  estimated: number[]
}
export type ConflictPolicy = 'overwrite' | 'fillMissing'
export type ImportReadingsRequest = {
  series: ImportSeriesRequest[]
  conflictPolicy: ConflictPolicy
  dryRun: boolean
  permittedPowerKw?: number | null
}
export type ReadingQuality = 'measured' | 'estimated'
export type ReadingResponse = {
  startUtc: string
  resolutionMinutes: number
  kwh: number
  source: ReadingSource
  quality: ReadingQuality
}
export type ReadingsPageResponse = {
  readings: ReadingResponse[]
  nextCursor: string | null
  totalReadings: number
  firstStartUtc: string | null
  lastStartUtc: string | null
}
export type ManualReadingOutcome = 'added' | 'replaced' | 'unchanged'
export type AddReadingResponse = {
  outcome: ManualReadingOutcome
  reading: (null | null) | ReadingResponse
}
export type AddReadingRequest = {
  energyType: EnergyType
  startUtc: string
  resolutionMinutes: number
  kwh: number
  conflictPolicy: ConflictPolicy
}
export type EditReadingRequest = {
  energyType: EnergyType
  startUtc: string
  kwh: number
}
export type DeleteReadingRangeResponse = {
  deletedReadings: number
}
export const {
  useGetAboutQuery,
  useGetMeQuery,
  useRegisterMutation,
  useResendConfirmationMutation,
  useConfirmEmailMutation,
  useSignInMutation,
  useRefreshSessionMutation,
  useSignOutMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useChangePasswordMutation,
  useListSessionsQuery,
  useEndSessionMutation,
  useSignOutEverywhereMutation,
  useListConsumptionObjectsQuery,
  useCreateConsumptionObjectMutation,
  useUpdateConsumptionObjectMutation,
  useDeleteConsumptionObjectMutation,
  useImportConsumptionReadingsMutation,
  useListConsumptionReadingsQuery,
  useAddConsumptionReadingMutation,
  useEditConsumptionReadingMutation,
  useDeleteConsumptionReadingMutation,
  useDeleteConsumptionReadingRangeMutation,
} = injectedRtkApi
