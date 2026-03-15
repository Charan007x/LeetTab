// LeetCode Multi-Tab Extension - Content Script
// Runs on LeetCode problem pages to add multi-tab functionality

(function() {
  'use strict';

  // State management
  let currentProblemSlug = null;
  let currentData = {
    tabs: { 'Approach 1': null },  // null means not yet captured
    activeTab: 'Approach 1',
    notes: '',
    lastModified: Date.now(),
    version: 1,
    boilerplate: null  // Store original LeetCode boilerplate
  };
  let saveTimeout = null;
  let isMonacoReady = false;
  let isInitialized = false;
  let initialCodeCaptured = false;

  // Custom modal dialog (replaces browser prompt)
  function showModal(title, defaultValue = '') {
    return new Promise((resolve) => {
      // Create modal backdrop
      const backdrop = document.createElement('div');
      backdrop.className = 'multitab-modal-backdrop';
      
      // Create modal
      const modal = document.createElement('div');
      modal.className = 'multitab-modal';
      modal.innerHTML = `
        <div class="multitab-modal-content">
          <div class="multitab-modal-title">${title}</div>
          <input type="text" class="multitab-modal-input" value="${defaultValue}" />
          <div class="multitab-modal-actions">
            <button class="multitab-modal-btn multitab-modal-btn-cancel">Cancel</button>
            <button class="multitab-modal-btn multitab-modal-btn-ok">OK</button>
          </div>
        </div>
      `;
      
      backdrop.appendChild(modal);
      document.body.appendChild(backdrop);
      
      const input = modal.querySelector('.multitab-modal-input');
      const okBtn = modal.querySelector('.multitab-modal-btn-ok');
      const cancelBtn = modal.querySelector('.multitab-modal-btn-cancel');
      
      // Focus and select input
      setTimeout(() => {
        input.focus();
        input.select();
      }, 50);
      
      // Handle OK
      const handleOk = () => {
        const value = input.value.trim();
        backdrop.remove();
        resolve(value || null);
      };
      
      // Handle Cancel
      const handleCancel = () => {
        backdrop.remove();
        resolve(null);
      };
      
      okBtn.addEventListener('click', handleOk);
      cancelBtn.addEventListener('click', handleCancel);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleOk();
        if (e.key === 'Escape') handleCancel();
      });
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) handleCancel();
      });
    });
  }

  // Custom notification (replaces browser alert)
  function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `multitab-notification multitab-notification-${type}`;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Trigger animation
    setTimeout(() => notification.classList.add('multitab-notification-show'), 10);
    
    // Auto remove after 3 seconds
    setTimeout(() => {
      notification.classList.remove('multitab-notification-show');
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  // Custom confirm dialog (replaces browser confirm)
  function showConfirm(message) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'multitab-modal-backdrop';
      
      const modal = document.createElement('div');
      modal.className = 'multitab-modal';
      modal.innerHTML = `
        <div class="multitab-modal-content">
          <div class="multitab-modal-title">Confirm</div>
          <div class="multitab-modal-message">${message}</div>
          <div class="multitab-modal-actions">
            <button class="multitab-modal-btn multitab-modal-btn-cancel">Cancel</button>
            <button class="multitab-modal-btn multitab-modal-btn-ok">OK</button>
          </div>
        </div>
      `;
      
      backdrop.appendChild(modal);
      document.body.appendChild(backdrop);
      
      const okBtn = modal.querySelector('.multitab-modal-btn-ok');
      const cancelBtn = modal.querySelector('.multitab-modal-btn-cancel');
      
      const handleOk = () => {
        backdrop.remove();
        resolve(true);
      };
      
      const handleCancel = () => {
        backdrop.remove();
        resolve(false);
      };
      
      okBtn.addEventListener('click', handleOk);
      cancelBtn.addEventListener('click', handleCancel);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) handleCancel();
      });
      
      // Focus OK button
      setTimeout(() => okBtn.focus(), 50);
    });
  }

  // Extract problem slug from URL
  function getProblemSlug() {
    const match = window.location.pathname.match(/\/problems\/([^\/]+)/);
    return match ? match[1] : null;
  }

  // Extract clean boilerplate (class + method signature only, no user code)
  function extractBoilerplate(code) {
    if (!code || code.trim() === '') {
      return '';
    }
    
    const lines = code.split('\n');
    let boilerplate = [];
    let insideClass = false;
    let insideMethod = false;
    let classIndent = 0;
    let methodIndent = 0;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      const indent = line.match(/^\s*/)[0];
      
      // Skip empty lines and comments at the start
      if (!insideClass && (trimmed === '' || trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('/*'))) {
        continue;
      }
      
      // Capture class declaration
      if (!insideClass && (trimmed.startsWith('class ') || trimmed.startsWith('public class '))) {
        boilerplate.push(line);
        insideClass = true;
        classIndent = indent.length;
        continue;
      }
      
      // Capture method/function declaration (look for common patterns)
      if (insideClass && !insideMethod) {
        // Python: def methodName(
        // Java/C++: type methodName( or public/private type methodName(
        // JavaScript: function or methodName(
        const isPythonMethod = trimmed.startsWith('def ');
        
        // Fix: Allow array types (int[]) and generics (List<>) in return type and strict constructor check
        const isJavaMethod = trimmed.match(/^(public|private|protected)?\s*(static)?\s*[a-zA-Z0-9_<>\[\]]+\s+\w+\s*\(/);
        
        // Check for constructor (Solution()) but avoid control flow keywords (for(), if())
        // We require either explicit visibility or a Capitalized method name (standard for classes)
        const possibleConstructor = trimmed.match(/^(public|private|protected)?\s*(\w+)\s*\(/);
        const isConstructor = possibleConstructor && 
                              !trimmed.startsWith('return') &&
                              !trimmed.startsWith('new') && 
                              !['if', 'for', 'while', 'switch', 'catch'].includes(possibleConstructor[2]);
        
        if (isPythonMethod || isJavaMethod || isConstructor) {
          boilerplate.push(line);
          insideMethod = true;
          methodIndent = indent.length;
          
          // Add empty body based on language
          if (trimmed.includes(':')) {
            // Python-style: needs pass
            boilerplate.push(indent + '    pass');
          } else if (trimmed.endsWith('{')) {
            // Opening brace on same line (Java/C++)
            boilerplate.push(indent + '    ');  // Empty line for cursor
            boilerplate.push(indent + '}');
          } else {
            // Opening brace on next line
            boilerplate.push(indent + '{');
            boilerplate.push(indent + '    ');  // Empty line for cursor
            boilerplate.push(indent + '}');
          }
          
          // If class exists, close it
          if (insideClass) {
            boilerplate.push(' '.repeat(classIndent) + '}');
          }
          
          break;  // Stop after first method
        }
      }
    }
    
    // If we couldn't parse it properly, return a simplified version
    if (boilerplate.length === 0) {
      // Just return first 10 lines or until we see actual logic
      for (let i = 0; i < Math.min(lines.length, 10); i++) {
        const trimmed = lines[i].trim();
        // Stop if we see actual code (assignments, calls, returns with values)
        if (trimmed.match(/^\s*(return\s+[^;]+|[a-z_]\w+\s*=|print|console\.|System\.)/)) {
          break;
        }
        boilerplate.push(lines[i]);
      }
    }
    
    return boilerplate.join('\n');
  }

  // Inject the page script to access Monaco editor
  function injectPageScript() {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('injected-script.js');
    script.onload = function() {
      this.remove();
    };
    (document.head || document.documentElement).appendChild(script);
  }

  // Create and inject the multi-tab UI
  function createTabBarUI() {
    // Check if already exists
    if (document.getElementById('leetcode-multitab-container')) {
      return;
    }

    const container = document.createElement('div');
    container.id = 'leetcode-multitab-container';
    container.innerHTML = `
      <div class="multitab-header">
        <div class="multitab-tabbar">
          <div class="multitab-tabs" id="multitab-tabs"></div>
          <div class="multitab-controls">
            <button id="multitab-add" class="multitab-btn-icon" title="Add new tab">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 5v14m-7-7h14"/>
              </svg>
            </button>
            <button id="multitab-reset-template" class="multitab-btn-icon" title="Reset template">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
              </svg>
            </button>
            <button id="multitab-export" class="multitab-btn-icon" title="Export">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
              </svg>
            </button>
            <button id="multitab-import" class="multitab-btn-icon" title="Import">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"/>
              </svg>
            </button>
            <button id="multitab-toggle-notes" class="multitab-btn-icon" title="Toggle notes">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
      <input type="file" id="multitab-file-input" accept=".json" style="display: none;">
    `;

    return container;
  }

  // Create expandable notes panel
  function createNotesPanel() {
    const panel = document.createElement('div');
    panel.id = 'multitab-notes-panel';
    panel.className = 'multitab-notes-panel';
    panel.innerHTML = `
      <div class="multitab-notes-header">
        <div class="multitab-notes-title">
          <svg class="multitab-notes-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/>
          </svg>
          <span>Notes</span>
        </div>
        <button class="multitab-notes-close" title="Close notes">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      </div>
      <textarea 
        id="multitab-notes" 
        class="multitab-notes" 
        placeholder="Write your notes here: observations, edge cases, complexity analysis..."
      >${currentData.notes || ''}</textarea>
    `;
    return panel;
  }

  // Render tabs based on current data
  function renderTabs() {
    const tabsContainer = document.getElementById('multitab-tabs');
    if (!tabsContainer) return;

    tabsContainer.innerHTML = '';
    
    Object.keys(currentData.tabs).forEach(tabName => {
      const tab = document.createElement('div');
      const isActive = tabName === currentData.activeTab;
      tab.className = 'multitab-tab' + (isActive ? ' multitab-tab--selected' : '');
      tab.innerHTML = `
        <div class="multitab-tab-content">
          <svg class="multitab-tab-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512" fill="currentColor">
            <path d="M399.1 1.1c-12.7-3.9-26.1 3.1-30 15.8l-144 464c-3.9 12.7 3.1 26.1 15.8 30s26.1-3.1 30-15.8l144-464c3.9-12.7-3.1-26.1-15.8-30zm71.4 118.5c-9.1 9.7-8.6 24.9 1.1 33.9L580.9 256 471.6 358.5c-9.7 9.1-10.2 24.3-1.1 33.9s24.3 10.2 33.9 1.1l128-120c4.8-4.5 7.6-10.9 7.6-17.5s-2.7-13-7.6-17.5l-128-120c-9.7-9.1-24.9-8.6-33.9 1.1zm-301 0c-9.1-9.7-24.3-10.2-33.9-1.1l-128 120C2.7 243 0 249.4 0 256s2.7 13 7.6 17.5l128 120c9.7 9.1 24.9 8.6 33.9-1.1s8.6-24.9-1.1-33.9L59.1 256 168.4 153.5c9.7-9.1 10.2-24.3 1.1-33.9z"/>
          </svg>
          <span class="multitab-tab-name">${escapeHtml(tabName)}</span>
          <div class="multitab-tab-actions">
            <button class="multitab-tab-rename" data-tab="${escapeHtml(tabName)}" title="Rename tab">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
              </svg>
            </button>
            ${Object.keys(currentData.tabs).length > 1 ? 
              `<button class="multitab-tab-close" data-tab="${escapeHtml(tabName)}" title="Delete tab">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>` : 
              ''}
          </div>
        </div>
      `;
      tab.dataset.tabName = tabName;
      tabsContainer.appendChild(tab);
    });

    attachTabEventListeners();
  }

  // Escape HTML to prevent XSS
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Attach event listeners to tabs
  function attachTabEventListeners() {
    // Tab click - switch tabs
    document.querySelectorAll('.multitab-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        // Don't switch if clicking action buttons
        if (e.target.closest('.multitab-tab-actions')) {
          return;
        }
        switchTab(tab.dataset.tabName);
      });
    });

    // Tab rename button
    document.querySelectorAll('.multitab-tab-rename').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        renameTab(btn.dataset.tab);
      });
    });

    // Tab close button
    document.querySelectorAll('.multitab-tab-close').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteTab(btn.dataset.tab);
      });
    });
  }

  // Switch to a different tab
  function switchTab(tabName) {
    if (tabName === currentData.activeTab) return;
    
    // Save current tab's code before switching
    requestCodeFromMonaco('save');
    
    setTimeout(() => {
      // Switch active tab
      currentData.activeTab = tabName;
      renderTabs();
      
      // Load the new tab's code into editor
      const code = currentData.tabs[tabName];
      if (code !== null && code !== undefined) {
        // We have code (even if empty string) - load it
        console.log('LeetCode Multi-Tab: Loading code for tab:', tabName);
        sendCodeToMonaco(code);
      } else {
        // Tab is null (not yet initialized), preserve editor content
        console.log('LeetCode Multi-Tab: Tab is uninitialized, preserving editor content');
      }
      
      saveToStorage();
    }, 100);  // Small delay to ensure save completes first
  }

  // Add a new tab
  async function addNewTab() {
    const tabName = await showModal('Enter name for new tab:', `Approach ${Object.keys(currentData.tabs).length + 1}`);
    if (!tabName || currentData.tabs[tabName]) {
      if (tabName && currentData.tabs[tabName]) {
        showNotification('A tab with this name already exists!', 'error');
      }
      return;
    }

    // Save current code before switching
    requestCodeFromMonaco('save');
    
    setTimeout(() => {
      // Get boilerplate code (the original template from LeetCode)
      const boilerplateCode = currentData.boilerplate || '';
      
      // Create new tab with boilerplate
      currentData.tabs[tabName] = boilerplateCode;
      currentData.activeTab = tabName;
      currentData.version++;
      
      renderTabs();
      // Load boilerplate into editor for fresh start
      sendCodeToMonaco(boilerplateCode);
      saveToStorage();
      console.log('LeetCode Multi-Tab: Created new tab with boilerplate:', tabName);
    }, 100);
  }

  // Rename a tab
  async function renameTab(oldName) {
    const newName = await showModal('Enter new name for tab:', oldName);
    
    if (!newName || newName === oldName) {
      return; // Cancelled or no change
    }

    // Check if new name already exists
    if (currentData.tabs[newName] !== undefined) {
      showNotification('A tab with this name already exists!', 'error');
      return;
    }

    // Rename the tab by creating new entry and deleting old one
    currentData.tabs[newName] = currentData.tabs[oldName];
    delete currentData.tabs[oldName];

    // Update active tab if necessary
    if (currentData.activeTab === oldName) {
      currentData.activeTab = newName;
    }

    currentData.version++;
    renderTabs();
    saveToStorage();
    console.log(`LeetCode Multi-Tab: Renamed tab "${oldName}" to "${newName}"`);
  }

  // Delete a tab
  async function deleteTab(tabName) {
    if (Object.keys(currentData.tabs).length <= 1) {
      showNotification('Cannot delete the last tab!', 'error');
      return;
    }

    if (!(await showConfirm(`Delete tab "${tabName}"?`))) {
      return;
    }

    delete currentData.tabs[tabName];
    
    // If we deleted the active tab, switch to first available
    if (currentData.activeTab === tabName) {
      currentData.activeTab = Object.keys(currentData.tabs)[0];
      const code = currentData.tabs[currentData.activeTab];
      
      // Only load code if it exists
      if (code !== null && code !== undefined && code !== '') {
        sendCodeToMonaco(code);
      }
    }
    
    currentData.version++;
    renderTabs();
    saveToStorage();
  }

  // Request code from Monaco (via injected script)
  function requestCodeFromMonaco(action = 'get') {
    window.postMessage({
      source: 'leetcode-multitabs',
      type: 'GET_CODE',
      action: action
    }, '*');
  }

  // Send code to Monaco editor
  function sendCodeToMonaco(code) {
    window.postMessage({
      source: 'leetcode-multitabs',
      type: 'SET_CODE',
      code: code
    }, '*');
  }

  // Save to Chrome storage
  function saveToStorage() {
    if (!currentProblemSlug) return;

    currentData.lastModified = Date.now();
    const storageKey = `leetcode:${currentProblemSlug}`;
    
    chrome.storage.local.set({
      [storageKey]: currentData
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('Save error:', chrome.runtime.lastError);
      } else {
        console.log(`LeetCode Multi-Tab: Saved data for problem "${currentProblemSlug}"`);
      }
    });
  }

  // Debounced save
  function debouncedSave() {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
    saveTimeout = setTimeout(() => {
      saveToStorage();
    }, 500);
  }

  // Load data from storage
  function loadFromStorage(callback) {
    if (!currentProblemSlug) {
      callback(null);
      return;
    }

    const storageKey = `leetcode:${currentProblemSlug}`;
    chrome.storage.local.get([storageKey], (result) => {
      if (chrome.runtime.lastError) {
        console.error('Load error:', chrome.runtime.lastError);
        callback(null);
        return;
      }

      const data = result[storageKey];
      if (data) {
        currentData = data;
      }
      callback(data);
    });
  }

  // Export data as JSON
  function exportData() {
    const dataStr = JSON.stringify(currentData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `leetcode-${currentProblemSlug}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Import data from JSON
  async function importData(file) {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        
        // Validate structure
        if (!imported.tabs || typeof imported.tabs !== 'object') {
          showNotification('Invalid file format!', 'error');
          return;
        }

        if (await showConfirm('This will replace all current tabs and notes. Continue?')) {
          currentData = {
            tabs: imported.tabs,
            activeTab: imported.activeTab || Object.keys(imported.tabs)[0],
            notes: imported.notes || '',
            lastModified: Date.now(),
            version: (imported.version || 0) + 1
          };

          renderTabs();
          sendCodeToMonaco(currentData.tabs[currentData.activeTab] || '');
          
          const notesArea = document.getElementById('multitab-notes');
          if (notesArea) {
            notesArea.value = currentData.notes;
          }
          
          saveToStorage();
          showNotification('Import successful!', 'success');
        }
      } catch (err) {
        console.error('Import error:', err);
        showNotification('Failed to import: Invalid JSON file', 'error');
      }
    };
    reader.readAsText(file);
  }

  // Setup event listeners for UI controls
  function setupEventListeners() {
    // Add tab button
    const addBtn = document.getElementById('multitab-add');
    if (addBtn) {
      addBtn.addEventListener('click', addNewTab);
    }

    // Reset template button
    const resetBtn = document.getElementById('multitab-reset-template');
    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        if (await showConfirm('Capture current code as the template for new tabs?')) {
          requestCodeFromMonaco('reset-template');
        }
      });
    }

    // Export button
    const exportBtn = document.getElementById('multitab-export');
    if (exportBtn) {
      exportBtn.addEventListener('click', exportData);
    }

    // Import button
    const importBtn = document.getElementById('multitab-import');
    if (importBtn) {
      importBtn.addEventListener('click', () => {
        document.getElementById('multitab-file-input').click();
      });
    }

    // File input for import
    const fileInput = document.getElementById('multitab-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
          importData(e.target.files[0]);
          e.target.value = ''; // Reset input
        }
      });
    }

    // Toggle notes panel
    const toggleBtn = document.getElementById('multitab-toggle-notes');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        let notesPanel = document.getElementById('multitab-notes-panel');
        
        if (notesPanel) {
          // Panel exists, remove it
          notesPanel.remove();
          toggleBtn.classList.remove('active');
        } else {
          // Create and show panel
          notesPanel = createNotesPanel();
          const container = document.getElementById('leetcode-multitab-container');
          if (container) {
            container.appendChild(notesPanel);
            toggleBtn.classList.add('active');
            
            // Set up close button
            const closeBtn = notesPanel.querySelector('.multitab-notes-close');
            if (closeBtn) {
              closeBtn.addEventListener('click', () => {
                notesPanel.remove();
                toggleBtn.classList.remove('active');
              });
            }
            
            // Set up auto-save
            const notesArea = notesPanel.querySelector('#multitab-notes');
            if (notesArea) {
              notesArea.addEventListener('input', () => {
                currentData.notes = notesArea.value;
                debouncedSave();
              });
              
              // Focus the textarea
              setTimeout(() => notesArea.focus(), 100);
            }
          }
        }
      });
    }

    // Listen for messages from injected script
    window.addEventListener('message', (event) => {
      if (event.data.source !== 'leetcode-multitabs-page') return;

      switch (event.data.type) {
        case 'MONACO_READY':
          isMonacoReady = true;
          console.log('LeetCode Multi-Tab: Monaco is ready');
          // Don't send code here - let initialization flow handle it
          // This preserves LeetCode's boilerplate
          break;

        case 'CODE_UPDATE':
          // Monaco sent us updated code
          if (event.data.code !== undefined) {
            const action = event.data.action;
            
            // Manual template reset
            if (action === 'reset-template') {
              const cleanBoilerplate = extractBoilerplate(event.data.code);
              currentData.boilerplate = cleanBoilerplate;
              currentData.version++;
              saveToStorage();
              console.log('LeetCode Multi-Tab: Manually reset template');
              console.log('New template:', cleanBoilerplate);
              showNotification('Template captured! New tabs will use this structure.', 'success');
              return;
            }
            
            // If this is initial capture of boilerplate, save immediately
            if (action === 'init' && !initialCodeCaptured) {
              const rawCode = event.data.code;
              const cleanBoilerplate = extractBoilerplate(rawCode);
              
              currentData.tabs[currentData.activeTab] = cleanBoilerplate;
              currentData.boilerplate = cleanBoilerplate;  // Store clean boilerplate
              currentData.version++;
              saveToStorage();
              initialCodeCaptured = true;
              console.log('LeetCode Multi-Tab: Captured clean boilerplate (structure only)');
              console.log('Boilerplate:', cleanBoilerplate);
            } else if (action !== 'init') {
              // Regular code updates
              currentData.tabs[currentData.activeTab] = event.data.code;
              currentData.version++;
              debouncedSave();
            }
          }
          break;
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Ctrl+T or Cmd+T - Add new tab
      if ((e.ctrlKey || e.metaKey) && e.key === 't' && e.shiftKey) {
        e.preventDefault();
        addNewTab();
      }
      
      // Ctrl+S or Cmd+S - Save (manual trigger)
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        requestCodeFromMonaco('save');
        saveToStorage();
        showSaveIndicator();
      }
    });
  }

  // Show save indicator
  function showSaveIndicator() {
    const indicator = document.createElement('div');
    indicator.className = 'multitab-save-indicator';
    indicator.textContent = '✓ Saved';
    document.body.appendChild(indicator);
    
    setTimeout(() => {
      indicator.classList.add('show');
    }, 10);
    
    setTimeout(() => {
      indicator.classList.remove('show');
      setTimeout(() => indicator.remove(), 300);
    }, 1500);
  }

  // Find the editor container and inject our UI
  function findAndInjectUI() {
    // Look for common LeetCode editor containers
    const possibleContainers = [
      '.css-1laao21-Container',  // New UI
      '[data-track-load="description_content"]',
      '.question-content',
      '#editor'
    ];

    let editorArea = null;
    for (const selector of possibleContainers) {
      editorArea = document.querySelector(selector);
      if (editorArea) break;
    }

    if (!editorArea) {
      // Try finding any Monaco editor
      const monacoEditor = document.querySelector('.monaco-editor');
      if (monacoEditor) {
        editorArea = monacoEditor.closest('[class*="container"]') || monacoEditor.parentElement;
      }
    }

    if (editorArea) {
      const container = createTabBarUI();
      editorArea.insertBefore(container, editorArea.firstChild);
      return true;
    }

    return false;
  }

  // Initialize the extension
  function initialize() {
    if (isInitialized) return;

    currentProblemSlug = getProblemSlug();
    if (!currentProblemSlug) {
      console.log('LeetCode Multi-Tab: Not on a problem page');
      return;
    }

    // Try to inject UI
    if (!findAndInjectUI()) {
      console.log('LeetCode Multi-Tab: Editor container not found yet');
      return;
    }

    isInitialized = true;
    console.log('LeetCode Multi-Tab: Initializing for', currentProblemSlug);

    // Inject page script for Monaco access
    injectPageScript();

    // Load saved data
    loadFromStorage((data) => {
      if (data) {
        console.log('LeetCode Multi-Tab: Loaded existing data');
        
        // If loaded data doesn't have boilerplate, try to capture it
        if (!currentData.boilerplate) {
          console.log('LeetCode Multi-Tab: Old data format, will capture boilerplate');
        }
        
        renderTabs();
        
        // Set notes
        const notesArea = document.getElementById('multitab-notes');
        if (notesArea) {
          notesArea.value = currentData.notes;
        }
      } else {
        console.log('LeetCode Multi-Tab: No saved data, starting fresh');
        renderTabs();
      }

      // Setup event listeners
      setupEventListeners();

      // If we have saved data, load it. Otherwise, capture boilerplate after delay
      setTimeout(() => {
        const savedCode = currentData.tabs[currentData.activeTab];
        
        if (savedCode !== null && savedCode !== undefined && savedCode !== '') {
          // We have actual saved code, load it into editor
          console.log('LeetCode Multi-Tab: Loading saved code');
          sendCodeToMonaco(savedCode);
          initialCodeCaptured = true;
          
          // If no boilerplate stored yet, extract it from saved code
          if (!currentData.boilerplate) {
            currentData.boilerplate = extractBoilerplate(savedCode);
            saveToStorage();
            console.log('LeetCode Multi-Tab: Extracted boilerplate from existing code');
          }
        } else {
          // No saved code, capture the boilerplate from LeetCode
          // Use shorter delay to capture BEFORE user starts typing
          console.log('LeetCode Multi-Tab: Will capture boilerplate in 1 second');
          setTimeout(() => {
            requestCodeFromMonaco('init');
          }, 1000);
        }
      }, 1000);  // Reduced delay - capture faster
    });
  }

  // Watch for DOM changes and initialize when editor appears
  function observePageLoad() {
    // Try immediate initialization
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(initialize, 500);
    }

    // Watch for dynamic content
    const observer = new MutationObserver((mutations, obs) => {
      if (!isInitialized && getProblemSlug()) {
        initialize();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    // Also try periodically for the first 10 seconds
    let attempts = 0;
    const maxAttempts = 20;
    const interval = setInterval(() => {
      attempts++;
      if (isInitialized || attempts >= maxAttempts) {
        clearInterval(interval);
      } else {
        initialize();
      }
    }, 500);
  }

  // Start observing
  observePageLoad();

  // Watch for URL changes (navigating to different problems)
  let lastUrl = window.location.href;
  setInterval(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      const newSlug = getProblemSlug();
      
      // If we're on a different problem, reinitialize
      if (newSlug && newSlug !== currentProblemSlug) {
        console.log('LeetCode Multi-Tab: Detected navigation to new problem:', newSlug);
        isInitialized = false;
        initialCodeCaptured = false;  // Reset for new problem
        setTimeout(() => initialize(), 1000);
      }
    }
  }, 1000);

  console.log('LeetCode Multi-Tab Extension loaded');
})();
