import { Network } from '../ai/nn/Network'

export function downloadModel(net: Network) {
  const data = net.serialize()
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'model.json'
  a.click()
  URL.revokeObjectURL(url)
}

export async function uploadModel(file: File): Promise<Network> {
  const text = await file.text()
  return Network.deserialize(text)
}
