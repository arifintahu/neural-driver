export function emitNotify(message: string) {
  window.dispatchEvent(new CustomEvent('notify', { detail: { message } }))
}
