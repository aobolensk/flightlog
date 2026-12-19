import { prefs } from '../state.js'
import { earth, world } from './background.js'
import { airportLabel } from '../core/directory.js'
import { rad, wrapLon } from '../core/geometry.js'
import { dateLabel, distance, geoLabels, num, statuses, tr } from '../i18n.js'
import { esc } from '../escape.js'

function separate(points, offset, span) {
  const [x, y] = points[0]
  let dx = points.at(-1)[0] - x
  dx -= Math.round(dx / span) * span
  const dy = points.at(-1)[1] - y
  const length = Math.hypot(dx, dy)
  if (!length) return
  for (let i = 1; i < points.length - 1; i++) {
    const shift = (Math.sin((Math.PI * i) / (points.length - 1)) * offset) / length
    points[i][0] -= dy * shift
    points[i][1] += dx * shift
  }
}

function directionMarker(ctx, points, span) {
  const i = Math.floor(points.length / 2)
  const [x, y] = points[i]
  const [u, v] = points[i - 1]
  if (Math.abs(x - u) > span / 2 || Math.hypot(x - u, y - v) * points.length < 65) return
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(y - v, x - u))
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(-3, -4)
  ctx.lineTo(3, 0)
  ctx.lineTo(-3, 4)
  ctx.stroke()
}

export function mapView(root, { lines, pins }, onSelect) {
  const mini = !onSelect
  const canvas = root.querySelector('canvas'),
    ctx = canvas.getContext('2d'),
    tip = root.querySelector('.maplabel')
  const border = new Path2D()
  if (prefs.borders)
    for (const arc of world) {
      border.moveTo(arc[0][0], -arc[0][1])
      for (let i = 1; i < arc.length; i++) {
        if (Math.abs(arc[i][0] - arc[i - 1][0]) > 180) border.moveTo(arc[i][0], -arc[i][1])
        else border.lineTo(arc[i][0], -arc[i][1])
      }
    }
  let w,
    h,
    scale,
    cx,
    cy,
    ys = 1,
    frame,
    drag = null,
    hover = null,
    targets = [],
    stretch
  const screen = ([x, y]) => [w / 2 + wrapLon(x - cx) * scale, h / 2 + (cy - y) * ys]
  const full = root.parentElement.classList.contains('fullmap')
  const key = root.parentElement.querySelector('.key')
  let keyBox
  function fit() {
    w = root.clientWidth
    h = root.clientHeight
    if (!w || !h) return
    const ratio = Math.min(2.5, devicePixelRatio || 1)
    canvas.width = w * ratio
    canvas.height = h * ratio
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    const coords = pins.map((n) => n.pos)
    for (const line of lines) {
      const step = Math.max(1, Math.floor(line.points.length / 80))
      for (let i = 0; i < line.points.length; i += step) coords.push(line.points[i])
      coords.push(line.points.at(-1))
    }
    if (!coords.length) coords.push([-125, 0], [0, 62], [130, -28])
    const longs = coords.map((p) => p[0]).sort((a, b) => a - b)
    let gap = 0,
      start = 0,
      top = -90,
      bottom = 90
    longs.forEach((v, i) => {
      const next = longs[i + 1] ?? longs[0] + 360
      if (next - v > gap) {
        gap = next - v
        start = next
      }
      top = Math.max(top, coords[i][1])
      bottom = Math.min(bottom, coords[i][1])
    })
    const dx = Math.max(4, 360 - gap),
      dy = Math.max(3, top - bottom)
    const small = w < 700,
      side = mini ? 36 : small ? 35 : Math.max(108, w * 0.13)
    if (key) keyBox = [key.offsetLeft, key.offsetTop, key.offsetLeft + key.offsetWidth, h]
    const up = mini ? 29 : small ? 124 : full ? 112 : 76
    const down = Math.max(
      mini ? 29 : full ? 100 : small ? 56 : 88,
      key ? h - key.offsetTop + 10 : 0,
    )
    stretch = Math.min(1.48, 1 / Math.cos(((top + bottom) * rad) / 2))
    scale = Math.max(w / 365, Math.min((w - 2 * side) / dx, (h - up - down) / (dy * stretch)))
    ys = stretch * scale
    cx = wrapLon(start + (360 - gap) / 2)
    cy = (top + bottom) / 2 + (up - down) / (2 * ys)
    schedule()
  }
  function draw() {
    const c = ctx
    if (!w || !h) return
    targets = []
    const span = 360 * scale,
      mid = h / 2 + cy * ys,
      left = w / 2 - (180 + cx) * scale
    c.fillStyle = '#0c1522'
    c.fillRect(0, 0, w, h)
    for (let off = left - span; off < w; off += span) {
      if (off + span < 0) continue
      c.save()
      if (earth.complete && earth.naturalWidth && prefs.lights) {
        c.globalAlpha = 0.92
        c.globalCompositeOperation = 'screen'
        c.drawImage(earth, off, mid - 90 * ys, span, 180 * ys)
        c.globalCompositeOperation = 'source-over'
      }
      c.translate(off + span / 2, mid)
      c.scale(scale, ys)
      c.strokeStyle = prefs.lights ? '#96abc044' : '#708ab382'
      c.lineWidth = 0.72 / scale
      c.stroke(border)
      c.restore()
    }
    const vignette = c.createRadialGradient(
      w / 2,
      h * 0.45,
      0,
      w / 2,
      h * 0.5,
      Math.max(w * 0.65, h * 0.7),
    )
    vignette.addColorStop(0, '#00051300')
    vignette.addColorStop(1, '#070d1899')
    c.fillStyle = vignette
    c.fillRect(0, 0, w, h)
    const boxes = []
    if (keyBox) boxes.push(keyBox)
    if (!mini) boxes.push([0, 0, Math.min(w - 50, 340), 136], [w - 105, 0, w, 245])
    function free(x, y, width, height, pad = 3) {
      const r = [
        x - width / 2 - pad,
        y - height / 2 - pad,
        x + width / 2 + pad,
        y + height / 2 + pad,
      ]
      if (
        r[0] < 0 ||
        r[1] < 3 ||
        r[2] > w ||
        r[3] > h - (mini ? 2 : full ? 22 : 34) ||
        boxes.some((b) => r[0] < b[2] && r[1] < b[3] && r[2] > b[0] && r[3] > b[1])
      )
        return false
      boxes.push(r)
      return true
    }
    c.lineJoin = 'round'
    c.lineCap = 'round'
    for (const line of lines) {
      const { f, points, color } = line,
        path = new Path2D()
      const xy = points.map(screen)
      if (line.offset) separate(xy, line.offset, span)
      const active = hover && (hover.line === line || [f.from, f.to].includes(hover.code))
      for (let j = 0; j < xy.length; j++) {
        const [x, y] = xy[j],
          prev = xy[j - 1]
        if (!prev || Math.abs(x - prev[0]) > span * 0.5) path.moveTo(x, y)
        else path.lineTo(x, y)
      }
      targets.push({ line, path })
      c.save()
      if (hover && !active) c.globalAlpha = 0.28
      c.strokeStyle = color
      c.lineWidth = active ? 3.6 : mini ? 2.3 : 2
      c.shadowColor = color + '99'
      c.shadowBlur = 6
      if (line.planned) c.setLineDash([6, 5])
      else if (f.status !== 'flown') c.setLineDash([1, 5])
      c.stroke(path)
      if (!mini && prefs.color === 'density') directionMarker(c, xy, span)
      c.restore()
    }
    for (const pin of pins) {
      const [x, y] = screen(pin.pos)
      if (x < -15 || x > w + 15 || y < -15 || y > h + 15) continue
      const r = hover?.code === pin.code ? 7 : mini || pin.count > 5 ? 5 : 3.8
      boxes.push([x - r - 2, y - r - 2, x + r + 2, y + r + 2])
      targets.push({ code: pin.code, pin, x, y })
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fillStyle = '#fff'
      c.strokeStyle = '#171825'
      c.lineWidth = 1.6
      c.stroke()
      c.fill()
      if (r >= 5) {
        c.beginPath()
        c.arc(x, y, r * 0.54, 0, Math.PI * 2)
        c.fillStyle = prefs.accent
        c.fill()
      }
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (prefs.labels || mini) {
      let count = 0
      for (const pin of pins) {
        const [x, y] = screen(pin.pos)
        if (count >= (mini ? 2 : full ? 50 : w < 700 ? 6 : 14)) break
        if (!mini && pin.count < 3 && count > 8 && scale < 7 && !full) continue
        for (const [a, b] of [
          [0, -24],
          [0, 24],
          [36, 0],
          [-36, 0],
          [27, -26],
          [-27, -26],
          [27, 26],
          [-27, 26],
        ]) {
          const u = x + a,
            v = y + b
          if (!free(u, v, 42, 21, 5)) continue
          c.fillStyle = '#0b101aea'
          c.strokeStyle = '#ffffff38'
          c.lineWidth = 0.85
          c.beginPath()
          c.roundRect(u - 21, v - 10.5, 42, 21, 6)
          c.fill()
          c.stroke()
          c.fillStyle = '#fafbff'
          c.font = 'bold 12px -apple-system,system-ui,sans-serif'
          c.fillText(pin.code, u, v + 0.6)
          count++
          break
        }
      }
      if (!mini) {
        c.fillStyle = '#c0cfdf85'
        c.font = '550 10px -apple-system,system-ui,sans-serif'
        for (const [label, x, y] of geoLabels) {
          const [u, v] = screen([x, y]),
            s = Array.from(label).join(' ')
          if (free(u, v, c.measureText(s).width, 14, 8)) c.fillText(s, u, v)
        }
      }
    }
  }
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
  function resetHover() {
    hover = null
    tip.hidden = true
  }
  function zoom(k, x = w / 2, y = h / 2) {
    const value = Math.min(1100, Math.max(w / 365, scale * k))
    cx = wrapLon(cx + (x - w / 2) * (1 / scale - 1 / value))
    cy = Math.max(-85, Math.min(85, cy - ((y - h / 2) / stretch) * (1 / scale - 1 / value)))
    scale = value
    ys = stretch * scale
    resetHover()
    schedule()
  }
  function hit(x, y) {
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i]
      if (t.code && Math.hypot(t.x - x, t.y - y) < 11) return t
      if (t.line) {
        ctx.lineWidth = t.line.offset ? 6 : 10
        if (ctx.isPointInStroke(t.path, (x * canvas.width) / w, (y * canvas.height) / h)) return t
      }
    }
  }
  const observer = new ResizeObserver(fit)
  observer.observe(root)
  fit()
  if (!mini) {
    canvas.onwheel = (e) => {
      if (!full && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.004), e.offsetX, e.offsetY)
    }
    canvas.onpointerdown = (e) => {
      drag = { x: e.clientX, y: e.clientY, cx, cy, moved: false }
      canvas.setPointerCapture(e.pointerId)
      canvas.classList.add('dragging')
    }
    canvas.onpointermove = (e) => {
      if (drag) {
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y
        if (!drag.moved && Math.hypot(dx, dy) < 5) return
        drag.moved = true
        cx = wrapLon(drag.cx - dx / scale)
        cy = Math.max(-85, Math.min(85, drag.cy + dy / ys))
        resetHover()
      } else {
        const x = e.offsetX,
          y = e.offsetY
        hover = hit(x, y)
        tip.hidden = !hover
        canvas.style.cursor = hover ? 'pointer' : 'grab'
        if (hover) {
          const { code, line, pin } = hover
          if (code) {
            const recent = pin.recent
              .map(({ from, to, date }) => `${esc(from)} -&gt; ${esc(to)}, ${esc(dateLabel(date))}`)
              .join('<br>') + (pin.count > 3 ? '<br>...' : '')
            tip.innerHTML =
              `<b>${esc(code)}</b><br><small>${esc(airportLabel(code))}</small>` +
              `<div class="mapflights">${num(pin.count)} ${esc(tr('flightCount'))}<br>${recent}</div>`
          } else {
            const info = [distance(line.f.km)]
            if (line.planned) info.push(tr('upcoming'))
            else if (line.f.status !== 'flown') info.push(statuses[line.f.status])
            if (prefs.color === 'density') info.push(tr('perDirection') + ' ' + num(line.count))
            tip.innerHTML = `<b>${esc(line.f.route)}</b><br><small>${info.join('<br>')}</small>`
          }
          tip.style.left = Math.max(4, Math.min(w - tip.offsetWidth - 6, x + 16)) + 'px'
          tip.style.top = Math.max(4, Math.min(h - tip.offsetHeight - 25, y - 48)) + 'px'
        }
      }
      schedule()
    }
    canvas.onpointerleave = () => {
      resetHover()
      schedule()
    }
    canvas.onpointercancel = () => {
      drag = null
      canvas.classList.remove('dragging')
    }
    canvas.onpointerup = (e) => {
      const t = drag && !drag.moved && hit(e.offsetX, e.offsetY)
      canvas.onpointercancel()
      if (t?.code) onSelect('airport', t.code)
      else if (t?.line) {
        const f = t.line.f
        if (prefs.color === 'density' || t.line.planned) onSelect('route', f.route, t.line.planned)
        else onSelect('pair', [f.from, f.to].sort().join(' - '))
      }
    }
  }
  return {
    draw,
    fit,
    zoom,
    destroy() {
      observer.disconnect()
      cancelAnimationFrame(frame)
    },
  }
}
