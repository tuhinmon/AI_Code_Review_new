import { useState } from 'react'
import Editor from "@monaco-editor/react"
import axios from "axios"
import './App.css'
import './responsive.css'

// const API_BASE = 'https://ai-code-review-1-6mgx.onrender.com'
const API_BASE = 'https://ai-code-review-new.onrender.com'
// const API_BASE = import.meta.env.VITE_API_URL || 'https://ai-code-review-new.onrender.com'
// const API_BASE = 'http://localhost:3000'

const LANGUAGES = ['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'Go', 'Rust']

function ScoreBar({ score, max = 100 }) {
  const pct = (score / max) * 100
  const color = pct >= 60 ? '#f59e0b' : '#ef4444'
  return (
    <div className="score-bar-track">
      <div className="score-bar-fill" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

function ScoreCircle({ score }) {
  const r = 28
  const circ = 2 * Math.PI * r
  const dashOffset = circ - (score / 100) * circ
  return (
    <div className="score-circle-wrap">
      <svg width="80" height="80" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#2e2e2e" strokeWidth="8" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="#3b5bfc" strokeWidth="8"
          strokeDasharray={circ} strokeDashoffset={dashOffset}
          strokeLinecap="round" transform="rotate(-90 40 40)" />
        <text x="40" y="35" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="700">{score}</text>
        <text x="40" y="50" textAnchor="middle" fill="#888" fontSize="10">/100</text>
      </svg>
    </div>
  )
}

function parseReview(raw) {
  try {
    const jsonMatch = raw.match(/```json\s*([\s\S]*?)```/) || raw.match(/```\s*([\s\S]*?)```/)
    const jsonStr = jsonMatch ? jsonMatch[1] : raw
    return JSON.parse(jsonStr)
  } catch {
    return null
  }
}

export default function App() {
  const [code, setCode] = useState(`function sum () {\n    return 1 + 1\n}`)
  const [language, setLanguage] = useState('JavaScript')
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [langOpen, setLangOpen] = useState(false)
  const [toast, setToast] = useState(null)

  const monacoLang = {
    JavaScript: 'javascript', TypeScript: 'typescript', Python: 'python',
    Java: 'java', 'C++': 'cpp', Go: 'go', Rust: 'rust'
  }[language] || 'javascript'

  function showToast(msg, type = 'success') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 2500)
  }

  async function analyzeCode() {
    setLoading(true)
    setError(null)
    setReview(null)
    try {
      const prompt = `Review this ${language} code. Respond ONLY with valid JSON (no markdown, no text outside JSON) matching this exact schema:
{
  "overallScore": number,
  "hasCriticalIssues": boolean,
  "scores": {
    "security": number,
    "bestPractices": number,
    "maintainability": number,
    "errorHandling": number,
    "performance": number
  },
  "summary": "string",
  "criticalIssues": [
    { "icon": "shield|key|alert|bug|zap", "title": "string", "description": "string" }
  ],
  "warnings": [
    { "title": "string", "line": number_or_null }
  ],
  "securityAudit": {
    "owaspScore": "string (e.g. Critical / High / Medium / Low)",
    "injectionRisk": "string",
    "authStrength": "string",
    "secretExposure": "string",
    "accessControl": "string",
    "dataValidation": "string"
  },
  "complianceStandards": [
    { "name": "string", "passed": boolean }
  ],
  "proTip": "string",
  "suggestions": ["string"]
}

Code:
\`\`\`${language}
${code}
\`\`\``

      const response = await axios.post(`${API_BASE}/ai/get-review`, { code: prompt })
      const raw = response.data
      const parsed = parseReview(typeof raw === 'string' ? raw : JSON.stringify(raw))
      setReview(parsed || { summary: typeof raw === 'string' ? raw : JSON.stringify(raw), overallScore: null, hasCriticalIssues: false, scores: {}, criticalIssues: [], warnings: [], complianceStandards: [] })
    } catch (e) {
      setError('Failed to analyze code. Make sure your backend is running.')
    } finally {
      setLoading(false)
    }
  }

  async function fixCode() {
    if (!code) return
    setLoading(true)
    try {
      const prompt = `Fix ALL issues in this ${language} code. Return ONLY the corrected code — no explanation, no markdown fences.\n\n${code}`
      const response = await axios.post(`${API_BASE}/ai/get-review`, { code: prompt })
      const fixed = typeof response.data === 'string' ? response.data : JSON.stringify(response.data)
      const cleaned = fixed.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '').trim()
      setCode(cleaned || code)
      showToast('Code fixed!')
    } catch {
      showToast('Fix failed. Try again.', 'error')
    }
    setLoading(false)
  }

  async function explainCode() {
    if (!code) return
    setLoading(true)
    try {
      const prompt = `Explain in plain English what this ${language} code does. Be concise and clear.\n\n${code}`
      const response = await axios.post(`${API_BASE}/ai/get-review`, { code: prompt })
      const explanation = typeof response.data === 'string' ? response.data : JSON.stringify(response.data)
      setReview({ summary: explanation, overallScore: null, hasCriticalIssues: false, scores: {}, criticalIssues: [], warnings: [], complianceStandards: [] })
    } catch {
      showToast('Explain failed. Try again.', 'error')
    }
    setLoading(false)
  }

  function copyReport() {
    if (!review) return
    const lines = []
    lines.push('═══════════════════════════════════════')
    lines.push('         AI CODE REVIEW REPORT         ')
    lines.push('═══════════════════════════════════════')
    if (review.overallScore != null) {
      lines.push(`\nOVERALL SCORE: ${review.overallScore}/100`)
      lines.push(`CRITICAL ISSUES: ${review.hasCriticalIssues ? 'Yes' : 'No'}`)
    }
    if (review.scores && Object.keys(review.scores).length > 0) {
      lines.push('\nSCORES:')
      const labels = { security: 'Security', bestPractices: 'Best Practices', maintainability: 'Maintainability', errorHandling: 'Error Handling', performance: 'Performance' }
      Object.entries(review.scores).forEach(([k, v]) => lines.push(`  ${(labels[k] || k).padEnd(20)} ${v}/100`))
    }
    if (review.summary) { lines.push('\nSUMMARY:'); lines.push(review.summary) }
    if (review.criticalIssues?.length > 0) {
      lines.push('\nCRITICAL ISSUES:')
      review.criticalIssues.forEach((issue, i) => { lines.push(`  ${i + 1}. ${issue.title}`); lines.push(`     ${issue.description}`) })
    }
    if (review.warnings?.length > 0) {
      lines.push('\nWARNINGS:')
      review.warnings.forEach((w, i) => lines.push(`  ${i + 1}. ${w.title}${w.line ? ` (Line ${w.line})` : ''}`))
    }
    if (review.securityAudit) {
      lines.push('\nSECURITY AUDIT:')
      const sa = review.securityAudit
      if (sa.owaspScore) lines.push(`  OWASP Score: ${sa.owaspScore}`)
      if (sa.injectionRisk) lines.push(`  Injection Risk: ${sa.injectionRisk}`)
      if (sa.authStrength) lines.push(`  Auth Strength: ${sa.authStrength}`)
      if (sa.secretExposure) lines.push(`  Secret Exposure: ${sa.secretExposure}`)
      if (sa.accessControl) lines.push(`  Access Control: ${sa.accessControl}`)
      if (sa.dataValidation) lines.push(`  Data Validation: ${sa.dataValidation}`)
    }
    if (review.complianceStandards?.length > 0) {
      lines.push('\nCOMPLIANCE:')
      review.complianceStandards.forEach(c => lines.push(`  ${c.passed ? '✓' : '✗'} ${c.name}`))
    }
    if (review.proTip) { lines.push('\nPRO TIP:'); lines.push(review.proTip) }
    if (review.suggestions?.length > 0) {
      lines.push('\nSUGGESTIONS:')
      review.suggestions.forEach((s, i) => lines.push(`  ${i + 1}. ${s}`))
    }
    lines.push('\n═══════════════════════════════════════')
    lines.push(`Generated: ${new Date().toLocaleString()}`)
    lines.push('═══════════════════════════════════════')
    navigator.clipboard.writeText(lines.join('\n'))
      .then(() => showToast('Report copied to clipboard!'))
      .catch(() => showToast('Failed to copy.', 'error'))
  }

  function downloadCode() {
    if (!code) return
    const extMap = { JavaScript: 'js', TypeScript: 'ts', Python: 'py', Java: 'java', 'C++': 'cpp', Go: 'go', Rust: 'rs' }
    const ext = extMap[language] || 'txt'
    const filename = `reviewed-code.${ext}`
    const blob = new Blob([code], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
    showToast(`Downloaded ${filename}`)
  }

  const iconMap = { shield: '🛡️', key: '🔑', alert: '⚠️', bug: '🐛', zap: '⚡' }

  const auditRiskColor = (val) => {
    if (!val) return '#9ca3af'
    const v = val.toLowerCase()
    if (v.includes('critical')) return '#ef4444'
    if (v.includes('high')) return '#f97316'
    if (v.includes('medium') || v.includes('flawed') || v.includes('poor') || v.includes('negligible')) return '#f59e0b'
    if (v.includes('low') || v.includes('good') || v.includes('strong')) return '#4ade80'
    return '#9ca3af'
  }

  return (
    <div className="app-root">
      {toast && (
        <div className={`toast ${toast.type}`}>
          <span className="toast-icon">{toast.type === 'success' ? '✓' : '✕'}</span>
          {toast.msg}
        </div>
      )}

      <nav className="navbar">
        <div className="nav-left">
          <span className="nav-logo"><span className="nav-logo-icon">&lt;/&gt;</span> Review My Code</span>
          <div className="nav-links">
            <a href="#" className="nav-link active">History</a>
            <a href="#" className="nav-link">Documentation</a>
            <a href="#" className="nav-link">Account</a>
          </div>
        </div>
        <div className="nav-right">
          <button className="nav-action-btn" onClick={copyReport} disabled={!review}>
            <span className="btn-icon">📋</span> Copy Report
          </button>
          <button className="nav-action-btn primary" onClick={downloadCode} disabled={!code}>
            <span className="btn-icon">⬇</span> Download Code
          </button>
          <button className="nav-icon-btn">⚙️</button>
        </div>
      </nav>

      <main className="main-layout">
        <div className="panel left-panel">
          <div className="panel-toolbar">
            <div className="lang-dropdown-wrap">
              <button className="lang-dropdown-btn" onClick={() => setLangOpen(v => !v)}>
                {language} <span className="chevron">▾</span>
              </button>
              {langOpen && (
                <div className="lang-dropdown-menu">
                  {LANGUAGES.map(l => (
                    <button key={l} className={`lang-option ${l === language ? 'active' : ''}`}
                      onClick={() => { setLanguage(l); setLangOpen(false) }}>{l}</button>
                  ))}
                </div>
              )}
            </div>
            <button className="analyze-btn" onClick={analyzeCode} disabled={loading}>
              <span className="btn-icon">✦</span> {loading ? 'Analyzing…' : 'Analyze Code'}
            </button>
          </div>

          <div className="editor-wrap">
            <Editor
              height="100%"
              language={monacoLang}
              value={code}
              onChange={(value) => setCode(value || '')}
              theme="vs-dark"
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: '"Fira Code", "Fira Mono", monospace',
                scrollBeyondLastLine: false,
                padding: { top: 12, bottom: 60 },
                lineNumbers: 'on',
              }}
            />
          </div>

          <div className="editor-footer">
            <button className="editor-action-btn" onClick={fixCode} disabled={loading}>🔧 Fix Code</button>
            <button className="editor-action-btn" onClick={explainCode} disabled={loading}>📖 Explain Code</button>
          </div>
        </div>

        <div className="panel right-panel">
          <div className="review-header">
            <div className="review-title">
              <span className="review-title-icon">🔍</span>
              <span>AI Review Results</span>
            </div>
            {review && (
              <span className={`issue-badge ${review.hasCriticalIssues ? 'critical' : 'clean'}`}>
                {review.hasCriticalIssues ? 'Critical Issues Found' : 'No Critical Issues'}
              </span>
            )}
          </div>

          <div className="review-body">
            {error && <div className="review-error">{error}</div>}

            {loading && (
              <div className="review-loading">
                <div className="spinner" />
                <span>Analyzing your code…</span>
              </div>
            )}

            {!review && !loading && !error && (
              <div className="review-empty">
                <div className="empty-icon">✦</div>
                <p>Click <strong>Analyze Code</strong> to get an AI-powered review of your code.</p>
              </div>
            )}

            {review && !loading && (
              <>
                {/* Overall Score */}
                {review.overallScore != null && (
                  <div className="score-section">
                    <div className="score-main">
                      <ScoreCircle score={review.overallScore} />
                      <div className="score-label">
                        <div className="score-title">Overall Score</div>
                        <div className="score-sub">Analysis complete based on rules.</div>
                      </div>
                    </div>
                    {review.scores && Object.keys(review.scores).length > 0 && (
                      <div className="score-grid">
                        {[['security','Security'],['bestPractices','Best Practices'],['maintainability','Maintainability'],['errorHandling','Error Handling']].map(([k, label]) =>
                          review.scores[k] !== undefined && (
                            <div key={k} className="score-item">
                              <div className="score-item-header">
                                <span className="score-item-label">{label}</span>
                                <span className="score-item-val">{review.scores[k]}/100</span>
                              </div>
                              <ScoreBar score={review.scores[k]} />
                            </div>
                          )
                        )}
                        {review.scores.performance !== undefined && (
                          <div className="score-item full-width">
                            <div className="score-item-header">
                              <span className="score-item-label">Performance</span>
                              <span className="score-item-val">{review.scores.performance}/100</span>
                            </div>
                            <ScoreBar score={review.scores.performance} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Summary */}
                {review.summary && (
                  <div className="summary-card">
                    <div className="card-header">
                      <span className="card-icon">📄</span>
                      <span className="card-title">Summary</span>
                      <span className="card-icon-right">✦</span>
                    </div>
                    <p className="summary-text">{review.summary}</p>
                  </div>
                )}

                {/* Critical Issues */}
                {review.criticalIssues?.length > 0 && (
                  <div className="issues-section">
                    <div className="section-label critical-label">
                      <span>⚠️</span><span>CRITICAL ISSUES</span>
                    </div>
                    {review.criticalIssues.map((issue, i) => (
                      <div key={i} className="issue-card critical-card">
                        <div className="issue-icon">{iconMap[issue.icon] || '🔴'}</div>
                        <div className="issue-content">
                          <div className="issue-title">{issue.title}</div>
                          <div className="issue-desc">{issue.description}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Warnings */}
                {review.warnings?.length > 0 && (
                  <div className="issues-section">
                    <div className="section-label warning-label">
                      <span>⚡</span><span>WARNINGS</span>
                    </div>
                    {review.warnings.map((w, i) => (
                      <div key={i} className="warning-row">
                        <span className="warning-title">{w.title}</span>
                        {w.line && <span className="line-badge">Line {w.line}</span>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Security Audit */}
                {review.securityAudit && (
                  <div className="issues-section">
                    <div className="section-label audit-label">
                      <span>🔒</span><span>SECURITY AUDIT</span>
                    </div>
                    {[
                      ['OWASP Score (Risk)', review.securityAudit.owaspScore],
                      ['Injection Risk', review.securityAudit.injectionRisk],
                      ['Authentication Strength', review.securityAudit.authStrength],
                      ['Secret Exposure Risk', review.securityAudit.secretExposure],
                      ['Access Control Effectiveness', review.securityAudit.accessControl],
                      ['Data Validation & Sanitization', review.securityAudit.dataValidation],
                    ].filter(([, v]) => v).map(([label, val], i) => (
                      <div key={i} className="audit-card">
                        <div className="audit-label-text">{label}</div>
                        <div className="audit-value" style={{ color: auditRiskColor(val) }}>{val}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Compliance Standards */}
                {review.complianceStandards?.length > 0 && (
                  <div className="issues-section">
                    <div className="section-label compliance-label">
                      <span>📋</span><span>COMPLIANCE STANDARDS</span>
                    </div>
                    <div className="compliance-list">
                      {review.complianceStandards.map((c, i) => (
                        <div key={i} className="compliance-row">
                          <span className={`compliance-icon ${c.passed ? 'pass' : 'fail'}`}>
                            {c.passed ? '✓' : '✗'}
                          </span>
                          <span className="compliance-name">{c.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pro Tip */}
                {review.proTip && (
                  <div className="pro-tip-card">
                    <div className="pro-tip-header">
                      <span>⭐</span>
                      <span className="pro-tip-title">PRO TIP</span>
                    </div>
                    <p className="pro-tip-text">{review.proTip}</p>
                  </div>
                )}

                {/* Suggestions */}
                {review.suggestions?.length > 0 && (
                  <div className="issues-section">
                    <div className="section-label suggestion-label">
                      <span>💡</span><span>SUGGESTIONS</span>
                    </div>
                    {review.suggestions.map((s, i) => (
                      <div key={i} className="suggestion-item">• {s}</div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}