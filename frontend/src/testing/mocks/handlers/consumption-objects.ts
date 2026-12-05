import { http, HttpResponse } from 'msw'
import { env } from '@/config/env'

/** The URL of the consumption objects collection, or of one object with its id. */
export const consumptionObjectsUrl = (id?: string) =>
  `${env.apiBaseUrl}/api/v1/consumption-objects${id === undefined ? '' : `/${id}`}`

/** The URL of one object's import endpoint. */
export const consumptionImportsUrl = (id: string) => `${consumptionObjectsUrl(id)}/imports`

export interface ConsumptionObjectFixture {
  id: string
  name: string
  permittedPowerKw: number | null
}

export const namasId = '11111111-aaaa-4aaa-8aaa-000000000010'
export const ystaId = '11111111-aaaa-4aaa-8aaa-000000000011'
export const namas2Id = '11111111-aaaa-4aaa-8aaa-000000000002'
export const jonasId = '11111111-aaaa-4aaa-8aaa-000000000004'
export const ilgasId = '11111111-aaaa-4aaa-8aaa-000000000005'

// In creation order, as the Api answers. Lithuanian collation puts "Ysta" between "Ilgas" and
// "Jonas"; English puts it last; numeric collation puts "Namas 2" before "Namas 10".
export const consumptionObjectsResponse: ConsumptionObjectFixture[] = [
  { id: namasId, name: 'Namas 10', permittedPowerKw: 11 },
  { id: ystaId, name: 'Ysta', permittedPowerKw: null },
  { id: namas2Id, name: 'Namas 2', permittedPowerKw: 7.5 },
  { id: jonasId, name: 'Jonas', permittedPowerKw: 1234.568 },
  { id: ilgasId, name: 'Ilgas', permittedPowerKw: null },
]

export const consumptionObjectsHandlers = [
  http.get(consumptionObjectsUrl(), () => HttpResponse.json(consumptionObjectsResponse)),
  http.post(consumptionObjectsUrl(), async ({ request }) => {
    const body = (await request.json()) as { name: string; permittedPowerKw: number | null }
    return HttpResponse.json(
      { id: '11111111-aaaa-4aaa-8aaa-0000000000ff', ...body },
      { status: 201 },
    )
  }),
  http.put(consumptionObjectsUrl(':id'), async ({ request, params }) => {
    const body = (await request.json()) as { name: string; permittedPowerKw: number | null }
    return HttpResponse.json({ id: String(params.id), ...body })
  }),
  http.delete(consumptionObjectsUrl(':id'), () => new HttpResponse(null, { status: 204 })),
]
