import { useState } from 'react'
import AddResourceModal from './AddResourceModal'
import Alert from '../components/Alert'
import CardHeader from '../components/CardHeader'
import { MAX_RESOURCES, type Budget, type Resource } from '../data/catalog'
import { formatUsd, totalCost } from '../utils/money'

interface Props {
  userId: string
  budget: Budget
  onChange: (patch: Partial<Budget>) => void
  onAnalyze: () => void
}

function SummaryCard({ total, limit, count }: { total: number; limit: number; count: number }) {
  const over = total > limit
  const left = limit - total
  return (
    <section className={`d-card d-hero${over ? ' over' : ''}`}>
      <CardHeader
        title="월 예상 요금"
        sub={`Monthly estimate · ${count} resources`}
        action={<span className="d-badge light">{over ? '위험' : '안정'}</span>}
      />
      <strong className="d-big">{formatUsd(total)}</strong>
      <div className="d-foot">
        <span>한도 {formatUsd(limit)}</span>
        <span>{over ? `초과 ${formatUsd(-left)}` : `여유 ${formatUsd(left)}`}</span>
      </div>
    </section>
  )
}

function BudgetCard({ limit, total, onApply }: { limit: number; total: number; onApply: (n: number) => void }) {
  const [budgetInput, setBudgetInput] = useState(String(limit))
  const over = total > limit
  // 예산 사용률은 최대 100%
  const used = limit > 0 ? Math.min(100, (total / limit) * 100) : 0

  // 0보다 큰 숫자만 적용하고 아니면 이전 값 복원
  const apply = () => {
    const n = Number(budgetInput)
    if (Number.isFinite(n) && n > 0) onApply(n)
    else setBudgetInput(String(limit))
  }

  return (
    <section className="d-card">
      <CardHeader title="예산 한도" sub="월 예산 한도 (USD)" />
      <div className="d-inline">
        <input
          id="budget"
          className="d-input"
          inputMode="decimal"
          value={budgetInput}
          onChange={(e) => setBudgetInput(e.target.value)}
        />
        <button type="button" className="d-pill solid" onClick={apply}>
          적용
        </button>
      </div>
      <div className="d-meter" aria-label={`예산 사용률 ${used.toFixed(0)}%`}>
        <i className={over ? 'over' : undefined} style={{ width: `${used}%` }} />
      </div>
      <p className="d-note">예산의 {used.toFixed(0)}% 사용 중</p>
    </section>
  )
}

interface TableProps {
  resources: Resource[]
  notes: Budget['notes']
  total: number
  onNote: (name: string, value: string) => void
  onRemove: (r: Resource) => void
}

function ResourceTable({ resources, notes, total, onNote, onRemove }: TableProps) {
  return (
    <section className="d-card d-wide">
      <CardHeader title="리소스 목록" sub={`${resources.length} items`} />
      <div className="d-scroll">
        <table className="d-table">
          <thead>
            <tr>
              <th>리소스</th>
              <th>유형 / 사양</th>
              <th>필요도</th>
              <th>AI 노트</th>
              <th>월 예상 요금</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {resources.length === 0 ? (
              <tr className="empty">
                <td colSpan={6}>등록된 리소스가 없어요. 리소스를 추가해 보세요.</td>
              </tr>
            ) : (
              resources.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b></td>
                  <td>{r.meta}<br /><span className="d-note">사용률 {r.usage}</span></td>
                  <td>{r.need}</td>
                  <td>
                    <input
                      className="d-input d-notein"
                      maxLength={500}
                      placeholder="분석용 코멘트"
                      value={notes[r.name] ?? ''}
                      onChange={(e) => onNote(r.name, e.target.value)}
                    />
                  </td>
                  <td>{formatUsd(r.cost)}</td>
                  <td>
                    <button type="button" className="d-link" onClick={() => onRemove(r)}>삭제</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="d-sum">
        <span>합계 (월 예상)</span>
        <b>{formatUsd(total)}</b>
      </div>
    </section>
  )
}

export default function ResourceDashboard({ userId, budget, onChange, onAnalyze }: Props) {
  const { resources, limit, notes, purpose } = budget
  const [adding, setAdding] = useState(false)

  // 총 비용과 예산 초과 여부
  const total = totalCost(resources)
  const over = total > limit

  // 리소스 추가
  const add = (r: Resource) => {
    onChange({ resources: [...resources, r] })
    setAdding(false)
  }
  // 리소스 삭제 시 해당 노트도 함께 삭제
  const remove = (r: Resource) => {
    const { [r.name]: _drop, ...rest } = notes
    onChange({ resources: resources.filter((x) => x.id !== r.id), notes: rest })
  }
  // 리소스별 노트 수정
  const setNote = (name: string, value: string) => onChange({ notes: { ...notes, [name]: value } })

  return (
    <div className="d-wrap">
      <header className="d-head">
        <h1>
          Welcome back, <span>{userId}</span>
        </h1>
        <button
          type="button"
          className="d-pill"
          disabled={resources.length >= MAX_RESOURCES}
          onClick={() => setAdding(true)}
        >
          <b>+</b> 리소스 추가
        </button>
      </header>

      {over && (
        <Alert
          title="예산 초과"
          action={<button type="button" className="d-pill solid" onClick={onAnalyze}>절감 추천 확인</button>}
        >
          월 예상 요금이 한도를 {formatUsd(total - limit)} 초과했어요.
        </Alert>
      )}

      <div className="d-grid">
        <SummaryCard total={total} limit={limit} count={resources.length} />
        <BudgetCard limit={limit} total={total} onApply={(n) => onChange({ limit: n })} />

        <section className="d-card">
          <CardHeader title="사용 용도" sub="Purpose" />
          <textarea
            className="d-input d-area"
            rows={4}
            maxLength={1000}
            placeholder="예: 개인 블로그 서비스 운영"
            value={purpose}
            onChange={(e) => onChange({ purpose: e.target.value })}
          />
        </section>

        <ResourceTable resources={resources} notes={notes} total={total} onNote={setNote} onRemove={remove} />

        <section className="d-card d-cta">
          <CardHeader title="절감 분석" sub="AI cost savings" />
          <p className="d-desc">현재 리소스 구성을 분석해 예산 안에서 줄일 수 있는 비용을 찾아드려요.</p>
          <button type="button" className="d-pill solid full" onClick={onAnalyze}>
            절감 추천 보기
          </button>
        </section>
      </div>

      {adding && (
        <AddResourceModal
          takenNames={resources.map((r) => r.name)}
          onAdd={add}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  )
}