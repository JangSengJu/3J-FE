import { useState, type FormEvent, type ReactNode } from 'react'
import {
  CATALOG, DEFAULT_QTY, HOUR_PRESETS, NEED_OPTIONS, RESOURCE_TYPES, UNIT_LABEL, USAGE_OPTIONS,
  autoName, calcCost, isHourly, qtyLabel, uniqueName,
  type Resource, type ResourceType,
} from '../data/catalog'
import CardHeader from '../components/CardHeader'
import { formatUsd } from '../utils/money'

interface Props {
  takenNames: string[]
  onAdd: (r: Resource) => void
  onClose: () => void
}

type CatalogOption = (typeof CATALOG)[ResourceType][number]

interface BuildArgs {
  type: ResourceType
  opt: CatalogOption
  qty: number
  cost: number
  usage: string
  need: string
  name: string
  takenNames: string[]
}

// 입력값으로 리소스 객체 생성
function buildResource({ type, opt, qty, cost, usage, need, name, takenNames }: BuildArgs): Resource {
  const hourly = isHourly(opt.unit)
  const typed = name.trim().slice(0, 120)
  const finalName = uniqueName(typed || autoName(type, opt.option), takenNames)
  return {
    id: crypto.randomUUID(),
    name: finalName,
    type,
    unit: opt.unit,
    cost,
    usage,
    need,
    meta: `${type} · ${opt.option} · ${hourly ? `${qty} 시간` : qtyLabel(opt.unit, qty)}`,
    option: opt.option,
    qty,
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="d-field">
      <span>{label}</span>
      {children}
    </label>
  )
}

function StringSelect({ value, options, onChange }: {
  value: string
  options: readonly string[]
  onChange: (v: string) => void
}) {
  return (
    <select className="d-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  )
}

export default function AddResourceModal({ takenNames, onAdd, onClose }: Props) {
  const [type, setType] = useState<ResourceType>('EC2')
  const [optionIdx, setOptionIdx] = useState(0)
  const [qtyText, setQtyText] = useState('')
  const [hours, setHours] = useState<number>(HOUR_PRESETS[0].hours)
  const [usage, setUsage] = useState<string>(USAGE_OPTIONS[0])
  const [need, setNeed] = useState<string>(NEED_OPTIONS[0])
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const options = CATALOG[type]
  const opt = options[optionIdx] ?? options[0]
  const hourly = isHourly(opt.unit)

  // 유형 변경 시 옵션과 수량 초기화
  const changeType = (t: ResourceType) => {
    setType(t)
    setOptionIdx(0)
    setQtyText(String(DEFAULT_QTY[CATALOG[t][0].unit]))
  }
  // 옵션 변경 시 수량 초기화
  const changeOption = (i: number) => {
    setOptionIdx(i)
    setQtyText(String(DEFAULT_QTY[options[i].unit]))
  }

  // 수량 검증 및 예상 요금 계산
  const qty = hourly ? hours : Number(qtyText)
  const valid = hourly || (qtyText.trim() !== '' && Number.isFinite(qty) && qty >= 0)
  const cost = valid ? calcCost(opt.price, opt.unit, qty) : 0
  const base = autoName(type, opt.option)

  // 검증 통과 시 리소스 추가
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return setError('수량을 0 이상의 숫자로 입력하세요')
    onAdd(buildResource({ type, opt, qty, cost, usage, need, name, takenNames }))
  }

  return (
    <div className="d-modal" role="dialog" aria-modal="true" aria-label="리소스 추가" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="d-card d-form" onSubmit={submit}>
        <CardHeader
          title="리소스 추가"
          sub="Add resource"
          action={<button type="button" className="d-x" aria-label="닫기" onClick={onClose}>×</button>}
        />

        <div className="d-fields">
          <Field label="유형">
            <select className="d-input" value={type} onChange={(e) => changeType(e.target.value as ResourceType)}>
              {RESOURCE_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>

          <Field label="옵션">
            <select className="d-input" value={optionIdx} onChange={(e) => changeOption(Number(e.target.value))}>
              {options.map((o, i) => (
                <option key={o.option} value={i}>
                  {o.option} — ${o.price} / {UNIT_LABEL[o.unit]}{o.note ? ` (${o.note})` : ''}
                </option>
              ))}
            </select>
          </Field>

          {hourly ? (
            <Field label="사용 시간">
              <select className="d-input" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {HOUR_PRESETS.map((h) => <option key={h.label} value={h.hours}>{h.label} ({h.hours}h)</option>)}
              </select>
            </Field>
          ) : (
            <Field label={`수량 (${UNIT_LABEL[opt.unit]})`}>
              <input
                className="d-input"
                inputMode="decimal"
                value={qtyText}
                onChange={(e) => setQtyText(e.target.value)}
              />
            </Field>
          )}

          <Field label="사용률">
            <StringSelect value={usage} options={USAGE_OPTIONS} onChange={setUsage} />
          </Field>

          <Field label="필요도">
            <StringSelect value={need} options={NEED_OPTIONS} onChange={setNeed} />
          </Field>

          <Field label="이름 (선택)">
            <input
              className="d-input"
              maxLength={120}
              placeholder={uniqueName(base, takenNames)}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>

        {error && <p className="d-error">{error}</p>}

        <div className="d-sum">
          <span>월 예상 요금</span>
          <b>{formatUsd(cost)}</b>
        </div>
        <div className="d-inline d-actions">
          <button type="button" className="d-pill" onClick={onClose}>취소</button>
          <button type="submit" className="d-pill solid">추가</button>
        </div>
      </form>
    </div>
  )
}