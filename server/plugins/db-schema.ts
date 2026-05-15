import { ensureDbSchema } from '../utils/db'

export default defineNitroPlugin(async () => {
  await ensureDbSchema()
})
