import { useState, useEffect } from 'react'
import './App.css'

// Page states
const PAGE_STATES = {
  NOTHING_TO_SHOW: 'nothing_to_show',
  ANALYSIS_PROMPT: 'analysis_prompt', 
  LOADING_ANALYSIS: 'loading_analysis',
  ANALYSIS_RESULTS: 'analysis_results',
  ERROR_ANALYSIS: 'error_analysis'
}

function App() {
  // Main page state
  const [currentPage, setCurrentPage] = useState(PAGE_STATES.NOTHING_TO_SHOW)
  
  // Analysis state
  const [analysisState, setAnalysisState] = useState({
    isAnalyzing: false,
    documents: [],
    currentAnalysisId: null
  })
  
  // UI state
  const [activeTab, setActiveTab] = useState(0)
  const [progressMessage, setProgressMessage] = useState('')
  const [error, setError] = useState('')
  const [showErrorDetails, setShowErrorDetails] = useState(false)
  const [pageRelevance, setPageRelevance] = useState(null)

  // Initialize page state based on current analysis state
  const initializePageState = async () => {
    try {
      // Check if we have existing analysis results
      const response = await chrome.runtime.sendMessage({ action: 'getPersistentAnalysisState' })
      
      if (response.success && response.analysisState) {
        const state = response.analysisState
        
        if (state.documents && state.documents.length > 0) {
          setAnalysisState(state)
          
          // Determine page based on analysis state
          if (state.isAnalyzing) {
            setCurrentPage(PAGE_STATES.LOADING_ANALYSIS)
          } else if (state.documents.some(doc => doc.status === 'completed')) {
            setCurrentPage(PAGE_STATES.ANALYSIS_RESULTS)
          } else if (state.documents.some(doc => doc.status === 'error')) {
            setCurrentPage(PAGE_STATES.ERROR_ANALYSIS)
          } else {
            setCurrentPage(PAGE_STATES.ANALYSIS_PROMPT)
          }
          return
        }
      }
      
      // No existing analysis, check page relevance
      const relevanceResponse = await chrome.runtime.sendMessage({ action: 'checkPageRelevance' })
      if (relevanceResponse.success) {
        setPageRelevance(relevanceResponse.isRelevant)
        if (relevanceResponse.isRelevant) {
          setCurrentPage(PAGE_STATES.ANALYSIS_PROMPT)
        } else {
          setCurrentPage(PAGE_STATES.NOTHING_TO_SHOW)
        }
      } else {
        setCurrentPage(PAGE_STATES.NOTHING_TO_SHOW)
      }
    } catch (error) {
      console.error('Error initializing page state:', error)
      setCurrentPage(PAGE_STATES.NOTHING_TO_SHOW)
    }
  }

  // Start analysis when user accepts
  const startAnalysis = async () => {
    try {
      setCurrentPage(PAGE_STATES.LOADING_ANALYSIS)
      setError('')
      
      const response = await chrome.runtime.sendMessage({ 
        action: 'startFullAnalysis',
        currentUrl: window.location.href,
        detectedElements: []
      })
      
      if (!response.success) {
        setError(response.error || 'Failed to start analysis')
        setCurrentPage(PAGE_STATES.ERROR_ANALYSIS)
      }
    } catch (err) {
      setError('Failed to start analysis')
      setCurrentPage(PAGE_STATES.ERROR_ANALYSIS)
    }
  }

  // Clear analysis and reset state
  const clearAnalysis = async () => {
    try {
      await chrome.runtime.sendMessage({ action: 'clearPersistentAnalysisState' })
      setAnalysisState({
        isAnalyzing: false,
        documents: [],
        currentAnalysisId: null
      })
      setError('')
      setProgressMessage('')
      setShowErrorDetails(false)
      
      // Check page relevance again
      const relevanceResponse = await chrome.runtime.sendMessage({ action: 'checkPageRelevance' })
      if (relevanceResponse.success && relevanceResponse.isRelevant) {
        setCurrentPage(PAGE_STATES.ANALYSIS_PROMPT)
      } else {
        setCurrentPage(PAGE_STATES.NOTHING_TO_SHOW)
      }
    } catch (err) {
      setError('Failed to clear analysis')
    }
  }

  // Listen for analysis results from background script
  useEffect(() => {
    const handleMessage = (message) => {
      console.log('Popup received message:', message)
      
      if (message.action === 'analysisStarted') {
        console.log('Analysis started')
        setAnalysisState(prev => ({
          ...prev,
          isAnalyzing: true,
          currentAnalysisId: message.analysisId,
          documents: []
        }))
        setCurrentPage(PAGE_STATES.LOADING_ANALYSIS)
        setError('')
      } else if (message.action === 'documentsIdentified') {
        console.log('Documents identified:', message.documents)
        setAnalysisState(prev => ({
          ...prev,
          documents: message.documents
        }))
      } else if (message.action === 'documentAnalysisComplete') {
        console.log('Document analysis complete:', message.docId, message.result)
        setAnalysisState(prev => {
          const newState = {
            ...prev,
            documents: prev.documents.map(doc => 
              doc.id === message.docId 
                ? { 
                    ...doc, 
                    status: 'completed', 
                    result: message.result,
                    docType: (message.result.analysis || message.result).document_type || doc.docType
                  }
                : doc
            )
          }
          console.log('Updated analysis state:', newState)
          return newState
        })
      } else if (message.action === 'documentAnalysisError') {
        console.log('Document analysis error:', message.docId, message.error)
        setAnalysisState(prev => ({
          ...prev,
          documents: prev.documents.map(doc => 
            doc.id === message.docId 
              ? { ...doc, status: 'error', error: message.error }
              : doc
          )
        }))
      } else if (message.action === 'analysisProgress') {
        console.log('Analysis progress:', message.progress)
        setProgressMessage(message.progress)
      } else if (message.action === 'analysisComplete') {
        console.log('Analysis complete')
        setAnalysisState(prev => ({
          ...prev,
          isAnalyzing: false,
          documents: message.documents || prev.documents
        }))
        
        // Check if we have any completed documents
        const hasCompleted = (message.documents || analysisState.documents).some(doc => doc.status === 'completed')
        const hasErrors = (message.documents || analysisState.documents).some(doc => doc.status === 'error')
        
        if (hasCompleted) {
          setCurrentPage(PAGE_STATES.ANALYSIS_RESULTS)
        } else if (hasErrors) {
          setCurrentPage(PAGE_STATES.ERROR_ANALYSIS)
        } else {
          setCurrentPage(PAGE_STATES.ANALYSIS_PROMPT)
        }
      } else if (message.action === 'analysisError') {
        console.log('Analysis error:', message.error)
        setError('Analysis failed: ' + message.error)
        setCurrentPage(PAGE_STATES.ERROR_ANALYSIS)
        setAnalysisState(prev => ({
          ...prev,
          isAnalyzing: false
        }))
      }
    }

    chrome.runtime.onMessage.addListener(handleMessage)
    
    // Initialize page state when popup opens
    initializePageState()
    
    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage)
    }
  }, [])

  // Render different pages based on current state
  const renderPage = () => {
    switch (currentPage) {
      case PAGE_STATES.NOTHING_TO_SHOW:
        return renderNothingToShowPage()
      case PAGE_STATES.ANALYSIS_PROMPT:
        return renderAnalysisPromptPage()
      case PAGE_STATES.LOADING_ANALYSIS:
        return renderLoadingAnalysisPage()
      case PAGE_STATES.ANALYSIS_RESULTS:
        return renderAnalysisResultsPage()
      case PAGE_STATES.ERROR_ANALYSIS:
        return renderErrorAnalysisPage()
      default:
        return renderNothingToShowPage()
    }
  }

  // Page 1: Nothing to show
  const renderNothingToShowPage = () => (
    <div className="page-container">
      <div className="empty-state">
        <div className="empty-icon">📄</div>
        <h3>No Terms Detected</h3>
        <p>This page doesn't appear to contain terms of service, privacy policy, or user agreement content.</p>
        <p className="sub-text">ToS Detector will automatically prompt you when relevant content is found.</p>
      </div>
    </div>
  )

  // Page 2: Analysis prompt
  const renderAnalysisPromptPage = () => (
    <div className="page-container">
      <div className="prompt-state">
        <div className="prompt-icon">🔍</div>
        <h3>Terms & Policies Detected</h3>
        <p>This page appears to contain terms of service, privacy policy, or user agreement content.</p>
        <p className="sub-text">Would you like me to analyze the terms and policies on this website?</p>
        
        <div className="prompt-actions">
          <button 
            className="btn btn-primary"
            onClick={startAnalysis}
          >
            Yes, Analyze
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => setCurrentPage(PAGE_STATES.NOTHING_TO_SHOW)}
          >
            No, Thanks
          </button>
        </div>
      </div>
    </div>
  )

  // Page 3: Loading analysis
  const renderLoadingAnalysisPage = () => (
    <div className="page-container">
      <div className="loading-state">
        <div className="loading-spinner"></div>
        <h3>Analyzing Terms & Policies</h3>
        <p>{progressMessage || 'Processing documents...'}</p>
        <p className="sub-text">This may take a few moments while we analyze the content.</p>
      </div>
    </div>
  )

  // Page 4: Analysis results
  const renderAnalysisResultsPage = () => (
    <div className="page-container">
      <div className="results-header">
        <h3>Analysis Results</h3>
        <button 
          className="btn btn-secondary btn-small"
          onClick={clearAnalysis}
        >
          New Analysis
        </button>
      </div>
      
      {renderTabs()}
    </div>
  )

  // Page 5: Error analysis
  const renderErrorAnalysisPage = () => (
    <div className="page-container">
      <div className="error-state">
        <div className="error-icon">⚠️</div>
        <h3>Analysis Error</h3>
        <p>There was a problem analyzing the terms and policies on this website.</p>
        
        {error && (
          <div className="error-message">
            <p>{error}</p>
            
            {showErrorDetails && (
              <div className="error-details">
                <pre>{error}</pre>
              </div>
            )}
            
            <button 
              className="btn btn-link"
              onClick={() => setShowErrorDetails(!showErrorDetails)}
            >
              {showErrorDetails ? 'Hide' : 'Show'} Details
            </button>
          </div>
        )}
        
        <div className="error-actions">
          <button 
            className="btn btn-primary"
            onClick={startAnalysis}
          >
            Try Again
          </button>
          <button 
            className="btn btn-secondary"
            onClick={clearAnalysis}
          >
            Start Over
          </button>
        </div>
      </div>
    </div>
  )

  const renderDocumentResult = (result) => {
    console.log('renderDocumentResult called with:', result)
    console.log('Result type:', typeof result)
    console.log('Result keys:', Object.keys(result || {}))
    
    if (!result) {
      console.log('No result provided')
      return null
    }

    // Handle nested analysis structure
    const analysisData = result.analysis || result;
    console.log('Analysis data:', analysisData)
    console.log('Analysis data keys:', Object.keys(analysisData || {}))
    
    const { site, document_type, bullet_points, highlights } = analysisData
    console.log('Extracted fields:', { site, document_type, bullet_points, highlights })
    console.log('Highlights type:', typeof highlights)
    console.log('Highlights keys:', Object.keys(highlights || {}))

    return (
      <div className="analysis-result">
        <div className="analysis-header">
          <h2>Analysis Results for {site || 'Unknown Site'}</h2>
          <p className="document-type">Document Type: {document_type || 'Unknown'}</p>
        </div>

        <div className="analysis-section">
          <h3>Key Takeaways</h3>
          <ul className="bullet-points">
            {(bullet_points || []).map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        </div>

        {highlights ? (
          <>
            {highlights.top_takeaways && highlights.top_takeaways.length > 0 && (
              <div className="analysis-section">
                <h3>Top Takeaways</h3>
                <div className="top-takeaways">
                  {highlights.top_takeaways.map((takeaway, index) => (
                    <div key={index} className="takeaway-item">
                      <p><strong>{takeaway.statement}</strong></p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(() => {
              const dataPractices = highlights.data_practices;
              const items = [];
              
              if (dataPractices?.data_collected?.length > 0) {
                items.push(dataPractices.data_collected.join(', '));
              }
              if (dataPractices?.data_shared_with?.length > 0) {
                items.push(dataPractices.data_shared_with.join(', '));
              }
              if (dataPractices?.data_sold_or_shared_for_ads && dataPractices.data_sold_or_shared_for_ads !== 'unclear') {
                items.push(dataPractices.data_sold_or_shared_for_ads);
              }
              if (dataPractices?.retention_policy && dataPractices.retention_policy !== 'unclear') {
                items.push(dataPractices.retention_policy);
              }
              if (dataPractices?.user_controls?.length > 0) {
                items.push(dataPractices.user_controls.join(', '));
              }
              
              return items.length > 0 ? (
                <div className="analysis-section">
                  <h3>Data Practices</h3>
                  <ul className="bullet-points">
                    {items.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}

            {(() => {
              const tracking = highlights.tracking;
              const items = [];
              
              if (tracking?.cookies && tracking.cookies !== 'unclear') {
                items.push(`Cookies: ${tracking.cookies}`);
              }
              if (tracking?.device_ids && tracking.device_ids !== 'unclear') {
                items.push(`Device IDs: ${tracking.device_ids}`);
              }
              if (tracking?.cross_site_tracking && tracking.cross_site_tracking !== 'unclear') {
                items.push(`Cross-Site Tracking: ${tracking.cross_site_tracking}`);
              }
              if (tracking?.analytics_sdks?.length > 0) {
                items.push(`Analytics SDKs: ${tracking.analytics_sdks.join(', ')}`);
              }
              
              return items.length > 0 ? (
                <div className="analysis-section">
                  <h3>Tracking & Analytics</h3>
                  <ul className="bullet-points">
                    {items.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}

            {(() => {
              const fees = highlights.fees_and_auto_renewal;
              const items = [];
              
              if (fees?.fees_or_charges && fees.fees_or_charges !== 'unclear') {
                items.push(`Fees/Charges: ${fees.fees_or_charges}`);
              }
              if (fees?.auto_renewal && fees.auto_renewal !== 'unclear') {
                items.push(`Auto-Renewal: ${fees.auto_renewal}`);
              }
              if (fees?.cancellation_process && fees.cancellation_process !== 'unclear') {
                items.push(`Cancellation Process: ${fees.cancellation_process}`);
              }
              if (fees?.refund_policy && fees.refund_policy !== 'unclear') {
                items.push(`Refund Policy: ${fees.refund_policy}`);
              }
              
              return items.length > 0 ? (
                <div className="analysis-section">
                  <h3>Fees & Auto-Renewal</h3>
                  <ul className="bullet-points">
                    {items.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}

            {(() => {
              const userRights = highlights.user_rights;
              const items = [];
              
              if (userRights?.age_requirement && userRights.age_requirement !== 'unclear') {
                items.push(`Age Requirement: ${userRights.age_requirement}`);
              }
              if (userRights?.account_termination && userRights.account_termination !== 'unclear') {
                items.push(`Account Termination: ${userRights.account_termination}`);
              }
              if (userRights?.content_license_user_grants && userRights.content_license_user_grants !== 'unclear') {
                items.push(`Content License User Grants: ${userRights.content_license_user_grants}`);
              }
              if (userRights?.governing_law_jurisdiction && userRights.governing_law_jurisdiction !== 'unclear') {
                items.push(`Governing Law: ${userRights.governing_law_jurisdiction}`);
              }
              if (userRights?.arbitration_or_waivers && userRights.arbitration_or_waivers !== 'unclear' && userRights.arbitration_or_waivers !== 'none') {
                items.push(`Arbitration or Waivers: ${userRights.arbitration_or_waivers}`);
              }
              if (userRights?.class_action_waiver && userRights.class_action_waiver !== 'unclear') {
                items.push(`Class Action Waiver: ${userRights.class_action_waiver}`);
              }
              if (userRights?.jury_trial_waiver && userRights.jury_trial_waiver !== 'unclear') {
                items.push(`Jury Trial Waiver: ${userRights.jury_trial_waiver}`);
              }
              if (userRights?.portability_access_deletion_rights && userRights.portability_access_deletion_rights !== 'unclear') {
                items.push(`Data Portability/Access/Deletion Rights: ${userRights.portability_access_deletion_rights}`);
              }
              
              return items.length > 0 ? (
                <div className="analysis-section">
                  <h3>User Rights</h3>
                  <ul className="bullet-points">
                    {items.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}

            {(() => {
              const security = highlights.security_and_breaches;
              const items = [];
              
              if (security?.security_measures && security.security_measures !== 'unclear') {
                items.push(`Security Measures: ${security.security_measures}`);
              }
              if (security?.breach_notification_policy && security.breach_notification_policy !== 'unclear') {
                items.push(`Breach Notification Policy: ${security.breach_notification_policy}`);
              }
              
              return items.length > 0 ? (
                <div className="analysis-section">
                  <h3>Security & Breaches</h3>
                  <ul className="bullet-points">
                    {items.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}

            {highlights.risky_clauses && highlights.risky_clauses.length > 0 && (
              <div className="analysis-section">
                <h3>Risky Clauses</h3>
                <ul className="bullet-points">
                  {(highlights.risky_clauses || []).map((clause, index) => (
                    <li key={index}>
                      <strong>{clause.issue || 'Unknown Issue'}</strong>: {clause.why_it_matters || 'Unclear'}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {highlights.open_questions && highlights.open_questions.length > 0 && (
              <div className="analysis-section">
                <h3>Open Questions</h3>
                <ul className="bullet-points">
                  {highlights.open_questions.map((question, index) => (
                    <li key={index}>{question}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="analysis-section">
            <h3>No highlights data available</h3>
            <p>Highlights object is missing or null</p>
          </div>
        )}

      </div>
    )
  }

  const renderDocumentStatus = (doc) => {
    console.log('Rendering document status for:', doc)
    switch (doc.status) {
      case 'pending':
        return (
          <div className="document-status pending">
            <div className="status-icon">Waiting</div>
            <p>Waiting to analyze...</p>
          </div>
        )
      case 'processing':
        return (
          <div className="document-status processing">
            <div className="status-icon">
              <div className="spinner"></div>
            </div>
            <p>Analyzing document...</p>
          </div>
        )
      case 'completed':
        console.log('Rendering completed document result:', doc.result)
        console.log('Document status:', doc.status)
        console.log('Document has result:', !!doc.result)
        if (doc.result) {
          console.log('Result structure:', {
            hasAnalysis: !!doc.result.analysis,
            hasHighlights: !!doc.result.highlights,
            hasBulletPoints: !!doc.result.bullet_points,
            resultKeys: Object.keys(doc.result)
          })
        }
        return renderDocumentResult(doc.result)
      case 'error':
        return (
          <div className="document-status error">
            <div className="status-icon">Error</div>
            <p>Analysis failed: {doc.error}</p>
          </div>
        )
      default:
        return null
    }
  }

  const renderTabs = () => {
    console.log('Rendering tabs, documents:', analysisState.documents)
    console.log('showAnalysis:', showAnalysis)
    console.log('activeTab:', activeTab)
    
    if (analysisState.documents.length === 0) {
      console.log('No documents to render')
      return null
    }

    return (
      <div className="tabs-container">
        <div className="tabs-header">
          {analysisState.documents.map((doc, index) => (
                    <button
                      key={doc.id}
                      className={`tab-button ${activeTab === index ? 'active' : ''} ${doc.status}`}
                      onClick={() => setActiveTab(index)}
                    >
                      <span className="tab-icon">
                        {doc.status === 'pending' && 'P'}
                        {doc.status === 'processing' && 'A'}
                        {doc.status === 'completed' && 'C'}
                        {doc.status === 'error' && 'E'}
                      </span>
                      <span className="tab-title">{doc.docType}</span>
                    </button>
          ))}
        </div>
        
        <div className="tab-content">
          {analysisState.documents[activeTab] && renderDocumentStatus(analysisState.documents[activeTab])}
        </div>
      </div>
    )
  }

  return (
    <div className="popup-container">
      <div className="header">
        <h1>ToS Detector</h1>
        <p>Identify terms of service on signup pages</p>
      </div>

      {renderPage()}
    </div>
  )
}

export default App
