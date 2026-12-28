import { describe, expect, it } from 'vitest'

/*
 * 폰이나 브라우저의 기본 모양이 화면에 다시 끼어들지 않게 지킨다 (12/23).
 * 폰에서는 안드로이드 기본 창(회색 상자, 청록 글씨)이 뜨고, 우리 글꼴, 색, 글자 크기를 따르지 않는다.
 */
const files = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const RULES: [RegExp, string, string[]?][] = [
  [/\b(window\.)?(confirm|alert|prompt)\(['"`]/, 'lib/ask.ts 의 ask() 로 묻는다'],
  [/window\.(confirm|alert|prompt)\(/, 'lib/ask.ts 의 ask() 로 묻는다'],
  [/type="(date|month|time|week|datetime-local|color)"/, 'ui/picker.tsx 의 DateField, MonthField, TimeField'],
  [/<(select|datalist)\b/, 'ui/picker.tsx 의 SelectField'],
  [/<details\b/, 'aria-expanded 를 단 단추로 접었다 편다'],
  [/type="(checkbox|radio)"/, 'ui/check.tsx 의 CheckBox, 또는 role="radio" 단추'],
  // 숫자 칸 (12/24): 기본 모양은 위아래 화살표가 붙고 e 나 - 도 받는다
  [/type="number"/, 'ui/number.tsx 의 NumberField, 또는 inputMode="numeric" 을 단 글자 칸'],
  // 라디오 시크바는 장 구분 금이 있는 자기 모양(radio.css)이 있고, 양쪽 눈금(ScaleBar)은 보이지 않는 막대 밑에 모양을 직접 그린다
  [/type="range"/, 'ui/slider.tsx 의 Slider', ['./components/ui/slider.tsx', './features/radio/RadioScreen.tsx', './components/ScaleBar.tsx']],
]

describe('모서리는 단계로 쓴다 (12/28)', () => {
  it('10px 이상을 px 로 직접 적지 않는다 (docs/hig.md 의 모서리 표). 그래프 칸처럼 작은 것만 px', () => {
    const bad = Object.entries(files).filter(([, s]) => /rounded(-[a-z]+)?-\[\d{2,}px\]/.test(s)).map(([f]) => f)
    expect(bad).toEqual([])
  })
})

describe('기본 GUI 를 쓰지 않는다', () => {
  it.each(RULES)('%s', (re, instead, except = []) => {
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const bad = Object.entries(files).filter(([f, s]) => !except.includes(f) && re.test(code(s))).map(([f]) => f)
    expect(bad, instead).toEqual([])
  })
  it('검사할 파일을 정말 읽었다', () => {
    expect(Object.keys(files).length).toBeGreaterThan(150)
    expect(files['./features/settings/SettingsScreen.tsx']).toContain('TimeField')
  })
})
