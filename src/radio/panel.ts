import type { Message } from './index'
import './panel.css'

export function radioPanel(reply: () => void) {
  const panel = document.createElement('div')
  panel.id = 'radio-panel'
  panel.innerHTML =
    '<span id="transmission"></span><button type="button" aria-label="Funk bestätigen">Roger</button>'
  const caption = panel.querySelector('span')!,
    button = panel.querySelector('button')!
  button.onclick = reply
  panel.hidden = true
  document.body.append(panel)
  let previous = '',
    active = false
  return (message?: Message, canReply = false) => {
    const text = message?.text ?? ''
    if (text === previous && active === canReply) return
    previous = text
    active = canReply
    caption.textContent = text
    caption.hidden = !text
    button.hidden = !canReply
    panel.hidden = !text && !canReply
  }
}
