import { createFakeApi } from './fake-api'

describe('fake API', () => {
  it('behaves like the real one for updates and missing recipes', async () => {
    const api = createFakeApi([{ title: 'Soup', prepMinutes: 5 }])
    const updated = await api.recipes.update(1, { title: 'Stew', cookMinutes: 10 })
    expect(updated.title).toBe('Stew')
    expect((await api.recipes.list())[0]).toMatchObject({ totalMinutes: 10 })
    await expect(api.recipes.update(2, { title: 'x' })).rejects.toThrow('Recipe 2 not found')
    await expect(api.getAppInfo()).resolves.toMatchObject({ name: 'RecipeBase' })
  })
})
