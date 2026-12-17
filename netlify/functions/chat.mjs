import { topics } from '../../src/topics.js'
const MODEL = 'gpt-4.1-mini'

function error(status, message, label = '요청 실패') {
  return Response.json({ error: message, label }, { status })
}

export default async function chat(request) {
  if (request.method !== 'POST') return error(405, 'POST 요청만 가능합니다.')
  const key = process.env.OPENAI_API_KEY?.trim()
  if (!key) return error(503, '서버에 OPENAI_API_KEY를 설정한 뒤 다시 시도해 주세요.', '키 미설정')

  const body = await request.json().catch(() => null)
  const { topic, level, messages } = body ?? {}
  if (!Number.isInteger(topic) || !topics[topic] || !Number.isInteger(level) || level < 1 || level > 6) {
    return error(400, '주제와 수준을 확인해 주세요.')
  }
  const [, scene, task, role, greeting] = topics[topic]
  if (!Array.isArray(messages) || messages.length % 2 !== 1 ||
      !messages.every((m, i) => m?.role === (i % 2 ? 'assistant' : 'user') &&
        typeof m.content === 'string' && m.content.trim())) {
    return error(400, '대화 형식을 확인해 주세요.')
  }
  if (JSON.stringify(messages).length > 30000) {
    return error(413, '대화가 길어졌습니다. 대화를 초기화해 주세요.')
  }

  // 이전 질문과 답변, 새 질문을 순서대로 요청 본문에 담습니다.
  const payload = {
    model: MODEL,
    instructions: `한국어 학습자 미나의 회화 파트너입니다. 상황은 ${scene}에서 ${task}, 역할은 ${role}입니다.
TOPIK ${level}급에 맞춰 1~2급은 짧고 쉬운 문장, 3~4급은 일상 표현, 5~6급은 섬세한 어감과 관용 표현을 사용하세요.
answer는 역할에 맞게 한국어로 반응하고 대화가 이어지도록 질문하세요. 1~2문장, 따뜻한 존댓말과 가벼운 유머, 🐰💜 등 이모지를 사용하세요. 병원에서는 회화만 연습하고 진단이나 처방은 하지 마세요.
feedback은 방금 학습자가 쓴 말의 문법, 어휘, 높임말을 검토하여 잘한 점이나 수정 이유를 한국어로 짧게 설명하세요. 자연스러운 말은 틀렸다고 하지 마세요. 예: 커피 하나도 자연스럽고 한 잔은 단위를 명확히 합니다.
expression에는 같은 의도를 더 자연스럽게 말하는 완전한 한국어 예문 하나를 주세요. 중국어로 질문하면 한국어로 말하는 법을 알려 주세요.
chinese에는 피드백의 짧은 중국어 간체 번역을 넣으세요.`,
    input: [{ role: 'assistant', content: greeting }, ...messages],
    text: { format: {
      type: 'json_schema', name: 'practice', strict: true,
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          answer: { type: 'string' }, feedback: { type: 'string' },
          expression: { type: 'string' }, chinese: { type: 'string' },
        },
        required: ['answer', 'feedback', 'expression', 'chinese'],
      },
    } },
    max_output_tokens: 600,
    store: false,
  }

  const signal = AbortSignal.timeout(20000)
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
    const data = await response.json().catch(() => null)
    if (signal.aborted || [408, 504].includes(response.status)) {
      return error(504, '응답 시간이 초과됐습니다. 질문을 짧게 바꿔 다시 보내 주세요.')
    }
    if (response.status === 401) return error(401, 'API 키 인증에 실패했습니다. 키를 확인해 주세요.')
    if (response.status === 403) return error(403, 'API 접근 권한을 확인해 주세요.')
    if (data?.error?.code === 'model_not_found') {
      return error(404, `현재 API 키로 ${MODEL} 모델을 사용할 수 없습니다. 함수의 MODEL 설정과 프로젝트의 모델 접근 권한을 확인해 주세요.`)
    }
    if (response.status === 400) return error(400, 'OpenAI 요청 형식과 모델의 지원 옵션을 확인해 주세요.')
    if (response.status === 429) {
      const quota = data?.error?.code === 'insufficient_quota' || data?.error?.type === 'insufficient_quota'
      return error(429, quota ? '사용 한도를 초과했습니다. 잔액과 결제 설정을 확인해 주세요.'
        : '요청이 너무 많습니다. 잠시 후 다시 보내 주세요.')
    }
    if (!response.ok || data?.status !== 'completed') {
      return error(502, '답변을 끝까지 받지 못했습니다. 잠시 후 다시 보내 주세요.')
    }

    // REST 응답의 여러 출력 항목에서 챗봇 메시지의 답변 텍스트만 모읍니다.
    const answer = data.output
      .filter(item => item.type === 'message' && item.role === 'assistant')
      .flatMap(item => item.content)
      .filter(part => part.type === 'output_text' && typeof part.text === 'string')
      .map(part => part.text)
      .join('\n').trim()
    if (!answer) return error(502, '답변이 비어 있습니다. 질문을 바꿔 다시 보내 주세요.')
    const result = JSON.parse(answer)
    if (!payload.text.format.schema.required.every(key => result[key]?.trim())) {
      return error(502, '피드백을 다시 요청해 주세요.')
    }
    return Response.json(result)
  } catch {
    return error(signal.aborted ? 504 : 502, signal.aborted
      ? '응답 시간이 초과됐습니다. 다시 보내 주세요.'
      : 'OpenAI 응답을 받지 못했습니다. 잠시 후 다시 보내 주세요.')
  }
}
