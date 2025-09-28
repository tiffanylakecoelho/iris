// Background script for ToS Detector extension

// Track analysis state
let analysisState = {
  isAnalyzing: false,
  documents: [],
  currentAnalysisId: null
};

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
  console.log('Extension icon clicked on tab:', tab.id);
  console.log('Tab URL:', tab.url);
  
  // Check page relevance and show appropriate popup
  chrome.tabs.sendMessage(tab.id, { action: 'checkPageRelevance' }, (response) => {
    if (response && response.success) {
      if (response.isRelevant) {
        // Show analysis prompt popup
        chrome.tabs.sendMessage(tab.id, { action: 'showAnalysisPrompt' });
      } else {
        // Show nothing to show popup
        chrome.tabs.sendMessage(tab.id, { action: 'showNothingToShow' });
      }
    }
  });
});

// Add checkPageRelevance action to message handler

// Store analysis state persistently
function saveAnalysisState() {
  chrome.storage.local.set({
    'persistentAnalysisState': analysisState,
    'persistentAnalysisTimestamp': Date.now()
  });
}

// Load analysis state from storage
function loadAnalysisState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['persistentAnalysisState', 'persistentAnalysisTimestamp'], (result) => {
      if (result.persistentAnalysisState && result.persistentAnalysisTimestamp) {
        // Check if the stored state is recent (within 24 hours)
        const now = Date.now();
        const storedTime = result.persistentAnalysisTimestamp;
        const hoursDiff = (now - storedTime) / (1000 * 60 * 60);
        
        if (hoursDiff < 24) {
          analysisState = result.persistentAnalysisState;
          console.log('Loaded persistent analysis state:', analysisState);
        } else {
          console.log('Stored analysis state is too old, clearing...');
          chrome.storage.local.remove(['persistentAnalysisState', 'persistentAnalysisTimestamp']);
        }
      }
      resolve(analysisState);
    });
  });
}

// Request queue and throttling
let requestQueue = [];
let isProcessingQueue = false;
let processedUrls = new Set(); // Track processed URLs to prevent duplicates
let completedDocuments = 0;
let totalDocuments = 0;

// Helper function to add delay
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Helper function to safely send messages to popup
function safeSendToPopup(message) {
  try {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        console.log('Popup not open, storing message for later:', chrome.runtime.lastError.message);
        // Store the message for when popup opens
        const key = `storedMessage_${Date.now()}`;
        chrome.storage.local.set({ 
          [key]: {
            message: message,
            timestamp: Date.now()
          }
        });
      }
    });
  } catch (error) {
    console.log('Popup not open, storing message for later:', error.message);
    // Store the message for when popup opens
    const key = `storedMessage_${Date.now()}`;
    chrome.storage.local.set({ 
      [key]: {
        message: message,
        timestamp: Date.now()
      }
    });
  }
}

// Helper function to safely send messages to content script
function safeSendToContentScript(tabId, message) {
  try {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        console.log('Content script not available, skipping message:', chrome.runtime.lastError.message);
      }
    });
  } catch (error) {
    console.log('Content script not available, skipping message:', error.message);
  }
}

// Request queue management
async function queueRequest(data, docId) {
  return new Promise((resolve, reject) => {
    requestQueue.push({ data, docId, resolve, reject });
    processQueue();
  });
}

async function processQueue() {
  if (isProcessingQueue || requestQueue.length === 0) return;
  
  isProcessingQueue = true;
  
  while (requestQueue.length > 0) {
    const { data, docId, resolve, reject } = requestQueue.shift();
    
    try {
      const result = await sendToBackendWithRetry(data, docId);
      resolve(result);
    } catch (error) {
      reject(error);
    }
    
    // Wait between requests to prevent overload
    if (requestQueue.length > 0) {
      await delay(3000); // 3 second delay between requests
    }
  }
  
  isProcessingQueue = false;
}

// Send to backend with retry logic
async function sendToBackendWithRetry(data, docId, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const backendUrl = 'http://jointheia.tech:3000/api/policy/summarize';
      
      console.log('=== SENDING TO BACKEND ===');
      console.log(`Attempt ${attempt}/${maxRetries}`);
      console.log('Backend URL:', backendUrl);
      console.log('Data being sent:', JSON.stringify(data, null, 2));
      console.log('Data keys:', Object.keys(data));
      if (data.site) console.log('Site:', data.site);
      if (data.urls) console.log('URLs:', data.urls);
      if (data.docTypeHint) console.log('Doc type hint:', data.docTypeHint);
      if (data.text) console.log('Text length:', data.text.length);
      console.log('Request headers:', {
        'Content-Type': 'application/json'
      });
      console.log('=== END SENDING TO BACKEND ===');
      
      const response = await fetch(backendUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data)
      });
      
      console.log('=== BACKEND RESPONSE STATUS ===');
      console.log('Response status:', response.status);
      console.log('Response status text:', response.statusText);
      console.log('Response headers:', Object.fromEntries(response.headers.entries()));
      console.log('=== END BACKEND RESPONSE STATUS ===');
      
      if (response.ok) {
        console.log('Successfully sent data to backend');
        const result = await response.json();
        console.log('=== BACKEND RESPONSE ===');
        console.log('Full response object:', JSON.stringify(result, null, 2));
        console.log('Response type:', typeof result);
        console.log('Response keys:', Object.keys(result));
        
        // Check for nested analysis structure
        const analysisData = result.analysis || result;
        console.log('Analysis data keys:', Object.keys(analysisData));
        
        if (analysisData.document_type) {
          console.log('Document type from backend:', analysisData.document_type);
        }
        if (analysisData.site) {
          console.log('Site from backend:', analysisData.site);
        }
        if (analysisData.bullet_points) {
          console.log('Bullet points count:', analysisData.bullet_points.length);
        }
        if (analysisData.highlights) {
          console.log('Highlights keys:', Object.keys(analysisData.highlights));
        }
        console.log('=== END BACKEND RESPONSE ===');
        
                // Update document status to completed
                const docIndex = analysisState.documents.findIndex(doc => doc.id === docId);
                if (docIndex !== -1) {
                  console.log('Updating document at index:', docIndex);
                  console.log('Document before update:', analysisState.documents[docIndex]);
                  
                  analysisState.documents[docIndex].status = 'completed';
                  analysisState.documents[docIndex].result = analysisData;
                  
                  // Update document type from backend response
                  if (analysisData.document_type) {
                    console.log('Setting document type to:', analysisData.document_type);
                    analysisState.documents[docIndex].docType = analysisData.document_type;
                  } else {
                    console.log('No document_type in backend response, keeping original:', analysisState.documents[docIndex].docType);
                  }
                  
                  console.log('Document after update:', analysisState.documents[docIndex]);
                  
                  // Save analysis state
                  saveAnalysisState();
                } else {
                  console.log('Document not found for docId:', docId);
                }
        
        // Update progress
        safeSendToPopup({
          action: 'analysisProgress',
          docId: docId,
          progress: `${completedDocuments}/${totalDocuments} documents analyzed`
        });
        
        // Update document counter in content script
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            safeSendToContentScript(tabs[0].id, {
              action: 'updateDocumentCounter',
              analyzed: completedDocuments,
              total: totalDocuments
            });
          }
        });
        
                // Send the analysis result to the popup (if it's open)
                safeSendToPopup({
                  action: 'documentAnalysisComplete',
                  docId: docId,
                  result: analysisData,
                  updatedDocument: analysisState.documents[docIndex]
                });

                // Send analysis results to content script to display in popup
                chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                  if (tabs[0]) {
                    safeSendToContentScript(tabs[0].id, {
                      action: 'showAnalysisResults',
                      results: analysisData
                    });
                  }
                });

        // Notify content script of document completion
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            safeSendToContentScript(tabs[0].id, {
              action: 'documentAnalysisComplete',
              docId: docId,
              result: analysisData,
              updatedDocument: analysisState.documents[docIndex]
            });
          }
        });
        
        return analysisData;
      } else if (response.status === 503) {
        // Service overloaded, wait and retry
        const waitTime = Math.pow(2, attempt) * 1000; // Exponential backoff
        console.log(`Service overloaded, waiting ${waitTime}ms before retry ${attempt}/${maxRetries}`);
        await delay(waitTime);
        continue;
      } else {
        const errorText = await response.text();
        console.log('=== BACKEND ERROR RESPONSE ===');
        console.error('Failed to send data to backend:', response.status, errorText);
        console.log('Error response text:', errorText);
        console.log('=== END BACKEND ERROR RESPONSE ===');
        
        // Parse error message for better user feedback
        let userFriendlyError = 'Analysis failed';
        try {
          const errorData = JSON.parse(errorText);
          if (errorData.message && errorData.message.includes('overloaded')) {
            userFriendlyError = 'Analysis service is temporarily overloaded. Please try again in a few minutes.';
          } else if (errorData.message) {
            userFriendlyError = `Analysis failed: ${errorData.message}`;
          }
        } catch (e) {
          userFriendlyError = `Analysis failed: ${errorText}`;
        }
        
                // Update document status to error
                const docIndex = analysisState.documents.findIndex(doc => doc.id === docId);
                if (docIndex !== -1) {
                  analysisState.documents[docIndex].status = 'error';
                  analysisState.documents[docIndex].error = userFriendlyError;
                  
                  // Save analysis state
                  saveAnalysisState();
                }
        
        // Send error to popup (if it's open)
        safeSendToPopup({
          action: 'documentAnalysisError',
          docId: docId,
          error: userFriendlyError
        });
        
        throw new Error(userFriendlyError);
      }
    } catch (error) {
      if (attempt === maxRetries) {
        console.error('Error sending to backend after all retries:', error);
        
                // Update document status to error
                const docIndex = analysisState.documents.findIndex(doc => doc.id === docId);
                if (docIndex !== -1) {
                  analysisState.documents[docIndex].status = 'error';
                  analysisState.documents[docIndex].error = `Network error: ${error.message}`;
                  
                  // Save analysis state
                  saveAnalysisState();
                }
        
        // Send error to popup (if it's open)
        safeSendToPopup({
          action: 'documentAnalysisError',
          docId: docId,
          error: `Network error: ${error.message}`
        });
        
        throw error;
      }
      
      // Wait before retry
      await delay(1000 * attempt);
    }
  }
}

// Listen for messages from popup and content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background script received message:', request);
  
  if (request.action === 'detectToS') {
    // Get the active tab
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        console.log('Sending message to tab:', tabs[0].id, tabs[0].url);
        
        // Send message to content script
        chrome.tabs.sendMessage(tabs[0].id, { action: 'detectToS' }, (response) => {
          if (chrome.runtime.lastError) {
            console.error('Background script error:', chrome.runtime.lastError);
            sendResponse({ 
              success: false, 
              error: `Content script not loaded: ${chrome.runtime.lastError.message}` 
            });
          } else {
            console.log('Background script received response:', response);
            sendResponse(response);
          }
        });
      } else {
        sendResponse({ 
          success: false, 
          error: 'No active tab found' 
        });
      }
    });
    return true; // Keep message channel open for async response
  }

  if (request.action === 'showAnalysisResults') {
    // Send analysis results to content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        safeSendToContentScript(tabs[0].id, {
          action: 'showAnalysisResults',
          results: request.results
        });
      }
    });
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'getDetectedDocuments') {
    // Get detected documents from content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'getDetectedDocuments' }, (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ success: false, error: chrome.runtime.lastError.message });
          } else {
            sendResponse(response);
          }
        });
      } else {
        sendResponse({ success: false, error: 'No active tab found' });
      }
    });
    return true; // Keep message channel open for async response
  }

  if (request.action === 'startFullAnalysis') {
    // Start full ToS analysis
    startFullToSAnalysis(request.currentUrl, request.detectedElements, request.selectedDocuments)
      .then(result => {
        sendResponse({ success: true, result });
      })
      .catch(error => {
        console.error('Full analysis error:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true; // Keep message channel open for async response
  }

  if (request.action === 'getPersistentAnalysisState') {
    // Return the current analysis state
    sendResponse({ success: true, analysisState: analysisState });
    return true;
  }

  if (request.action === 'clearPersistentAnalysisState') {
    // Clear the persistent analysis state
    analysisState = {
      isAnalyzing: false,
      documents: [],
      currentAnalysisId: null
    };
    chrome.storage.local.remove(['persistentAnalysisState', 'persistentAnalysisTimestamp']);
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'getAnalysisState') {
    sendResponse({ success: true, state: analysisState });
    return true;
  }

  if (request.action === 'checkPageRelevance') {
    // Get the active tab
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        // Send message to content script
        chrome.tabs.sendMessage(tabs[0].id, { action: 'checkPageRelevance' }, (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ 
              success: false, 
              error: 'Content script not loaded or page not accessible' 
            });
          } else {
            sendResponse(response);
          }
        });
      } else {
        sendResponse({ 
          success: false, 
          error: 'No active tab found' 
        });
      }
    });
    return true; // Keep message channel open for async response
  }
  
  if (request.action === 'removeHighlights') {
    // Get the active tab
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        // Send message to content script
        chrome.tabs.sendMessage(tabs[0].id, { action: 'removeHighlights' }, (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ 
              success: false, 
              error: 'Content script not loaded or page not accessible' 
            });
          } else {
            sendResponse(response);
          }
        });
      } else {
        sendResponse({ 
          success: false, 
          error: 'No active tab found' 
        });
      }
    });
    return true; // Keep message channel open for async response
  }
});

// Full ToS analysis function
async function startFullToSAnalysis(currentUrl, detectedElements, selectedDocuments = []) {
  try {
    console.log('Starting full ToS analysis for:', currentUrl);
    
    // Initialize analysis state
    const analysisId = Date.now().toString();
    analysisState = {
      isAnalyzing: true,
      documents: [],
      currentAnalysisId: analysisId
    };
    
    // Save analysis state
    saveAnalysisState();
    
    // Reset progress counters
    completedDocuments = 0;
    totalDocuments = 0;
    
    // Notify popup that analysis has started
    safeSendToPopup({
      action: 'analysisStarted',
      analysisId: analysisId
    });
    
    // Extract site name from URL
    const siteName = extractSiteName(currentUrl);
    
    // Use selected documents if provided, otherwise find ToS links
    let tosLinks = [];
    
    if (selectedDocuments && selectedDocuments.length > 0) {
      // Use the selected documents
      tosLinks = selectedDocuments.filter(doc => doc.startsWith('http'));
    } else {
      // Find ToS links from detected elements
      tosLinks = detectedElements
        .filter(el => el.type === 'link' && el.href)
        .map(el => el.href)
        .filter(href => isToSLink(href));
      
      // If no ToS links found, try to find them on the page
      if (tosLinks.length === 0) {
        const additionalLinks = await findToSLinksOnPage(currentUrl);
        tosLinks.push(...additionalLinks);
      }
    }
    
    // Filter out duplicate URLs
    const uniqueLinks = [...new Set(tosLinks)];
    console.log(`Found ${tosLinks.length} links, ${uniqueLinks.length} unique after deduplication`);
    
    // Create document entries for each unique link
    for (let i = 0; i < uniqueLinks.length; i++) {
      const link = uniqueLinks[i];
      const docId = `${analysisId}_${i}`;
      
      analysisState.documents.push({
        id: docId,
        url: link,
        docType: determineDocType(link, ''),
        status: 'pending',
        result: null,
        error: null
      });
    }
    
    totalDocuments = analysisState.documents.length;
    
    // Notify popup of document structure
    safeSendToPopup({
      action: 'documentsIdentified',
      analysisId: analysisId,
      documents: analysisState.documents
    });
    
    // Follow links and extract content
    const extractedData = [];
    for (let i = 0; i < uniqueLinks.length; i++) {
      const link = uniqueLinks[i];
      const docId = `${analysisId}_${i}`;
      
      // Check if URL was already processed
      if (processedUrls.has(link)) {
        console.log('Skipping already processed URL:', link);
        continue;
      }
      
      try {
        const content = await extractToSContent(link);
        if (content) {
          const data = {
            site: siteName,
            urls: [link],
            docTypeHint: determineDocType(link, content),
            text: content
          };
          
          extractedData.push(data);
          
        // Update document status to processing
        const docIndex = analysisState.documents.findIndex(doc => doc.id === docId);
        if (docIndex !== -1) {
          analysisState.documents[docIndex].status = 'processing';
        }
        
        // Save analysis state
        saveAnalysisState();
          
          // Mark URL as processed
          processedUrls.add(link);
          
          // Update counter to show document being sent to backend
          completedDocuments++;
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
              safeSendToContentScript(tabs[0].id, {
                action: 'updateDocumentCounter',
                analyzed: completedDocuments,
                total: totalDocuments
              });
            }
          });
          
          // Queue the request instead of sending immediately
          await queueRequest(data, docId);
        }
      } catch (error) {
        console.error('Error extracting content from:', link, error);
        
        // Update document status to error
        const docIndex = analysisState.documents.findIndex(doc => doc.id === docId);
        if (docIndex !== -1) {
          analysisState.documents[docIndex].status = 'error';
          analysisState.documents[docIndex].error = error.message;
        }
        
        // Save analysis state
        saveAnalysisState();
      }
    }
    
    // Mark analysis as complete
    analysisState.isAnalyzing = false;
    
    // Save analysis state
    saveAnalysisState();
    
    // Notify popup that analysis is complete
    safeSendToPopup({
      action: 'analysisComplete',
      analysisId: analysisId,
      documents: analysisState.documents
    });

    // Notify content script that analysis is complete
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        // Send only completed documents with results
        const completedDocuments = analysisState.documents.filter(doc => doc.status === 'completed' && doc.result);
        safeSendToContentScript(tabs[0].id, {
          action: 'showAnalysisResults',
          results: completedDocuments.map(doc => doc.result)
        });
      }
    });
    
    return {
      siteName,
      urls: uniqueLinks,
      extractedData,
      analysisId
    };
    
  } catch (error) {
    console.error('Full analysis error:', error);
    
    // Mark analysis as error
    analysisState.isAnalyzing = false;
    
    // Notify popup of error
    safeSendToPopup({
      action: 'analysisError',
      error: error.message
    });
    
    throw error;
  }
}

// Extract site name from URL
function extractSiteName(url) {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    // Remove www. and get the main domain
    const siteName = hostname.replace(/^www\./, '').split('.')[0];
    // Capitalize first letter
    return siteName.charAt(0).toUpperCase() + siteName.slice(1);
  } catch (error) {
    return 'UnknownSite';
  }
}

// Check if a link is likely a ToS link
function isToSLink(href) {
  const tosPatterns = [
    'terms', 'privacy', 'agreement', 'conditions', 'policy',
    'tos', 'privacy-policy', 'terms-of-service', 'user-agreement'
  ];
  
  const lowerHref = href.toLowerCase();
  return tosPatterns.some(pattern => lowerHref.includes(pattern));
}

// Find ToS links on the current page
async function findToSLinksOnPage(url) {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'findToSLinks' }, (response) => {
          if (response && response.success) {
            resolve(response.links);
          } else {
            resolve([]);
          }
        });
      } else {
        resolve([]);
      }
    });
  });
}

// Extract ToS content from a URL
async function extractToSContent(url) {
  return new Promise((resolve) => {
    // Create a new tab to load the ToS page
    chrome.tabs.create({ url: url, active: false }, (tab) => {
      // Wait for the page to load
      chrome.tabs.onUpdated.addListener(function listener(tabId, changeInfo) {
        if (tabId === tab.id && changeInfo.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(listener);
          
          // Extract content
          chrome.tabs.sendMessage(tabId, { action: 'extractToSContent' }, (response) => {
            // Close the tab
            chrome.tabs.remove(tabId);
            
            if (response && response.success) {
              // Return the full content without compression
              resolve(response.content);
            } else {
              resolve(null);
            }
          });
        }
      });
    });
  });
}

// Helper function to compress text for AI processing
function compressTextForAI(text) {
  if (!text || text.length < 1000) return text;
  
  console.log(`Original text length: ${text.length} characters`);
  
  // Remove common legal boilerplate that doesn't add value
  const boilerplatePatterns = [
    /This agreement is effective as of.*?\./gi,
    /The terms and conditions.*?governed by.*?\./gi,
    /By using this service.*?agree to.*?\./gi,
    /We reserve the right.*?modify.*?\./gi,
    /This document.*?last updated.*?\./gi,
    /For questions.*?contact us.*?\./gi,
    /This is not legal advice.*?\./gi,
    /Please read.*?carefully.*?\./gi,
    /Your use.*?constitutes.*?\./gi,
    /We may.*?update.*?terms.*?\./gi,
    /If you do not agree.*?do not use.*?\./gi,
    /These terms.*?binding.*?\./gi,
    /By accessing.*?you acknowledge.*?\./gi
  ];
  
  let compressed = text;
  
  // Remove boilerplate
  boilerplatePatterns.forEach(pattern => {
    compressed = compressed.replace(pattern, '');
  });
  
  // Remove excessive whitespace and normalize
  compressed = compressed
    .replace(/\s+/g, ' ')
    .replace(/\n\s*\n/g, '\n')
    .trim();
  
  // Remove redundant phrases and common legal filler
  const redundantPhrases = [
    'terms of service', 'terms and conditions', 'privacy policy',
    'user agreement', 'end user license agreement', 'eula',
    'please note', 'important', 'note that', 'be aware',
    'it is important', 'you should know', 'please be aware',
    'we reserve the right', 'we may', 'we will', 'we shall',
    'you agree', 'you acknowledge', 'you understand',
    'this agreement', 'this policy', 'this document',
    'the company', 'the service', 'the website',
    'in accordance with', 'subject to', 'pursuant to',
    'without limitation', 'including but not limited to'
  ];
  
  redundantPhrases.forEach(phrase => {
    const regex = new RegExp(`\\b${phrase}\\b`, 'gi');
    compressed = compressed.replace(regex, '');
  });
  
  // Remove repetitive legal language
  const repetitivePatterns = [
    /(?:we|the company|the service|this website|this platform).*?(?:reserve|may|will|shall|can).*?(?:right|ability|option).*?to/gi,
    /(?:you|user|customer).*?(?:agree|acknowledge|understand|accept).*?(?:that|to|the)/gi,
    /(?:this|these|the).*?(?:terms|agreement|policy|document).*?(?:govern|apply|cover|include)/gi
  ];
  
  repetitivePatterns.forEach(pattern => {
    compressed = compressed.replace(pattern, '');
  });
  
  // If still too long, truncate intelligently at sentence boundaries
  if (compressed.length > 6000) {
    const sentences = compressed.split(/[.!?]+/);
    let truncated = '';
    
    for (const sentence of sentences) {
      if (truncated.length + sentence.length > 6000) break;
      if (sentence.trim().length > 10) { // Skip very short fragments
        truncated += sentence.trim() + '.';
      }
    }
    
    compressed = truncated;
  }
  
  // Final cleanup
  compressed = compressed
    .replace(/\s+/g, ' ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+\./g, '.')
    .trim();
  
  const reduction = Math.round((1 - compressed.length/text.length) * 100);
  console.log(`Text compressed from ${text.length} to ${compressed.length} characters (${reduction}% reduction)`);
  
  return compressed;
}

// Determine document type
function determineDocType(url, content) {
  const lowerUrl = url.toLowerCase();
  const lowerContent = content.toLowerCase();
  
  if (lowerUrl.includes('privacy') || lowerContent.includes('privacy policy')) {
    return 'Privacy Policy';
  } else if (lowerUrl.includes('terms') || lowerContent.includes('terms of service')) {
    return 'Terms of Service';
  } else if (lowerUrl.includes('agreement') || lowerContent.includes('user agreement')) {
    return 'User Agreement';
  } else if (lowerUrl.includes('cookie') || lowerContent.includes('cookie policy')) {
    return 'Cookie Policy';
  } else {
    return 'Terms of Service'; // Default
  }
}


// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('ToS Detector extension installed');
  // Load persistent state on startup
  loadAnalysisState();
});

// Load persistent state when background script starts
loadAnalysisState();
