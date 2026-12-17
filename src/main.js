import './style.css'
import { topics } from './topics.js'

const $ = selector => document.querySelector(selector)
const chat = $('#chat')
const input = $('textarea')
const level = $('select')
const feedback = $('#feedback')
let topic = 0
let active
let messages = []
let records = []
try {
  records = JSON.parse(localStorage.getItem('mate.records') || '[]')
  level.selectedIndex = (records[0]?.level ?? 3) - 1
} catch {
  records = []
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  node.textContent = text
  if (className) node.className = className
  return node
}

function message(role, content) {
  const row = element('div', '', role)
  if (role === 'assistant') {
    const icon = new Image()
    icon.src = '/mate.svg'
    icon.alt = ''
    row.append(icon, element('b', '토끼쌤 · ' + topics[topic][3]))
  }
  row.append(element('p', content))
  chat.append(row)
  chat.scrollTop = chat.scrollHeight
  return row
}

function commentary(target, data) {
  const translation = element('details', '')
  translation.append(element('summary', '中文解释'), element('p', data.chinese))
  target.replaceChildren(element('p', data.feedback), translation,
    element('b', '✨ 추천 표현'), element('p', data.expression, 'example'))
}

function setActive(controller) {
  active = controller
  $('#send').disabled = input.readOnly = Boolean(controller)
}

function start(index) {
  active?.abort()
  setActive(null)
  topic = index
  messages = []
  input.value = $('#error').textContent = ''
  chat.replaceChildren()
  message('assistant', topics[index][4])
  $('#hint p').textContent = topics[index][5]
  const mascot = new Image()
  mascot.src = '/mate.svg'
  mascot.alt = ''
  feedback.replaceChildren(mascot, element('b', '실수해도 괜찮아요!'),
    element('p', '답장을 보내면 문법과 어휘를 살펴보고 더 자연스러운 표현을 알려 드릴게요.'))
  for (const button of $('#topics').children) {
    button.setAttribute('aria-pressed', button === $('#topics').children[index])
  }
}

topics.forEach(([emoji, name, task], index) => {
  const button = element('button', '')
  button.append(element('span', emoji), element('b', name), element('small', task))
  button.onclick = () => { if (index !== topic) start(index) }
  $('#topics').append(button)
})
$('#reset').onclick = level.onchange = () => start(topic)
start(topic)

function renderHistory() {
  const list = $('#entries')
  list.replaceChildren()
  if (!records.length) list.append(element('p', '첫 대화를 시작해 보세요! 🐰'))
  for (const record of records) {
    const item = element('article', '')
    const notes = element('div', '')
    commentary(notes, record)
    item.append(element('small', topics[record.topic][1] + ' · TOPIK ' + record.level + '급 · ' + record.date),
      element('h3', record.question), notes)
    list.append(item)
  }
}

for (const button of document.querySelectorAll('nav button')) {
  button.onclick = () => {
    const viewing = button.id === 'records'
    $('#lesson').hidden = viewing
    $('#history').hidden = !viewing
    $('#practice').setAttribute('aria-pressed', !viewing)
    $('#records').setAttribute('aria-pressed', viewing)
    if (viewing) renderHistory()
    else chat.scrollTop = chat.scrollHeight
  }
}

input.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    $('form').requestSubmit()
  }
}

$('form').onsubmit = async event => {
  event.preventDefault()
  const content = input.value.trim()
  if (!content || active) return
  const controller = new AbortController()
  setActive(controller)
  const next = [...messages.slice(-12), { role: 'user', content }]
  const line = message('user', content)
  const pending = message('assistant', '답변을 준비하고 있어요…')
  input.value = $('#error').textContent = ''
  const rank = level.selectedIndex + 1
  const timer = setTimeout(() => controller.abort(), 26000)
  try {
    const response = await fetch('/.netlify/functions/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: next, topic, level: rank }),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (controller !== active) return
    if (!response.ok || !data?.answer || !data.feedback) {
      throw new Error(data?.error || 'AI 서버를 확인해 주세요.')
    }
    pending.remove()
    message('assistant', data.answer)
    messages = [...next, { role: 'assistant', content: data.answer }]
    commentary(feedback, data)
    records.unshift({ topic, level: rank, date: new Date().toLocaleString('ko-KR'),
      question: content, feedback: data.feedback, expression: data.expression, chinese: data.chinese })
    records = records.slice(0, 100)
    try {
      localStorage.setItem('mate.records', JSON.stringify(records))
    } catch {
      $('#error').textContent = '이 브라우저에서 학습 기록을 저장할 수 없어요.'
    }
    if (!$('#history').hidden) renderHistory()
  } catch (err) {
    if (controller !== active) return
    pending.remove()
    line.remove()
    input.value = content
    $('#error').textContent = controller.signal.aborted ? '시간이 초과됐어요. 다시 보내 주세요.' : err.message
  } finally {
    clearTimeout(timer)
    if (controller === active) {
      setActive(null)
      if (matchMedia('(min-width: 800px)').matches) input.focus()
    }
  }
}
