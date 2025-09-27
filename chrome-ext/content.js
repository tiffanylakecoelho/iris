// Content script for ToS detection
console.log('ToS Detector content script loaded on:', window.location.href);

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

// Show confirmation popup
function showToSConfirmation() {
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
    <div style="margin-bottom: 15px;">
      <strong>🔍 ToS Detector</strong>
    </div>
    <div style="margin-bottom: 15px; color: #666;">
      This page appears to be related to terms of service, privacy policy, or user agreements. 
      Would you like me to search for and analyze the terms?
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
      ">Yes, Search</button>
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
    document.body.removeChild(popup);
    startToSAnalysis();
  });
  
  document.getElementById('tos-no').addEventListener('click', () => {
    document.body.removeChild(popup);
  });
  
  // Auto-remove after 30 seconds
  setTimeout(() => {
    if (document.getElementById('tos-detector-popup')) {
      document.body.removeChild(popup);
    }
  }, 30000);
}

// Start ToS analysis
async function startToSAnalysis() {
  try {
    // First, detect ToS elements on current page
    const results = tosDetector.detectToS();
    
    // Send message to background script to start full analysis
    chrome.runtime.sendMessage({ 
      action: 'startFullAnalysis', 
      currentUrl: window.location.href,
      detectedElements: tosDetector.getResults()
    });
    
  } catch (error) {
    console.error('Error starting ToS analysis:', error);
  }
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received message:', request);
  
  try {
    if (request.action === 'detectToS') {
      const results = tosDetector.detectToS();
      sendResponse({ success: true, results: tosDetector.getResults() });
    } else if (request.action === 'removeHighlights') {
      tosDetector.removeHighlights();
      sendResponse({ success: true });
    } else if (request.action === 'checkPageRelevance') {
      const isRelevant = isToSRelevantPage();
      sendResponse({ success: true, isRelevant });
    } else if (request.action === 'findToSLinks') {
      const links = findToSLinks();
      sendResponse({ success: true, links });
    } else if (request.action === 'extractToSContent') {
      const content = extractToSContent();
      sendResponse({ success: true, content });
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
  
  // Limit text length to avoid sending too much data
  if (text.length > 50000) {
    text = text.substring(0, 50000) + '...';
  }
  
  return text;
}

// Auto-detect on page load for relevant pages
if (isToSRelevantPage()) {
  // Wait for page to fully load
  setTimeout(() => {
    showToSConfirmation();
  }, 2000);
}
