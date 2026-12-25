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
document.querySelectorAll('[data-blur]').forEach((el) => seen.observe(el))
document.querySelectorAll('.coaching ol li').forEach((el, i) => el.style.setProperty('--i', i))

const theme = document.querySelector('meta[name=theme-color]')
const looks = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue
    root.dataset.look = e.target.dataset.look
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

// ---- the slice: rises in the hero, sits beside each topic, then rolls away ----
if (!calm) {
  root.classList.add('live')
  const fruit = document.querySelector('.fruit')
  const slices = [...fruit.children]
  const title = document.querySelector('h1')
  const topics = [...document.querySelectorAll('.topic')]

  // on phones the whole topic is one pane of glass, so text stays readable over the fruit
  const panes = () => topics.forEach((t) => t.querySelector('.text').classList.toggle('glass', phone.matches))
  phone.addEventListener('change', panes)
  panes()

  const draw = () => {
    const w = root.clientWidth
    const h = innerHeight
    const size = fruit.offsetWidth
    const tops = topics.map((t) => t.getBoundingClientRect().top)
    const end = topics.at(-1).getBoundingClientRect().bottom
    const arrive = ease(clamp(1 - tops[0] / h)) // 0 in the hero, 1 beside the first topic
    const leave = ease(clamp((h * 0.95 - end) / (h * 0.8)))
    const start = Math.max(w * 0.9, h * 1.05) / size
    const rest = phone.matches ? { x: w * 0.5, y: h * 0.34 } : { x: w * 0.75, y: h * 0.54 }
    const x = mix(mix(w / 2, rest.x, arrive), -size * 0.7, leave)
    const under = title.offsetTop + title.offsetHeight + (phone.matches ? 10 : 34) + size * start / 2 // just below the title
    const y = mix(under, rest.y, arrive)
    fruit.style.opacity = leave === 1 ? 0 : 1
    if (leave === 1) return
    const turn = scrollY / h * 62 - leave * 200
    fruit.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px) rotate(${turn}deg) scale(${mix(start, 1, arrive)})`
    // the next fruit fans in over the last one, like a clock hand going round
    let shown = 0
    slices.forEach((img, i) => {
      if (!i) return
      const p = clamp((h * 0.85 - tops[i]) / (h * 0.7))
      img.style.visibility = p > 0 ? 'visible' : 'hidden'
      const mask = p > 0 && p < 1 ? `conic-gradient(#000 ${p * 360}deg, transparent ${p * 360 + 0.6}deg)` : 'none'
      img.style.webkitMaskImage = mask
      img.style.maskImage = mask
      if (p === 1) shown = i
    })
    slices.forEach((img, i) => { if (i < shown) img.style.visibility = 'hidden' })
    slices[0].style.visibility = shown ? 'hidden' : 'visible'
  }
  let queued = false
  const queue = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; draw() })
  }
  addEventListener('scroll', queue, { passive: true })
  addEventListener('resize', queue)
  addEventListener('load', queue)
  draw()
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
