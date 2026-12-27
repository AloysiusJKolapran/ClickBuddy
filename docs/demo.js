// The markup of every demo is its finished picture. This rewinds each one and
// plays it: only while on screen, and not at all under reduced motion.
const still = matchMedia("(prefers-reduced-motion: reduce)")
const frame = () => new Promise(requestAnimationFrame)

class Demo {
  constructor(el) {
    this.el = el
    this.visible = this.paused = false
    this.q = (s) => el.querySelector(s)
    this.marks = [...el.querySelectorAll("mark")]
    this.wrapWords(this.q(".cb-ans"))
    this.words = [...el.querySelectorAll(".w")]
    const b = this.q(".pause")
    b.onclick = () => {
      this.paused = !this.paused
      b.classList.toggle("is-paused", this.paused)
      b.setAttribute("aria-label", this.paused ? "Play demo" : "Pause demo")
    }
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting), { threshold: 0.35 }).observe(el)
  }
  wrapWords(node) {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 1) this.wrapWords(n)
      else if (n.nodeType === 3)
        n.replaceWith(...n.data.split(/(\s+)/).map((t) => {
          if (!t.trim()) return t
          const s = document.createElement("span")
          s.className = "w"
          s.textContent = t
          return s
        }))
    }
  }
  // Time only passes while the demo is on screen and not paused.
  async tween(ms, step = () => {}) {
    let t = 0, last = performance.now()
    while (t < ms) {
      await frame()
      const now = performance.now()
      if (this.visible && !this.paused && !still.matches) t += Math.min(now - last, 50)
      last = now
      step(Math.min(t / ms, 1))
    }
  }
  on(...c) { c.forEach((x) => this.el.classList.add("s-" + x)) }
  off(...c) { c.forEach((x) => this.el.classList.remove("s-" + x)) }
  place(node, x, y) { node.style.transform = `translate(${x}px,${y}px)` }
  at(node, fx = 0.5, fy = 0.6) {
    const a = this.el.getBoundingClientRect(), b = node.getBoundingClientRect()
    return [b.left - a.left + b.width * fx, b.top - a.top + b.height * fy]
  }
  async move(x, y) { this.place(this.q(".cursor"), x - 5, y - 3); await this.tween(800) }
  async click() { this.on("down"); await this.tween(120); this.off("down"); await this.tween(160) }
  edge(i, end) {
    const a = this.el.getBoundingClientRect(), r = this.marks.at(i).getClientRects(), b = end ? r[r.length - 1] : r[0]
    return [(end ? b.right : b.left) - a.left, b.top - a.top + b.height / 2]
  }
  async select() {
    await this.move(...this.edge(0, false))
    this.place(this.q(".cursor"), ...this.edge(-1, true))
    const n = this.marks.length
    await this.tween(850, (p) => this.marks.forEach((m, i) => m.style.setProperty("--s", Math.max(0, Math.min(1, p * n - i)) * 100 + "%")))
  }
  async answer() {
    await this.tween(450)
    await this.tween(1700, (p) => this.words.forEach((w, i) => w.classList.toggle("on", i < p * this.words.length)))
    this.on("done")
  }
  async keys(...k) {
    this.q(".keys").innerHTML = k.map((x) => `<kbd>${x}</kbd>`).join("")
    this.on("keys"); await this.tween(850); this.off("keys"); await this.tween(150)
  }
  reset() {
    this.el.className = this.el.className.replace(/ (s-\S+|is-final)/g, "")
    this.words.forEach((w) => w.classList.remove("on"))
    this.marks.forEach((m) => m.style.setProperty("--s", "0%"))
    this.place(this.q(".cursor"), this.el.clientWidth * 0.55, this.el.clientHeight * 0.6)
    this.on("cur")
  }
  finish() { this.el.className = this.el.className.replace(/ s-\S+/g, "") + " is-final"; this.marks.forEach((m) => m.style.removeProperty("--s")) }

  async pickFromMenu() {
    await this.select()
    const [ex, ey] = this.edge(-1, true), W = this.el.clientWidth, H = this.el.clientHeight
    const menu = this.q(".menu"), x = Math.min(ex + 14, W - 60), y = Math.min(ey + 22, H - menu.offsetHeight - 60)
    this.place(this.q(".trigger"), x, y)
    this.place(menu, Math.min(x, W - 272), y + 44)
    await this.tween(250); this.on("trig"); await this.tween(350)
    await this.move(x + 20, y + 20); await this.click()
    this.on("menu"); await this.tween(350)
    await this.move(...this.at(this.q(".menu .pick"), 0.6)); this.on("hover"); await this.tween(250); await this.click()
    this.off("menu", "trig", "hover"); this.on("panel")
    await this.answer()
  }
  async insert() {
    await this.pickFromMenu(); await this.tween(700)
    await this.move(...this.at(this.q(".go"))); this.on("press"); await this.click(); this.on("ins"); await this.tween(500); this.off("press")
    await this.tween(3200)
  }
  async read() { await this.pickFromMenu(); this.off("cur"); await this.tween(4200) }
  async desktop() {
    await this.select(); await this.keys("Ctrl", "C"); await this.keys("Ctrl", "Shift", "Space")
    this.on("panel"); await this.tween(600)
    await this.move(...this.at(this.q(".cb-acts .pick"))); this.on("hover"); await this.tween(250); await this.click()
    this.off("hover"); this.on("reply"); await this.answer(); await this.tween(500)
    await this.move(...this.at(this.q(".go"))); this.on("press"); await this.click(); await this.tween(250); this.off("press")
    await this.move(...this.at(this.q(".slack-input"), 0.4, 0.5)); await this.click()
    await this.keys("Ctrl", "V"); this.on("ins"); await this.tween(3200)
  }
  async play() {
    for (;;) {
      if (still.matches || !this.visible) { if (still.matches) this.finish(); await new Promise((r) => setTimeout(r, 200)); continue }
      this.reset()
      await this.tween(500)
      await this[this.el.dataset.demo]()
    }
  }
}
document.documentElement.classList.add("js")
document.fonts.ready.then(() => document.querySelectorAll(".scene").forEach((el) => new Demo(el).play()))

// Action tabs: click, or arrow keys
const tabs = [...document.querySelectorAll('[role="tab"]')]
const choose = (t) => tabs.forEach((x) => {
  const on = x === t
  x.setAttribute("aria-selected", on)
  x.tabIndex = on ? 0 : -1
  document.getElementById(x.getAttribute("aria-controls")).hidden = !on
})
tabs.forEach((t, i) => {
  t.onclick = () => choose(t)
  t.onkeydown = (e) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    if (!d) return
    e.preventDefault()
    const n = tabs[(i + d + tabs.length) % tabs.length]
    choose(n); n.focus()
  }
})
