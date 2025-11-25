import { Network, LayerSpec } from '../ai/nn/Network.js'
import { World } from '../sim/World.js'

export class NNEditor {
  el: HTMLElement
  specs: LayerSpec[] = []
  net: Network | null = null
  constructor(el: HTMLElement) {
    this.el = el
    this.render()
  }
  build(inputSize: number) {
    this.net = new Network(inputSize, this.specs)
    return this.net
  }
  render() {
    this.el.innerHTML = ''
    const list = document.createElement('div')
    for (let i = 0; i < this.specs.length; i++) {
      const s = this.specs[i]
      const row = document.createElement('div')
      row.textContent = `Dense ${s.out} ${s.activation}`
      list.appendChild(row)
    }
    const add = document.createElement('div')
    const size = document.createElement('input')
    size.type = 'number'
    size.value = '32'
    const act = document.createElement('select')
    ;['relu', 'tanh', 'sigmoid', 'linear'].forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; act.appendChild(o) })
    const btn = document.createElement('button')
    btn.textContent = 'Add Layer'
    btn.onclick = () => { this.specs.push({ type: 'dense', out: parseInt(size.value, 10), activation: act.value as any }); this.render() }
    add.appendChild(size)
    add.appendChild(act)
    add.appendChild(btn)
    this.el.appendChild(list)
    this.el.appendChild(add)
  }
}
