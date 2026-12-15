import { $, btn, circle } from './controls.js'
import { tr } from '../i18n.js'
import { state } from '../state.js'

let toastTimer

export function notify(message) {
  const node = $('toast')
  const parent = $('modal').open ? $('modal') : document.body
  parent.append(node)
  node.textContent = message
  node.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (node.hidden = true), 3700)
}

export function modal(title, body) {
  closeModal()
  $('modal').innerHTML =
    `<div class="between dhead"><h2 id="modalTitle">${title}</h2>${circle('close', 'close', tr('close'))}</div><div class="dbody stack">${body}</div>`
  $('modal').showModal()
  $('modal').scrollTop = 0
}

export function closeModal() {
  state.activeLookup?.abort()
  state.activeLookup = null
  if ($('modal').contains($('toast'))) document.body.append($('toast'))
  state.detailMap?.destroy()
  state.detailMap = null
  $('modal').close()
}

export function confirmAction(title, text, action, label) {
  modal(
    title,
    `<p>${text}</p><div class="between">${btn('close', tr('cancel'), 'btn') + btn(action, label, 'btn danger')}</div>`,
  )
}
