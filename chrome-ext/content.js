// Content script for ToS detection
console.log('ToS Detector content script loaded on:', window.location.href);

// Prevent duplicate initialization
if (window.tosDetectorInitialized) {
  console.log('ToS Detector already initialized, skipping...');
} else {
  window.tosDetectorInitialized = true;

class ToSDetector {
  constructor() {
    this.tosElements = [];
    this.detectionStrategies = [
      this.detectByTextPatterns.bind(this),
      this.detectByLinks.bind(this),
      this.detectByCheckboxes.bind(this),
      this.detectByFormElements.bind(this)
    ];
  }

  // Main detection method
  detectToS() {
    this.tosElements = [];
    
    for (const strategy of this.detectionStrategies) {
      const elements = strategy();
      this.tosElements.push(...elements);
    }

    // Remove duplicates
    this.tosElements = this.removeDuplicates(this.tosElements);
    
    // Highlight found elements
    this.highlightElements();
    
    return this.tosElements;
  }

  // Strategy 1: Detect by text patterns
  detectByTextPatterns() {
    const patterns = [
      /terms\s+of\s+service/i,
      /terms\s+and\s+conditions/i,
      /user\s+agreement/i,
      /service\s+agreement/i,
      /privacy\s+policy/i,
      /terms\s+of\s+use/i,
      /agreement/i,
      /conditions/i,
      /policy/i
    ];

    const elements = [];
    const allElements = document.querySelectorAll('*');
    
    allElements.forEach(element => {
      const text = element.textContent || '';
      const hasText = patterns.some(pattern => pattern.test(text));
      
      if (hasText && text.length < 200) { // Avoid large text blocks
        elements.push({
          element,
          type: 'text',
          text: text.trim(),
          confidence: this.calculateConfidence(text, patterns)
        });
      }
    });

    return elements;
  }

  // Strategy 2: Detect by links
  detectByLinks() {
    const linkPatterns = [
      /terms/i,
      /privacy/i,
      /agreement/i,
      /conditions/i,
      /policy/i
    ];

    const elements = [];
    const links = document.querySelectorAll('a[href]');
    
    links.forEach(link => {
      const text = link.textContent || '';
      const href = link.href || '';
      
      const hasRelevantText = linkPatterns.some(pattern => pattern.test(text));
      const hasRelevantHref = linkPatterns.some(pattern => pattern.test(href));
      
      if (hasRelevantText || hasRelevantHref) {
        elements.push({
          element: link,
          type: 'link',
          text: text.trim(),
          href: href,
          confidence: this.calculateConfidence(text + ' ' + href, linkPatterns)
        });
      }
    });

    return elements;
  }

  // Strategy 3: Detect by checkboxes
  detectByCheckboxes() {
    const elements = [];
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    
    checkboxes.forEach(checkbox => {
      const parent = checkbox.parentElement;
      const text = parent ? parent.textContent : '';
      
      const tosPatterns = [
        /terms/i,
        /privacy/i,
        /agreement/i,
        /conditions/i,
        /policy/i,
        /accept/i,
        /agree/i
      ];
      
      if (tosPatterns.some(pattern => pattern.test(text))) {
        elements.push({
          element: checkbox,
          type: 'checkbox',
          text: text.trim(),
          confidence: this.calculateConfidence(text, tosPatterns)
        });
      }
    });

    return elements;
  }

  // Strategy 4: Detect by form elements
  detectByFormElements() {
    const elements = [];
    const forms = document.querySelectorAll('form');
    
    forms.forEach(form => {
      const formText = form.textContent || '';
      const hasToSContent = /terms|privacy|agreement|conditions|policy/i.test(formText);
      
      if (hasToSContent) {
        // Look for specific ToS-related elements within the form
        const tosElements = form.querySelectorAll('*');
        tosElements.forEach(el => {
          const text = el.textContent || '';
          if (/terms|privacy|agreement|conditions|policy/i.test(text) && text.length < 100) {
            elements.push({
              element: el,
              type: 'form-element',
              text: text.trim(),
              confidence: 0.7
            });
          }
        });
      }
    });

    return elements;
  }

  // Calculate confidence score (removed - no longer needed)
  calculateConfidence(text, patterns) {
    return 1.0; // Always return 1.0 since we're not using confidence scores
  }

  // Remove duplicate elements
  removeDuplicates(elements) {
    const seen = new Set();
    return elements.filter(item => {
      const key = item.element;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  // Highlight detected elements
  highlightElements() {
    // Remove existing highlights
    document.querySelectorAll('.tos-highlight').forEach(el => {
      el.classList.remove('tos-highlight');
    });

    // Add highlights
    this.tosElements.forEach(item => {
      item.element.classList.add('tos-highlight');
      item.element.style.outline = '2px solid #ff6b6b';
      item.element.style.outlineOffset = '2px';
    });
  }

  // Remove highlights
  removeHighlights() {
    document.querySelectorAll('.tos-highlight').forEach(el => {
      el.classList.remove('tos-highlight');
      el.style.outline = '';
      el.style.outlineOffset = '';
    });
  }

  // Get detection results
  getResults() {
    return this.tosElements.map(item => ({
      type: item.type,
      text: item.text,
      href: item.href || null,
      tagName: item.element.tagName,
      className: item.element.className
    }));
  }
}

// Initialize detector
const tosDetector = new ToSDetector();

// Smart page detection
function isToSRelevantPage() {
  const url = window.location.href.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  const title = document.title.toLowerCase();
  
  // Check URL patterns
  const urlPatterns = [
    'signup', 'register', 'join', 'create-account', 'sign-up',
    'contact', 'privacy', 'terms', 'tos', 'agreement',
    'download', 'install', 'purchase', 'checkout', 'payment',
    'data-usage', 'data-policy', 'cookie-policy'
  ];
  
  // Check page content
  const contentIndicators = [
    'sign up', 'create account', 'register', 'join',
    'terms of service', 'privacy policy', 'user agreement',
    'download', 'install', 'purchase', 'checkout',
    'contact us', 'data usage', 'cookie policy'
  ];
  
  // Check for forms (signup, contact, etc.)
  const hasRelevantForm = document.querySelector('form') && (
    document.querySelector('input[type="email"]') ||
    document.querySelector('input[type="password"]') ||
    document.querySelector('input[name*="signup"]') ||
    document.querySelector('input[name*="register"]')
  );
  
  // Check URL and pathname
  const urlMatch = urlPatterns.some(pattern => 
    url.includes(pattern) || pathname.includes(pattern)
  );
  
  // Check title and content
  const contentMatch = contentIndicators.some(indicator => 
    title.includes(indicator) || 
    document.body.textContent.toLowerCase().includes(indicator)
  );
  
  return urlMatch || contentMatch || hasRelevantForm;
}

// Popup management is now handled by the extension popup
// Content script only provides data and analysis functionality

// Analysis is now initiated from the popup, not the content script
// This function is kept for backward compatibility but not used in the new flow

// Error handling is now managed by the popup
// Content script only provides data and analysis functionality

// Listen for messages from popup and background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received message:', request);
  console.log('Content script sender:', sender);
  
  // Check if extension context is still valid
  if (!chrome.runtime || !chrome.runtime.sendMessage) {
    console.error('Extension context invalidated, cannot process message');
    sendResponse({ success: false, error: 'Extension context invalidated' });
    return;
  }
  
  try {
    if (request.action === 'detectToS') {
      const results = tosDetector.detectToS();
      sendResponse({ success: true, results: tosDetector.getResults() });
    } else if (request.action === 'removeHighlights') {
      tosDetector.removeHighlights();
      sendResponse({ success: true });
    } else if (request.action === 'checkPageRelevance') {
      console.log('Checking page relevance...');
      const isRelevant = isToSRelevantPage();
      console.log('Page relevance result:', isRelevant);
      sendResponse({ success: true, isRelevant });
    } else if (request.action === 'findToSLinks') {
      const links = findToSLinks();
      sendResponse({ success: true, links });
    } else if (request.action === 'extractToSContent') {
      const content = extractToSContent();
      sendResponse({ success: true, content });
    } else if (request.action === 'analysisComplete') {
      // Analysis complete - results will be shown via showAnalysisResults
      sendResponse({ success: true });
    } else if (request.action === 'documentAnalysisComplete') {
      // Document analysis complete - results will be shown via showAnalysisResults
      sendResponse({ success: true });
    } else if (request.action === 'showAnalysisPrompt') {
      showAnalysisPrompt();
      sendResponse({ success: true });
    } else if (request.action === 'showNothingToShow') {
      showNothingToShow();
      sendResponse({ success: true });
    } else if (request.action === 'getDetectedDocuments') {
      const results = tosDetector.getResults();
      sendResponse({ success: true, documents: results });
    } else if (request.action === 'updateDocumentCounter') {
      updateDocumentCounter(request.analyzed, request.total);
      sendResponse({ success: true });
    } else if (request.action === 'showAnalysisResults') {
      showAnalysisResults(request.results);
      sendResponse({ success: true });
    } else {
      sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Content script error:', error);
    sendResponse({ success: false, error: error.message });
  }
  
  return true; // Keep message channel open for async response
});

// Find ToS links on the page
function findToSLinks() {
  const links = [];
  const allLinks = document.querySelectorAll('a[href]');
  
  allLinks.forEach(link => {
    const href = link.href;
    const text = link.textContent.toLowerCase();
    
    // Check if it's a ToS-related link
    const tosPatterns = [
      'terms', 'privacy', 'agreement', 'conditions', 'policy',
      'tos', 'privacy-policy', 'terms-of-service', 'user-agreement',
      'cookie-policy', 'data-policy'
    ];
    
    const isToSLink = tosPatterns.some(pattern => 
      href.toLowerCase().includes(pattern) || text.includes(pattern)
    );
    
    if (isToSLink) {
      links.push(href);
    }
  });
  
  return [...new Set(links)]; // Remove duplicates
}

// Extract ToS content from the current page
function extractToSContent() {
  // Try to find the main content area
  const contentSelectors = [
    'main', 'article', '.content', '.main-content', 
    '.terms-content', '.privacy-content', '.tos-content',
    '#content', '#main', '#terms', '#privacy'
  ];
  
  let contentElement = null;
  
  for (const selector of contentSelectors) {
    contentElement = document.querySelector(selector);
    if (contentElement) break;
  }
  
  // If no specific content area found, use the body
  if (!contentElement) {
    contentElement = document.body;
  }
  
  // Extract text content
  let text = contentElement.textContent || contentElement.innerText || '';
  
  // Clean up the text
  text = text
    .replace(/\s+/g, ' ') // Replace multiple spaces with single space
    .replace(/\n\s*\n/g, '\n') // Remove empty lines
    .trim();
  
  // Return the full text without truncation
  return text;
}

// Show analysis prompt popup
function showAnalysisPrompt() {
  // Remove any existing popup first
  const existingPopup = document.getElementById('tos-detector-popup');
  if (existingPopup) {
    existingPopup.remove();
  }
  
  const popup = document.createElement('div');
  popup.id = 'tos-detector-popup';
  popup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 300px;
    background: white;
    border: 2px solid #007bff;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
  `;
  
  popup.innerHTML = `
    <div style="position: relative; margin-bottom: 15px;">
      <strong style="color: #000000; font-weight: bold;">Theia</strong>
      <button id="close-popup" style="
        position: absolute;
        top: -5px;
        right: -5px;
        width: 24px;
        height: 24px;
        background: transparent;
        color: #666;
        border: none;
        cursor: pointer;
        font-size: 18px;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
      ">×</button>
    </div>
    <div style="margin-bottom: 15px; color: #000;">
      This page appears to contain terms of service, privacy policy, or user agreement content.
    </div>
    <div style="margin-bottom: 15px; color: #000;">
      Would you like me to analyze the terms and policies on this website?
    </div>
    <div style="display: flex; gap: 10px;">
      <button id="tos-yes" style="
        flex: 1;
        padding: 8px 16px;
        background: #007bff;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      ">Yes, Analyze</button>
      <button id="tos-no" style="
        flex: 1;
        padding: 8px 16px;
        background: #6c757d;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      ">No, Thanks</button>
    </div>
  `;
  
  document.body.appendChild(popup);
  
  // Add event listeners
  document.getElementById('tos-yes').addEventListener('click', () => {
    popup.remove();
    startAnalysis();
  });
  
  document.getElementById('tos-no').addEventListener('click', () => {
    popup.remove();
  });
  
  document.getElementById('close-popup').addEventListener('click', () => {
    popup.remove();
  });
}

// Show nothing to show popup
function showNothingToShow() {
  // Remove any existing popup first
  const existingPopup = document.getElementById('tos-detector-popup');
  if (existingPopup) {
    existingPopup.remove();
  }
  
  const popup = document.createElement('div');
  popup.id = 'tos-detector-popup';
  popup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 300px;
    background: white;
    border: 2px solid #6c757d;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
  `;
  
  popup.innerHTML = `
    <div style="position: relative; margin-bottom: 15px;">
      <strong style="color: #000000; font-weight: bold;">Theia</strong>
      <button id="close-popup" style="
        position: absolute;
        top: -5px;
        right: -5px;
        width: 24px;
        height: 24px;
        background: transparent;
        color: #666;
        border: none;
        cursor: pointer;
        font-size: 18px;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
      ">×</button>
    </div>
    <div style="margin-bottom: 15px; color: #000;">
      This page doesn't appear to contain terms of service, privacy policy, or user agreement content.
    </div>
    <div style="margin-bottom: 15px; color: #6c757d; font-size: 12px;">
      Theia will automatically prompt you when relevant content is found.
    </div>
  `;
  
  document.body.appendChild(popup);
  
  // Add event listener for close button
  document.getElementById('close-popup').addEventListener('click', () => {
    popup.remove();
  });
}

// Start analysis
function startAnalysis() {
  // First, run detection to find ToS links on the current page
  const detectedElements = tosDetector.detectToS();
  const tosLinks = detectedElements
    .filter(el => el.type === 'link' && el.href)
    .map(el => ({
      type: el.type,
      text: el.text,
      href: el.href,
      tagName: el.tagName,
      className: el.className
    }));
  
  // Remove duplicate links based on href
  const uniqueLinks = [];
  const seenUrls = new Set();
  
  for (const link of tosLinks) {
    if (!seenUrls.has(link.href)) {
      seenUrls.add(link.href);
      uniqueLinks.push(link);
    }
  }
  
  console.log('Detected ToS links:', tosLinks);
  console.log('Unique ToS links:', uniqueLinks);
  
  if (uniqueLinks.length > 0) {
    showDocumentSelection(uniqueLinks);
  } else {
    // No ToS links detected, start analysis anyway
    startAnalysisWithDocuments([]);
  }
}

// Show document selection popup
function showDocumentSelection(documents) {
  // Remove any existing popup first
  const existingPopup = document.getElementById('tos-detector-popup');
  if (existingPopup) {
    existingPopup.remove();
  }
  
  const popup = document.createElement('div');
  popup.id = 'tos-detector-popup';
  popup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 400px;
    background: white;
    border: 2px solid #007bff;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
  `;
  
  // Create checkboxes for each document
  const documentCheckboxes = documents.map((doc, index) => {
    // Determine document type based on URL and text
    let docType = 'Unknown';
    const href = doc.href.toLowerCase();
    const text = doc.text.toLowerCase();
    
    if (href.includes('terms') || text.includes('terms')) {
      docType = 'Terms of Service';
    } else if (href.includes('privacy') || text.includes('privacy')) {
      docType = 'Privacy Policy';
    } else if (href.includes('eula') || text.includes('eula')) {
      docType = 'EULA';
    } else if (href.includes('agreement') || text.includes('agreement')) {
      docType = 'User Agreement';
    } else if (href.includes('conditions') || text.includes('conditions')) {
      docType = 'Terms & Conditions';
    }
    
    const docText = doc.text ? doc.text.substring(0, 100) + '...' : 'No preview available';
    return `
      <div style="margin-bottom: 10px; padding: 10px; border: 1px solid #ddd; border-radius: 4px;">
        <label style="display: flex; align-items: flex-start; cursor: pointer;">
          <input type="checkbox" id="doc-${index}" value="${doc.href}" checked style="margin-right: 10px; margin-top: 2px;">
          <div style="flex: 1;">
            <div style="font-weight: bold; color: #000; margin-bottom: 4px;">${docType}</div>
            <div style="color: #666; font-size: 12px; line-height: 1.3;">${docText}</div>
            <div style="color: #007bff; font-size: 11px; margin-top: 4px;">${doc.href}</div>
          </div>
        </label>
      </div>
    `;
  }).join('');
  
  popup.innerHTML = `
    <div style="position: relative; margin-bottom: 15px;">
      <strong style="color: #000000; font-weight: bold;">Select Documents to Analyze</strong>
      <button id="close-popup" style="
        position: absolute;
        top: -5px;
        right: -5px;
        width: 24px;
        height: 24px;
        background: transparent;
        color: #666;
        border: none;
        cursor: pointer;
        font-size: 18px;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
      ">×</button>
    </div>
    <div style="margin-bottom: 15px; color: #000;">
      Choose which documents you want to analyze:
    </div>
    <div style="max-height: 300px; overflow-y: auto; margin-bottom: 15px; scrollbar-width: none; -ms-overflow-style: none;">
      ${documentCheckboxes}
    </div>
    <div style="display: flex; gap: 10px;">
      <button id="select-all" style="
        flex: 1;
        padding: 8px 16px;
        background: #6c757d;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      ">Select All</button>
      <button id="analyze-selected" style="
        flex: 1;
        padding: 8px 16px;
        background: #007bff;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      ">Analyze Selected</button>
    </div>
    <style>
      div::-webkit-scrollbar {
        display: none;
      }
    </style>
  `;
  
  document.body.appendChild(popup);
  
  // Add event listeners
  document.getElementById('select-all').addEventListener('click', () => {
    const checkboxes = popup.querySelectorAll('input[type="checkbox"]');
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    checkboxes.forEach(cb => cb.checked = !allChecked);
    document.getElementById('select-all').textContent = allChecked ? 'Select All' : 'Deselect All';
  });
  
  document.getElementById('analyze-selected').addEventListener('click', () => {
    const selectedDocuments = [];
    const checkboxes = popup.querySelectorAll('input[type="checkbox"]:checked');
    checkboxes.forEach(cb => {
      selectedDocuments.push(cb.value);
    });
    
    popup.remove();
    startAnalysisWithDocuments(selectedDocuments);
  });
  
  document.getElementById('close-popup').addEventListener('click', () => {
    popup.remove();
  });
}

// Start analysis with selected documents
function startAnalysisWithDocuments(selectedDocuments) {
  const totalDocuments = selectedDocuments.length;
  
  // Show loading popup
  const popup = document.createElement('div');
  popup.id = 'tos-detector-popup';
  popup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 300px;
    background: white;
    border: 2px solid #007bff;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
  `;
  
  popup.innerHTML = `
    <div style="position: relative; margin-bottom: 15px;">
      <strong style="color: #000000; font-weight: bold;">Theia</strong>
      <button id="close-popup" style="
        position: absolute;
        top: -5px;
        right: -5px;
        width: 24px;
        height: 24px;
        background: transparent;
        color: #666;
        border: none;
        cursor: pointer;
        font-size: 18px;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
      ">×</button>
    </div>
    <div style="margin-bottom: 15px; color: #000; text-align: center;">
      Analyzing ${totalDocuments} document${totalDocuments !== 1 ? 's' : ''}...
    </div>
    <div style="display: flex; justify-content: center; align-items: center; padding: 20px;">
      <div style="
        border: 4px solid rgba(0, 123, 255, 0.1);
        border-top: 4px solid #007bff;
        border-radius: 50%;
        width: 40px;
        height: 40px;
        animation: spin 1s linear infinite;
      "></div>
    </div>
    <div style="text-align: center; color: #000; font-size: 12px; margin-bottom: 10px;">
      <span id="document-counter">0/${totalDocuments} documents analyzed</span>
    </div>
    <div style="text-align: center; color: #000; font-size: 12px;">
      This popup will stay open to show analysis results
    </div>
    <style>
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
    </style>
  `;
  
  document.body.appendChild(popup);
  
  // Add close button event listener
  document.getElementById('close-popup').addEventListener('click', () => {
    popup.remove();
  });
  
  // Start the analysis with selected documents
  chrome.runtime.sendMessage({ 
    action: 'startFullAnalysis',
    currentUrl: window.location.href,
    detectedElements: [],
    selectedDocuments: selectedDocuments
  });
}

// Update document counter
function updateDocumentCounter(analyzed, total) {
  const counter = document.getElementById('document-counter');
  if (counter) {
    counter.textContent = `${analyzed}/${total} documents analyzed`;
  }
}

// Show analysis results
function showAnalysisResults(results) {
  // Remove any existing popup first
  const existingPopup = document.getElementById('tos-detector-popup');
  if (existingPopup) {
    existingPopup.remove();
  }
  
  const popup = document.createElement('div');
  popup.id = 'tos-detector-popup';
  popup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 400px;
    background: white;
    border: 2px solid #007bff;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
  `;
  
  // Normalize the results data
  let analysisData = results;
  if (typeof results === 'string') {
    try {
      analysisData = JSON.parse(results);
    } catch (e) {
      console.error('Failed to parse results:', e);
      analysisData = {};
    }
  }
  
  // Handle array of results or single result
  if (Array.isArray(analysisData)) {
    analysisData = analysisData[0]; // Take the first result
  }
  
  if (analysisData.data) {
    analysisData = analysisData.data;
  }
  
  // Handle multiple documents
  const documents = Array.isArray(results) ? results : [results];
  const { site, document_type, bullet_points, highlights } = analysisData;
  
  // Create tabs for each document
  const tabsHtml = documents.map((doc, index) => {
    const docData = doc.data || doc;
    const docType = docData.document_type || 'Unknown';
    const docSite = docData.site || 'Unknown Site';
    return `
      <button class="tab-button ${index === 0 ? 'active' : ''}" data-tab="${index}" style="
        flex: 1;
        padding: 8px 12px;
        background: ${index === 0 ? '#007bff' : '#f8f9fa'};
        color: ${index === 0 ? 'white' : '#000'};
        border: 1px solid #ddd;
        border-bottom: none;
        cursor: pointer;
        font-size: 12px;
        border-radius: 4px 4px 0 0;
        margin-right: 2px;
      ">${docType.toUpperCase()}</button>
    `;
  }).join('');

  // Create content for each document
  const contentHtml = documents.map((doc, index) => {
    const docData = doc.data || doc;
    const { bullet_points, highlights } = docData;
    
    return `
      <div class="tab-content ${index === 0 ? 'active' : ''}" data-content="${index}" style="
        display: ${index === 0 ? 'block' : 'none'};
        padding: 15px;
        border: 1px solid #ddd;
        border-top: none;
        border-radius: 0 0 4px 4px;
        max-height: 400px;
        overflow-y: auto;
        scrollbar-width: none;
        -ms-overflow-style: none;
      ">
        <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
          <h4 style="margin: 0 0 8px 0; color: #000;">Key Takeaways</h4>
          <ul style="margin: 0; padding-left: 20px; color: #000; line-height: 1.4;">
            ${bullet_points && bullet_points.length > 0 ? bullet_points.map(point => `<li style="margin-bottom: 6px;">${point}</li>`).join('') : '<li>No key takeaways available</li>'}
          </ul>
        </div>
        ${highlights ? `
          ${highlights.top_takeaways && highlights.top_takeaways.length > 0 ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Top Takeaways</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.top_takeaways.map(takeaway => `<li><strong>${takeaway.statement}</strong></li>`).join('')}
              </ul>
            </div>
          ` : ''}
          ${highlights.data_practices ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Data Practices</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.data_practices.data_collected && highlights.data_practices.data_collected.length > 0 ? `<li>Data Collected: ${highlights.data_practices.data_collected.join(', ')}</li>` : ''}
                ${highlights.data_practices.data_shared_with && highlights.data_practices.data_shared_with.length > 0 ? `<li>Data Shared With: ${highlights.data_practices.data_shared_with.join(', ')}</li>` : ''}
                ${highlights.data_practices.data_sold_or_shared_for_ads && highlights.data_practices.data_sold_or_shared_for_ads !== 'unclear' ? `<li>Data Sold for Ads: ${highlights.data_practices.data_sold_or_shared_for_ads}</li>` : ''}
                ${highlights.data_practices.retention_policy && highlights.data_practices.retention_policy !== 'unclear' ? `<li>Retention Policy: ${highlights.data_practices.retention_policy}</li>` : ''}
                ${highlights.data_practices.user_controls && highlights.data_practices.user_controls.length > 0 ? `<li>User Controls: ${highlights.data_practices.user_controls.join(', ')}</li>` : ''}
              </ul>
            </div>
          ` : ''}
          ${highlights.tracking ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Tracking & Analytics</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.tracking.cookies && highlights.tracking.cookies !== 'unclear' ? `<li>Cookies: ${highlights.tracking.cookies}</li>` : ''}
                ${highlights.tracking.device_ids && highlights.tracking.device_ids !== 'unclear' ? `<li>Device IDs: ${highlights.tracking.device_ids}</li>` : ''}
                ${highlights.tracking.cross_site_tracking && highlights.tracking.cross_site_tracking !== 'unclear' ? `<li>Cross-Site Tracking: ${highlights.tracking.cross_site_tracking}</li>` : ''}
              </ul>
            </div>
          ` : ''}
          ${highlights.fees_and_auto_renewal ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Fees & Auto-Renewal</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.fees_and_auto_renewal.fees_or_charges && highlights.fees_and_auto_renewal.fees_or_charges !== 'unclear' && highlights.fees_and_auto_renewal.fees_or_charges !== 'none' ? `<li>Fees/Charges: ${highlights.fees_and_auto_renewal.fees_or_charges}</li>` : ''}
                ${highlights.fees_and_auto_renewal.auto_renewal && highlights.fees_and_auto_renewal.auto_renewal !== 'unclear' ? `<li>Auto-Renewal: ${highlights.fees_and_auto_renewal.auto_renewal}</li>` : ''}
                ${highlights.fees_and_auto_renewal.cancellation_process && highlights.fees_and_auto_renewal.cancellation_process !== 'unclear' ? `<li>Cancellation Process: ${highlights.fees_and_auto_renewal.cancellation_process}</li>` : ''}
                ${highlights.fees_and_auto_renewal.refund_policy && highlights.fees_and_auto_renewal.refund_policy !== 'unclear' && highlights.fees_and_auto_renewal.refund_policy !== 'none' ? `<li>Refund Policy: ${highlights.fees_and_auto_renewal.refund_policy}</li>` : ''}
              </ul>
            </div>
          ` : ''}
          ${highlights.user_rights ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">User Rights</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.user_rights.age_requirement && highlights.user_rights.age_requirement !== 'unclear' ? `<li>Age Requirement: ${highlights.user_rights.age_requirement}</li>` : ''}
                ${highlights.user_rights.account_termination && highlights.user_rights.account_termination !== 'unclear' ? `<li>Account Termination: ${highlights.user_rights.account_termination}</li>` : ''}
                ${highlights.user_rights.content_license_user_grants && highlights.user_rights.content_license_user_grants !== 'unclear' ? `<li>Content License User Grants: ${highlights.user_rights.content_license_user_grants}</li>` : ''}
                ${highlights.user_rights.governing_law_jurisdiction && highlights.user_rights.governing_law_jurisdiction !== 'unclear' ? `<li>Governing Law: ${highlights.user_rights.governing_law_jurisdiction}</li>` : ''}
                ${highlights.user_rights.arbitration_or_waivers && highlights.user_rights.arbitration_or_waivers !== 'unclear' && highlights.user_rights.arbitration_or_waivers !== 'none' ? `<li>Arbitration or Waivers: ${highlights.user_rights.arbitration_or_waivers}</li>` : ''}
                ${highlights.user_rights.class_action_waiver && highlights.user_rights.class_action_waiver !== 'unclear' ? `<li>Class Action Waiver: ${highlights.user_rights.class_action_waiver}</li>` : ''}
                ${highlights.user_rights.jury_trial_waiver && highlights.user_rights.jury_trial_waiver !== 'unclear' ? `<li>Jury Trial Waiver: ${highlights.user_rights.jury_trial_waiver}</li>` : ''}
                ${highlights.user_rights.portability_access_deletion_rights && highlights.user_rights.portability_access_deletion_rights !== 'unclear' ? `<li>Data Portability/Access/Deletion Rights: ${highlights.user_rights.portability_access_deletion_rights}</li>` : ''}
              </ul>
            </div>
          ` : ''}
          ${highlights.security_and_breaches ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Security & Breaches</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.security_and_breaches.security_measures && highlights.security_and_breaches.security_measures !== 'unclear' ? `<li>Security Measures: ${highlights.security_and_breaches.security_measures}</li>` : ''}
                ${highlights.security_and_breaches.breach_notification_policy && highlights.security_and_breaches.breach_notification_policy !== 'unclear' ? `<li>Breach Notification Policy: ${highlights.security_and_breaches.breach_notification_policy}</li>` : ''}
              </ul>
            </div>
          ` : ''}
          ${highlights.risky_clauses && highlights.risky_clauses.length > 0 ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Risky Clauses</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.risky_clauses.map(clause => `<li><strong>${clause.issue || 'Unknown Issue'}</strong>: ${clause.why_it_matters || 'Unclear'}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
          ${highlights.open_questions && highlights.open_questions.length > 0 ? `
            <div style="padding: 10px; background: #f8f9fa; border-radius: 4px; margin-bottom: 10px;">
              <h4 style="margin: 0 0 8px 0; color: #000;">Open Questions</h4>
              <ul style="margin: 0; padding-left: 20px; color: #000;">
                ${highlights.open_questions.map(question => `<li>${question}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        ` : ''}
      </div>
    `;
  }).join('');

  popup.innerHTML = `
    <div style="position: relative; margin-bottom: 15px;">
      <strong style="color: #000000; font-weight: bold;">Theia - Analysis Results</strong>
      <button id="close-popup" style="
        position: absolute;
        top: -5px;
        right: -5px;
        width: 24px;
        height: 24px;
        background: transparent;
        color: #666;
        border: none;
        cursor: pointer;
        font-size: 18px;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
      ">×</button>
    </div>
    <div style="display: flex; margin-bottom: 0;">
      ${tabsHtml}
    </div>
    ${contentHtml}
    <style>
      div::-webkit-scrollbar {
        display: none;
      }
    </style>
  `;
  
  document.body.appendChild(popup);
  
  // Add event listeners for tabs
  const tabButtons = popup.querySelectorAll('.tab-button');
  const tabContents = popup.querySelectorAll('.tab-content');
  
  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const tabIndex = button.getAttribute('data-tab');
      
      // Update button styles
      tabButtons.forEach(btn => {
        btn.style.background = '#f8f9fa';
        btn.style.color = '#000';
      });
      button.style.background = '#007bff';
      button.style.color = 'white';
      
      // Update content visibility
      tabContents.forEach(content => {
        content.style.display = 'none';
      });
      const activeContent = popup.querySelector(`[data-content="${tabIndex}"]`);
      if (activeContent) {
        activeContent.style.display = 'block';
      }
    });
  });
  
  // Add event listener for close button
  document.getElementById('close-popup').addEventListener('click', () => {
    popup.remove();
  });
}

} // End of else block for duplicate initialization check
