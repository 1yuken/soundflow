/** Чтение изображения в data URL для отправки на сервер (лимит размера файла). */
export async function fileToDataUrl(file: File, maxBytes = 900_000): Promise<string> {
  if (!file.type.startsWith('image/'))
    throw new Error('Выберите файл изображения')
  if (file.size > maxBytes)
    throw new Error('Размер файла не более ~900 КБ')
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('Не удалось прочитать файл'))
    r.readAsDataURL(file)
  })
}
