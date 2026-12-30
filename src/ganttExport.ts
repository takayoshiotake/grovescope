export async function exportGantt(
  pane: HTMLElement,
  labels: { name: string; depth: number; sub: string }[],
  width: number,
  H: number,
  head: number,
  format: 'svg' | 'png' | 'print',
) {
  const ns = 'http://www.w3.org/2000/svg',
    left = 300,
    w = width + left
  function page(first: number, last: number) {
    const h = (last - first) * H + head
    const root = document.createElementNS(ns, 'svg')
    root.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    root.setAttribute('width', String(w))
    root.setAttribute('height', String(h))
    root.setAttribute('font-family', 'sans-serif')
    root.setAttribute('color', '#203e34')
    const bg = document.createElementNS(ns, 'rect')
    bg.setAttribute('width', '100%')
    bg.setAttribute('height', '100%')
    bg.setAttribute('fill', 'white')
    root.append(bg)
    function text(value: string, x: number, y: number, size: number) {
      const el = document.createElementNS(ns, 'text')
      el.setAttribute('x', String(x))
      el.setAttribute('y', String(y))
      el.setAttribute('font-size', String(size))
      el.setAttribute('fill', '#203e34')
      el.textContent = value
      root.append(el)
    }
    text(
      'Grovescope   /   ' +
        pane.parentElement!.querySelector<HTMLInputElement>('input[type=date]')!.value,
      12,
      30,
      15,
    )
    labels.slice(first, last).forEach(({ name, depth, sub }, i) => {
      const x = Math.min(70, depth * 12) + 10
      const label = document.createElementNS(ns, 'svg')
      label.setAttribute('width', String(left))
      label.setAttribute('height', String(h))
      text(name, x, head + i * H + 20, 14)
      label.append(root.lastChild!)
      text(sub, x, head + i * H + 39, 11)
      label.append(root.lastChild!)
      root.append(label)
    })
    for (const key of ['g-axis', 'g-plot']) {
      const chart = pane.querySelector('.' + key)!.cloneNode(true) as SVGSVGElement
      chart.setAttribute('x', String(left))
      if (key === 'g-plot') {
        chart.setAttribute('y', String(head))
        chart.setAttribute('height', String(h - head))
        chart.setAttribute('viewBox', '0 ' + first * H + ' ' + width + ' ' + (h - head))
        chart.querySelectorAll('[data-mode=link]').forEach((n) => n.remove())
      }
      root.append(chart)
    }
    return root
  }
  if (format === 'print') {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;width:1px;height:1px;right:0;bottom:0;border:none'
    document.body.append(frame)
    const doc = frame.contentDocument!,
      win = frame.contentWindow!
    const style = doc.createElement('style')
    style.textContent =
      '@page{size:landscape;margin:9mm}body{margin:0}img{display:block;width:100%;break-after:page}img:last-child{break-after:auto}'
    doc.head.append(style)
    const images = []
    for (let i = 0; i < labels.length; i += 12) {
      const img = doc.createElement('img')
      img.src =
        'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(
          new XMLSerializer().serializeToString(page(i, Math.min(i + 12, labels.length))),
        )
      doc.body.append(img)
      images.push(img.decode())
    }
    try {
      await Promise.all(images)
      win.onafterprint = () => frame.remove()
      win.print()
    } catch (error) {
      frame.remove()
      throw error
    }
    return
  }
  const h = head + labels.length * H
  const svg = new Blob([new XMLSerializer().serializeToString(page(0, labels.length))], {
    type: 'image/svg+xml;charset=utf-8',
  })
  let blob = svg
  if (format === 'png') {
    if (h > 16000 || w * h > 32000000)
      throw Error('PNG のサイズ上限です。絞り込むか SVG を選んでください。')
    const image = new Image()
    image.src = URL.createObjectURL(svg)
    try {
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG 変換失敗')))),
      )
    } finally {
      URL.revokeObjectURL(image.src)
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'gantt.' + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
