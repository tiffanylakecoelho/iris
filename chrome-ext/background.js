// Background script for ToS Detector extension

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
  
  if (request.action === 'startFullAnalysis') {
    // Start full ToS analysis
    startFullToSAnalysis(request.currentUrl, request.detectedElements)
      .then(result => {
        sendResponse({ success: true, result });
      })
      .catch(error => {
        console.error('Full analysis error:', error);
        sendResponse({ success: false, error: error.message });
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
async function startFullToSAnalysis(currentUrl, detectedElements) {
  try {
    console.log('Starting full ToS analysis for:', currentUrl);
    
    // Extract site name from URL
    const siteName = extractSiteName(currentUrl);
    
    // Find ToS links from detected elements
    const tosLinks = detectedElements
      .filter(el => el.type === 'link' && el.href)
      .map(el => el.href)
      .filter(href => isToSLink(href));
    
    // If no ToS links found, try to find them on the page
    if (tosLinks.length === 0) {
      const additionalLinks = await findToSLinksOnPage(currentUrl);
      tosLinks.push(...additionalLinks);
    }
    
    // Follow links and extract content
    const extractedData = [];
    for (const link of tosLinks) {
      try {
        const content = await extractToSContent(link);
        if (content) {
          extractedData.push({
            site: siteName,
            urls: [link],
            docTypeHint: determineDocType(link, content),
            text: content
          });
        }
      } catch (error) {
        console.error('Error extracting content from:', link, error);
      }
    }
    
    // Send to backend
    if (extractedData.length > 0) {
      await sendToBackend(extractedData);
    }
    
    return {
      siteName,
      urls: tosLinks,
      extractedData
    };
    
  } catch (error) {
    console.error('Full analysis error:', error);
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

// Send data to backend
async function sendToBackend(data) {
  try {
    // TODO: Replace with your actual backend URL
    const backendUrl = 'http://13.217.195.238:3000/api/policy/summarize';
    
    const response = await fetch(backendUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data)
    });
    
    if (response.ok) {
      console.log('Successfully sent data to backend');
    } else {
      console.error('Failed to send data to backend:', response.status);
    }
  } catch (error) {
    console.error('Error sending to backend:', error);
  }
}

// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('ToS Detector extension installed');
});
