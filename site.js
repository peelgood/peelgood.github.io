const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const phone = matchMedia('(max-width: 800px)')
const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (v) => v * v * (3 - 2 * v)
const mix = (a, b, t) => a + (b - a) * t

// ---- text comes into focus; section color follows the middle of the screen ----
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue
    e.target.classList.add('in')
    seen.unobserve(e.target)
  }
}, { rootMargin: '0px 0px -8% 0px' })
if (!calm) {
  // headings land one word at a time
  document.querySelectorAll('h1[data-blur], h2[data-blur]').forEach((heading) => {
    const texts = []
    const walk = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) texts.push(walk.currentNode)
    let n = 0
    for (const text of texts) {
      text.replaceWith(...text.data.split(/(\s+)/).filter(Boolean).map((part) => {
        if (!part.trim()) return part
        const word = document.createElement('span')
        word.className = 'word'
        word.textContent = part
        word.style.setProperty('--n', n++)
        return word
      }))
    }
    heading.classList.add('split')
  })
  document.querySelectorAll('.topic .text > .glass').forEach((el) => { el.classList.add('panel'); seen.observe(el) })
  document.querySelectorAll('.topic ul').forEach((ul) => [...ul.children].forEach((li, i) => li.style.setProperty('--n', i)))
  // a highlight follows the pointer across the glass
  document.querySelectorAll('.glass').forEach((el) => el.addEventListener('pointermove', (e) => {
    const box = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - box.left}px`)
    el.style.setProperty('--my', `${e.clientY - box.top}px`)
  }))
}
document.querySelectorAll('[data-blur]').forEach((el) => seen.observe(el))
document.querySelectorAll('.coaching ol li').forEach((el, i) => el.style.setProperty('--i', i))

const theme = document.querySelector('meta[name=theme-color]')
let onLook = () => {} // set below when motion is on
let splash = () => {}
const looks = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue
    if (root.dataset.look === e.target.dataset.look) continue
    root.dataset.look = e.target.dataset.look
    onLook(e.target)
    theme.content = getComputedStyle(root).getPropertyValue('--bg').trim()
  }
}, { rootMargin: '-50% 0px -50% 0px' })
document.querySelectorAll('main > [data-look], footer').forEach((el) => looks.observe(el))

// ---- menu on phones ----
const nav = document.querySelector('.nav')
const menu = document.querySelector('.menu')
const setMenu = (open) => {
  nav.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', open)
  menu.textContent = open ? 'Close' : 'Menu'
}
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')))
nav.querySelector('nav').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false) })
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !nav.classList.contains('open')) return
  setMenu(false)
  menu.focus()
})

// ---- the slice: bursts up in the hero, bounces beside each topic, then rolls away ----
if (!calm) {
  root.classList.add('live')
  const fruit = document.querySelector('.fruit')
  const slices = [...fruit.children]
  const title = document.querySelector('h1')
  const topics = [...document.querySelectorAll('.topic')]
  const JUICE = ['#ff7a00', '#ff2d55', '#7ed321', '#ffd91a', '#ff4d6d', '#e4ec5c', '#ff6a1a']

  // on phones the whole topic is one pane of glass, so text stays readable over the fruit
  const panes = () => topics.forEach((t) => t.querySelector('.text').classList.toggle('glass', phone.matches))
  phone.addEventListener('change', panes)
  panes()

  // each value chases its target like a weight on a spring, so it overshoots and settles
  const spring = (stiffness, damping) => ({ at: 0, to: 0, speed: 0, stiffness, damping })
  const x = spring(130, 15)
  const y = spring(130, 15)
  const turn = spring(70, 11)
  const zoom = spring(190, 13)
  const springs = [x, y, turn, zoom]
  const step = (s, dt) => {
    s.speed += ((s.to - s.at) * s.stiffness - s.speed * s.damping) * dt
    s.at += s.speed * dt
  }

  let current = 0 // the fruit this section wants
  let gone = false
  // one swap at a time: 'shown' gives way to 'next' as 'wipe' goes from 0 to 1
  let shown = 0
  let next = 0
  let wipe = 0

  const aim = () => {
    const w = root.clientWidth
    const h = innerHeight
    const size = fruit.offsetWidth
    const top = topics[0].getBoundingClientRect().top
    const end = topics.at(-1).getBoundingClientRect().bottom
    const arrive = ease(clamp(1 - top / h)) // 0 in the hero, 1 beside the first topic
    const leave = ease(clamp((h * 0.95 - end) / (h * 0.8)))
    const start = Math.max(w * 0.9, h * 1.05) / size
    const rest = phone.matches ? { x: w * 0.5, y: h * 0.34 } : { x: w * 0.75, y: h * 0.54 }
    const under = title.offsetTop + title.offsetHeight + (phone.matches ? 10 : 34) + size * start / 2 // just below the title
    x.to = mix(mix(w / 2, rest.x, arrive), -size * 0.8, leave)
    y.to = mix(under, rest.y, arrive)
    zoom.to = mix(start, 1, arrive)
    turn.to = scrollY / h * 80 + current * 50 - leave * 260
    gone = leave === 1
  }

  const drawFruit = () => {
    const size = fruit.offsetWidth
    const hidden = gone && x.at < -size * 0.6
    fruit.style.opacity = hidden ? 0 : 1
    if (hidden) return
    // stretches the way it is moving, like something soft
    const pull = Math.max(-0.1, Math.min(0.1, (Math.abs(y.speed) - Math.abs(x.speed)) / 14000))
    const scale = Math.max(0, zoom.at)
    fruit.style.transform = `translate(${x.at - size / 2}px, ${y.at - size / 2}px) scale(${scale * (1 - pull)}, ${scale * (1 + pull)}) rotate(${turn.at}deg)`
    // the next fruit fans in like a clock hand and the old one is cut away under it, so no old color is left behind
    const angle = wipe ** 1.4 * 360
    const swapping = next !== shown
    const back = next < shown // going up the page, the hand turns the other way
    slices.forEach((img, i) => {
      const coming = swapping && i === next
      img.style.visibility = i === shown || coming ? 'visible' : 'hidden'
      let mask = 'none'
      if (coming) mask = back ? `conic-gradient(transparent ${360 - angle}deg, #000 0)` : `conic-gradient(#000 ${angle}deg, transparent 0)`
      else if (swapping && i === shown) mask = back ? `conic-gradient(#000 ${360 - angle}deg, transparent 0)` : `conic-gradient(transparent ${angle}deg, #000 0)`
      img.style.webkitMaskImage = mask
      img.style.maskImage = mask
    })
  }

  // ---- juice ----
  const canvas = document.createElement('canvas')
  canvas.className = 'juice'
  canvas.setAttribute('aria-hidden', 'true')
  fruit.after(canvas)
  const ctx = canvas.getContext('2d')
  let drops = []
  const fit = () => {
    const sharp = Math.min(devicePixelRatio, phone.matches ? 1.5 : 2)
    canvas.width = innerWidth * sharp
    canvas.height = innerHeight * sharp
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0)
  }
  fit()
  splash = (cx, cy, radius, colors, amount) => {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 350 + Math.random() * 950
      drops.push({
        x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260,
        r: 3 + Math.random() ** 2 * 15, life: 1, color: colors[i % colors.length],
      })
    }
    drops = drops.slice(-160)
    wake()
  }
  const drawJuice = (dt) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    drops = drops.filter((d) => d.life > 0 && d.y < innerHeight + 60)
    for (const d of drops) {
      d.vy += 2300 * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.life -= dt * 0.85
      const r = d.r * Math.min(1, d.life * 2.5)
      if (r <= 0) continue
      const long = 1 + Math.min(1.3, Math.hypot(d.vx, d.vy) / 1100)
      ctx.save()
      ctx.translate(d.x, d.y)
      ctx.rotate(Math.atan2(d.vy, d.vx))
      ctx.fillStyle = d.color
      ctx.beginPath()
      ctx.ellipse(0, 0, r * long, r / Math.sqrt(long), 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgb(255 255 255 / .6)'
      ctx.beginPath()
      ctx.ellipse(r * 0.3, -r * 0.25, r * 0.35, r * 0.16, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  // ---- one loop, which sleeps when nothing moves ----
  let last = 0
  let running = false
  const frame = (now) => {
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000))
    last = now
    aim()
    for (let i = 0; i < 4; i++) springs.forEach((s) => step(s, dt / 4))
    if (next === shown && current !== shown) next = current
    if (next !== shown) {
      wipe += dt / (current === next ? 0.45 : 0.15) // hurries if the page has already moved on
      if (wipe >= 1) { shown = next; wipe = 0 }
    }
    drawFruit()
    drawJuice(dt)
    const still = springs.every((s) => Math.abs(s.to - s.at) < 0.002 * (s === zoom ? 1 : 100) && Math.abs(s.speed) < (s === zoom ? 0.01 : 1))
    if (still && shown === current && !drops.length) { running = false; return }
    requestAnimationFrame(frame)
  }
  function wake() {
    if (running) return
    running = true
    last = performance.now()
    requestAnimationFrame(frame)
  }

  // ---- the beat: a new section floods the screen with color as the fruit kicks and splashes ----
  let base = getComputedStyle(root).getPropertyValue('--bg').trim()
  root.style.backgroundColor = base
  onLook = (section) => {
    const topic = topics.indexOf(section)
    const before = current
    if (topic >= 0) current = topic
    else current = section.classList.contains('hero') ? 0 : topics.length - 1
    const beside = topic >= 0 && !gone
    const [cx, cy] = beside ? [x.at, y.at] : [innerWidth / 2, innerHeight]
    const color = getComputedStyle(root).getPropertyValue('--bg').trim()
    const wash = document.createElement('div')
    wash.className = 'wash'
    wash.style.backgroundColor = color
    canvas.before(wash)
    const reach = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy))
    wash.animate(
      { clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${reach}px at ${cx}px ${cy}px)`] },
      { duration: 650, easing: 'cubic-bezier(.3, .7, .2, 1)' },
    ).onfinish = () => { root.style.backgroundColor = color; wash.remove() }
    if (beside) {
      zoom.speed += 3.4
      turn.speed += current < before ? -420 : 420
      splash(x.at, y.at, fruit.offsetWidth * 0.4, [JUICE[current], JUICE[current], '#fff4d6'], phone.matches ? 26 : 46)
    }
    wake()
  }

  addEventListener('scroll', wake, { passive: true })
  addEventListener('resize', () => { fit(); wake() })
  addEventListener('load', wake)

  // first look: the fruit springs up from below once its picture is ready
  aim()
  springs.forEach((s) => { s.at = s.to })
  if (scrollY < innerHeight / 2) {
    y.at += innerHeight * 0.9
    zoom.at *= 0.35
    turn.at -= 200
  }
  drawFruit()
  slices[0].decode().catch(() => {}).then(wake)
  slices.slice(1).forEach((img) => img.decode().catch(() => {}))
}

// ---- habit picker, kept in this browser only ----
const HABITS = {
  veg: ['Eat a portion of fruit or veg', '#ff9d1f'],
  bed: ['Go to bed on time', '#ff6d86'],
  walk: ['Walk for 10 minutes', '#a8e23a'],
  breathe: ['Breathe slowly for 2 minutes', '#ffde3c'],
  outside: ['Step outside in daylight', '#ff9fb0'],
  strength: ['Do something for your muscles', '#6fdcc4'],
  screen: ['Screens off an hour before bed', '#c9b6ff'],
  water: ['Swap a sugary drink for water', '#7fd0ff'],
  friend: ['Call or see someone you like', '#ffb98f'],
}
const MAX = 6
const KEY = 'habit-slice'
const picker = document.querySelector('.picker')
const slice = document.querySelector('.slice')
const count = document.querySelector('.count')
const ticks = document.querySelector('.ticks')
const choices = document.querySelector('.choices')
const week = document.querySelector('.week')
const edit = document.querySelector('.edit')

const fresh = () => ({ mine: ['veg', 'bed', 'walk', 'breathe', 'outside'], days: {} })
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    const mine = saved.mine.filter((id) => HABITS[id]).slice(0, MAX)
    const days = {}
    // days: { '2026-12-25': { of: 5, done: ['veg'] } }
    for (const [day, d] of Object.entries(saved.days)) {
      days[day] = { of: Number(d.of) || 1, done: d.done.filter((id) => HABITS[id]) }
    }
    return mine.length ? { mine, days } : fresh()
  } catch { return fresh() }
}
let data = load()
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* private window: works until it closes */ } }

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return d }
const today = () => data.days[dayKey(new Date())] ?? { of: data.mine.length, done: [] }

// a citrus slice with one segment per color; null leaves that segment empty
function sliceMarkup(colors) {
  const n = colors.length
  const at = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`
  const segments = colors.map((c, i) => {
    let path
    if (n === 1) path = '<circle class="seg" r="80"/>'
    else {
      const half = Math.PI / n
      const mid = i * 2 * half
      const [inner, outer] = [7 / Math.sin(half), half - 7 / 80]
      path = `<path class="seg" stroke-width="6" d="M${at(inner, mid)}L${at(80, mid - outer)}A80 80 0 ${outer * 2 > Math.PI ? 1 : 0} 1 ${at(80, mid + outer)}Z"/>`
    }
    return `<g class="${c ? 'on' : ''}" style="--c:${c ?? ''}"><g class="pop">${path}</g></g>`
  }).join('')
  return `<circle r="106" fill="#ff8a00"/><circle r="96" fill="#fff3da"/>${segments}`
}

function drawSlice() {
  const { done } = today()
  const colors = data.mine.map((id) => done.includes(id) ? HABITS[id][1] : null)
  const segments = slice.querySelectorAll('g[class], g[style]:not(.pop)')
  const old = [...segments].filter((g) => !g.classList.contains('pop'))
  if (old.length !== colors.length) slice.innerHTML = sliceMarkup(colors)
  else old.forEach((g, i) => { g.style.setProperty('--c', colors[i] ?? ''); g.classList.toggle('on', !!colors[i]) })
  const n = colors.filter(Boolean).length
  const text = n === colors.length ? 'Full slice. Nice work.' : n ? `${n} of ${colors.length} done today` : 'Nothing yet. Start small.'
  if (count.textContent !== text) count.textContent = text
  slice.classList.toggle('full', n === colors.length)
}

function drawWeek() {
  week.innerHTML = [6, 5, 4, 3, 2, 1, 0].map((n) => {
    const d = daysAgo(n)
    const day = n ? data.days[dayKey(d)] : today()
    const of = day?.of ?? data.mine.length
    const done = day?.done ?? []
    const colors = Array.from({ length: of }, (_, i) => done[i] ? HABITS[done[i]][1] : null)
    const name = d.toLocaleDateString('en', { weekday: 'long' })
    return `<li><svg viewBox="-110 -110 220 220" aria-hidden="true">${sliceMarkup(colors)}</svg><span aria-hidden="true">${name.slice(0, 3)}</span><span class="sr">${n ? name : 'Today'}: ${done.length} of ${of}</span></li>`
  }).join('')
}

function toggleTick(id) {
  const { done } = today()
  const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]
  data.days[dayKey(new Date())] = { of: data.mine.length, done: next }
  // only the last week is ever shown, so older days are dropped
  const oldest = dayKey(daysAgo(6))
  for (const day of Object.keys(data.days)) if (day < oldest) delete data.days[day]
  save()
}

function button(id, pressed, onClick) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = HABITS[id][0]
  b.style.setProperty('--c', HABITS[id][1])
  b.setAttribute('aria-pressed', pressed)
  b.addEventListener('click', onClick)
  return b
}

function drawTicks() {
  ticks.replaceChildren(...data.mine.map((id) => {
    const li = document.createElement('li')
    li.append(button(id, today().done.includes(id), (e) => {
      toggleTick(id)
      e.currentTarget.setAttribute('aria-pressed', today().done.includes(id))
      drawSlice()
      drawWeek()
      const { done } = today()
      if (!done.includes(id)) return
      const box = slice.getBoundingClientRect()
      const full = done.length === data.mine.length
      splash(box.left + box.width / 2, box.top + box.height / 2, box.width * 0.42,
        full ? done.map((d) => HABITS[d][1]) : [HABITS[id][1]], full ? 110 : 26)
    }))
    return li
  }))
}

const chips = Object.keys(HABITS).map((id) => button(id, false, () => {
  const has = data.mine.includes(id)
  data.mine = has ? data.mine.filter((x) => x !== id) : Object.keys(HABITS).filter((x) => x === id || data.mine.includes(x))
  const day = data.days[dayKey(new Date())]
  if (day) { day.of = data.mine.length; day.done = day.done.filter((x) => data.mine.includes(x)) }
  save()
  drawAll()
}))
const hint = document.createElement('p')
hint.textContent = `Choose 1 to ${MAX}.`
choices.append(hint, ...chips)
function drawChips() {
  Object.keys(HABITS).forEach((id, i) => {
    const mine = data.mine.includes(id)
    chips[i].setAttribute('aria-pressed', mine)
    chips[i].disabled = mine ? data.mine.length === 1 : data.mine.length === MAX
  })
}
function drawAll() { drawSlice(); drawTicks(); drawChips(); drawWeek() }

edit.addEventListener('click', () => {
  choices.hidden = !choices.hidden
  edit.setAttribute('aria-expanded', !choices.hidden)
  edit.textContent = choices.hidden ? 'Change habits' : 'Done'
})
document.querySelector('.clear').addEventListener('click', () => {
  if (!confirm('Erase your habits and the last 7 days?')) return
  data = fresh()
  try { localStorage.removeItem(KEY) } catch { /* nothing was saved */ }
  drawAll()
})
let shownDay = dayKey(new Date())
document.addEventListener('visibilitychange', () => {
  if (document.hidden || shownDay === dayKey(new Date())) return
  shownDay = dayKey(new Date())
  drawAll()
})
picker.hidden = false
drawAll()
