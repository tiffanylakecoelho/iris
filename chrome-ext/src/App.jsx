import { useState, useEffect } from 'react'
import './App.css'

function App() {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const detectToS = async () => {
    setLoading(true)
    setError('')
    
    try {
      const response = await chrome.runtime.sendMessage({ action: 'detectToS' })
      
      if (response.success) {
        setResults(response.results)
      } else {
        setError(response.error || 'Failed to detect ToS elements')
      }
    } catch (err) {
      setError('Failed to communicate with content script')
    } finally {
      setLoading(false)
    }
  }

  const removeHighlights = async () => {
    try {
      await chrome.runtime.sendMessage({ action: 'removeHighlights' })
      setResults([])
    } catch (err) {
      setError('Failed to remove highlights')
    }
  }

  // Confidence scores removed

  const getTypeIcon = (type) => {
    switch (type) {
      case 'link': return '🔗'
      case 'checkbox': return '☑️'
      case 'text': return '📝'
      case 'form-element': return '📋'
      default: return '📄'
    }
  }

  return (
    <div className="popup-container">
      <div className="header">
        <h1>ToS Detector</h1>
        <p>Identify terms of service on signup pages</p>
      </div>

      <div className="controls">
        <button 
          onClick={detectToS} 
          disabled={loading}
          className="detect-btn"
        >
          {loading ? 'Detecting...' : 'Detect ToS Elements'}
        </button>
        
        {results.length > 0 && (
          <button 
            onClick={removeHighlights}
            className="clear-btn"
          >
            Clear Highlights
          </button>
        )}
      </div>

      {error && (
        <div className="error">
          {error}
        </div>
      )}

      {results.length > 0 && (
        <div className="results">
          <h3>Found {results.length} ToS Element(s)</h3>
          <div className="results-list">
            {results.map((result, index) => (
              <div key={index} className="result-item">
                <div className="result-header">
                  <span className="type-icon">{getTypeIcon(result.type)}</span>
                  <span className="type-label">{result.type}</span>
                </div>
                
                <div className="result-content">
                  <div className="result-text">
                    {result.text.length > 100 
                      ? `${result.text.substring(0, 100)}...` 
                      : result.text
                    }
                  </div>
                  
                  {result.href && (
                    <div className="result-link">
                      <a href={result.href} target="_blank" rel="noopener noreferrer">
                        {result.href}
                      </a>
                    </div>
                  )}
                  
                  <div className="result-meta">
                    <span className="tag">{result.tagName}</span>
                    {result.className && (
                      <span className="class">{result.className}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {results.length === 0 && !loading && !error && (
        <div className="empty-state">
          <p>ToS Detector will automatically detect relevant pages and ask if you want to analyze terms of service, privacy policies, or user agreements.</p>
          <p>Click "Detect ToS Elements" to manually scan the current page.</p>
        </div>
      )}
    </div>
  )
}

export default App
