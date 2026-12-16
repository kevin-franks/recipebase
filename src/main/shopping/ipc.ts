import type { IpcMain } from 'electron'
import { z } from 'zod'
import { IpcChannels } from '@shared/ipc'
import {
  AddRecipesSchema,
  ItemTextSchema,
  ListIdSchema,
  ListNameSchema,
  ShoppingListInputSchema
} from '@shared/shopping'
import type { ShoppingRepository } from './repository'

const CheckedSchema = z.boolean()

/** Registers the shopping list IPC handlers. Every argument from the UI is validated first. */
export function registerShoppingHandlers(
  ipcMain: Pick<IpcMain, 'handle'>,
  lists: ShoppingRepository
) {
  ipcMain.handle(IpcChannels.listShoppingLists, () => lists.list())
  ipcMain.handle(IpcChannels.getShoppingList, (_event, id: unknown) =>
    lists.get(ListIdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.createShoppingList, (_event, input: unknown) =>
    lists.create(ShoppingListInputSchema.parse(input))
  )
  ipcMain.handle(IpcChannels.renameShoppingList, (_event, id: unknown, name: unknown) =>
    lists.rename(ListIdSchema.parse(id), ListNameSchema.parse(name))
  )
  ipcMain.handle(IpcChannels.deleteShoppingList, (_event, id: unknown) =>
    lists.delete(ListIdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.addRecipesToList, (_event, id: unknown, recipes: unknown) =>
    lists.addRecipes(ListIdSchema.parse(id), AddRecipesSchema.parse(recipes))
  )
  ipcMain.handle(IpcChannels.addListItem, (_event, id: unknown, text: unknown) =>
    lists.addItem(ListIdSchema.parse(id), ItemTextSchema.parse(text))
  )
  ipcMain.handle(IpcChannels.setListItemChecked, (_event, itemId: unknown, checked: unknown) =>
    lists.setChecked(ListIdSchema.parse(itemId), CheckedSchema.parse(checked))
  )
  ipcMain.handle(IpcChannels.deleteListItem, (_event, itemId: unknown) =>
    lists.deleteItem(ListIdSchema.parse(itemId))
  )
  ipcMain.handle(IpcChannels.clearCheckedItems, (_event, id: unknown) =>
    lists.clearChecked(ListIdSchema.parse(id))
  )
}
