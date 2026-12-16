import { IpcChannels } from '@shared/ipc'
import { registerShoppingHandlers } from './ipc'
import type { ShoppingRepository } from './repository'

function setup() {
  const handlers: Record<string, (...args: unknown[]) => unknown> = {}
  const ipcMain = {
    handle: vi.fn((channel: string, fn: (...args: unknown[]) => unknown) => {
      handlers[channel] = fn
    })
  }
  const lists = {
    list: vi.fn(() => []),
    get: vi.fn(() => null),
    create: vi.fn(),
    rename: vi.fn(),
    delete: vi.fn(() => true),
    addRecipes: vi.fn(),
    addItem: vi.fn(),
    setChecked: vi.fn(),
    deleteItem: vi.fn(),
    clearChecked: vi.fn()
  } satisfies ShoppingRepository
  registerShoppingHandlers(ipcMain, lists)
  const call = (channel: string, ...args: unknown[]) => handlers[channel]!({}, ...args)
  return { lists, call }
}

describe('shopping list IPC handlers', () => {
  it('passes valid requests to the repository', () => {
    const { lists, call } = setup()
    call(IpcChannels.listShoppingLists)
    call(IpcChannels.getShoppingList, 1)
    call(IpcChannels.createShoppingList, { name: ' Party ', recipes: [{ recipeId: 2 }] })
    call(IpcChannels.renameShoppingList, 1, ' Groceries ')
    expect(call(IpcChannels.deleteShoppingList, 1)).toBe(true)
    call(IpcChannels.addRecipesToList, 1, [{ recipeId: 2, scale: 0.5 }])
    call(IpcChannels.addListItem, 1, ' 2 cups milk ')
    call(IpcChannels.setListItemChecked, 4, true)
    call(IpcChannels.deleteListItem, 4)
    call(IpcChannels.clearCheckedItems, 1)
    expect(lists.list).toHaveBeenCalled()
    expect(lists.get).toHaveBeenCalledWith(1)
    expect(lists.create).toHaveBeenCalledWith({
      name: 'Party',
      recipes: [{ recipeId: 2, scale: 1 }]
    })
    expect(lists.rename).toHaveBeenCalledWith(1, 'Groceries')
    expect(lists.delete).toHaveBeenCalledWith(1)
    expect(lists.addRecipes).toHaveBeenCalledWith(1, [{ recipeId: 2, scale: 0.5 }])
    expect(lists.addItem).toHaveBeenCalledWith(1, '2 cups milk')
    expect(lists.setChecked).toHaveBeenCalledWith(4, true)
    expect(lists.deleteItem).toHaveBeenCalledWith(4)
    expect(lists.clearChecked).toHaveBeenCalledWith(1)
  })

  it.each([
    [IpcChannels.getShoppingList, ['1']],
    [IpcChannels.createShoppingList, [{ name: '' }]],
    [IpcChannels.renameShoppingList, [1, 'x'.repeat(101)]],
    [IpcChannels.deleteShoppingList, [0]],
    [IpcChannels.addRecipesToList, [1, []]],
    [IpcChannels.addRecipesToList, [1, [{ recipeId: 2, scale: 101 }]]],
    [IpcChannels.addListItem, [1, '   ']],
    [IpcChannels.setListItemChecked, [4, 'yes']],
    [IpcChannels.deleteListItem, [null]],
    [IpcChannels.clearCheckedItems, [1.5]]
  ])('rejects bad arguments to %s', (channel, args) => {
    const { call } = setup()
    expect(() => call(channel, ...args)).toThrow()
  })
})
