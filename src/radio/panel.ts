import type { Message, Prompt } from './index'
import './panel.css'

export function radioPanel(transmit: () => void) {
  const panel = document.createElement('div')
  panel.id = 'radio-panel'
  panel.innerHTML =
    '<span id="transmission"></span><button id="radio-action" type="button" aria-label="Funken"></button>'
  const caption = panel.querySelector('span')!,
    button = panel.querySelector('button')!
  button.onclick = () => {
    button.blur()
    transmit()
  }
  panel.hidden = true
  document.body.append(panel)
  let previousText = '',
    previousLabel = ''
  return (message?: Message, prompt?: Prompt) => {
    const text = message?.text ?? ''
    const label = prompt?.label ?? ''
    if (text === previousText && label === previousLabel) return
    previousText = text
    previousLabel = label
    caption.textContent = text
    caption.hidden = !text
    button.textContent = label
    button.title = label ? label + ' (U)' : ''
    button.setAttribute('aria-label', label || 'Funken')
    button.hidden = !label
    panel.hidden = !text && !label
  }
}
