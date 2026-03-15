// LeetCode Multi-Tab Extension - Injected Script
// This script runs in the page context to access Monaco editor directly

(function() {
  'use strict';

  let monacoEditor = null;
  let monacoModel = null;
  let isReady = false;
  let lastKnownCode = '';
  let changeTimeout = null;

  // Wait for Monaco editor to be available
  function waitForMonaco() {
    // Check if window.monaco exists
    if (typeof window.monaco === 'undefined') {
      setTimeout(waitForMonaco, 300);
      return;
    }

    // Check if editor instances exist
    const editors = window.monaco.editor.getEditors();
    if (!editors || editors.length === 0) {
      setTimeout(waitForMonaco, 300);
      return;
    }

    // Get the first editor (LeetCode typically has one main editor)
    monacoEditor = editors[0];
    monacoModel = monacoEditor.getModel();

    if (!monacoModel) {
      setTimeout(waitForMonaco, 300);
      return;
    }

    console.log('LeetCode Multi-Tab: Monaco editor ready');
    isReady = true;
    lastKnownCode = monacoModel.getValue();

    // Notify content script that Monaco is ready
    window.postMessage({
      source: 'leetcode-multitabs-page',
      type: 'MONACO_READY'
    }, '*');

    // Listen for code changes in Monaco
    setupChangeListener();
  }

  // Setup listener for code changes
  function setupChangeListener() {
    if (!monacoModel) return;

    // Listen to content changes
    monacoModel.onDidChangeContent(() => {
      // Debounce the change notification
      if (changeTimeout) {
        clearTimeout(changeTimeout);
      }

      changeTimeout = setTimeout(() => {
        const currentCode = monacoModel.getValue();
        if (currentCode !== lastKnownCode) {
          lastKnownCode = currentCode;
          
          // Notify content script of code change
          window.postMessage({
            source: 'leetcode-multitabs-page',
            type: 'CODE_UPDATE',
            code: currentCode
          }, '*');
        }
      }, 500); // Debounce for 500ms
    });
  }

  // Listen for messages from content script
  window.addEventListener('message', (event) => {
    // Only accept messages from same origin
    if (event.source !== window) return;
    if (event.data.source !== 'leetcode-multitabs') return;

    if (!isReady) {
      console.log('LeetCode Multi-Tab: Monaco not ready yet');
      return;
    }

    switch (event.data.type) {
      case 'GET_CODE':
        handleGetCode(event.data.action);
        break;

      case 'SET_CODE':
        handleSetCode(event.data.code);
        break;
    }
  });

  // Handle get code request
  function handleGetCode(action) {
    if (!monacoModel) return;

    const code = monacoModel.getValue();
    lastKnownCode = code;

    // Send code back to content script
    window.postMessage({
      source: 'leetcode-multitabs-page',
      type: 'CODE_UPDATE',
      code: code,
      action: action
    }, '*');
  }

  // Handle set code request
  function handleSetCode(code) {
    if (!monacoEditor || !monacoModel) return;

    // Get current code
    const currentCode = monacoModel.getValue();
    
    // Only skip update if both are exactly the same
    if (currentCode === code) return;

    // Set the new code using model.setValue
    monacoModel.setValue(code);
    lastKnownCode = code;

    // Move cursor to appropriate position
    setTimeout(() => {
      try {
        if (code === '' || code.trim() === '') {
          // Empty code - move cursor to start
          monacoEditor.setPosition({ lineNumber: 1, column: 1 });
        } else {
          // Non-empty code - find good cursor position
          // Try to find "pass" statement or empty function body
          const lines = code.split('\n');
          let targetLine = lines.length;
          let targetColumn = 1;
          
          // Look for common patterns where user should start typing
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.includes('pass') || line.trim() === '') {
              targetLine = i + 1;
              targetColumn = line.search(/\S/) + 1 || 1;
              break;
            }
          }
          
          monacoEditor.setPosition({ lineNumber: targetLine, column: targetColumn });
        }
        monacoEditor.focus();
      } catch (e) {
        // Ignore positioning errors
      }
    }, 50);
  }

  // Alternative method using DOM if Monaco API fails
  function fallbackGetCodeFromDOM() {
    const lines = document.querySelectorAll('.view-line');
    if (lines.length === 0) return null;

    const codeLines = Array.from(lines).map(line => {
      // Extract text from view-line elements
      return line.textContent || '';
    });

    return codeLines.join('\n');
  }

  // Alternative method to set code using DOM
  function fallbackSetCodeUsingDOM(code) {
    // This is a backup method if Monaco API doesn't work
    // It simulates user input
    
    const textarea = document.querySelector('textarea.inputarea');
    if (!textarea) return false;

    // Focus the editor
    textarea.focus();

    // Select all
    document.execCommand('selectAll', false, null);

    // Insert text
    document.execCommand('insertText', false, code);

    return true;
  }

  // Periodically check if editor model changes (LeetCode might recreate it)
  function monitorEditorChanges() {
    setInterval(() => {
      if (!isReady) return;

      // Check if current editor/model is still valid
      const editors = window.monaco?.editor?.getEditors();
      if (!editors || editors.length === 0) {
        isReady = false;
        monacoEditor = null;
        monacoModel = null;
        console.log('LeetCode Multi-Tab: Monaco editor lost, waiting for reload...');
        waitForMonaco();
        return;
      }

      // Check if we need to reattach to a new model
      const currentEditor = editors[0];
      const currentModel = currentEditor.getModel();
      
      if (currentModel && currentModel !== monacoModel) {
        console.log('LeetCode Multi-Tab: Monaco model changed, reattaching...');
        monacoEditor = currentEditor;
        monacoModel = currentModel;
        setupChangeListener();
      }
    }, 2000);
  }

  // Start waiting for Monaco
  console.log('LeetCode Multi-Tab: Injected script loaded, waiting for Monaco...');
  waitForMonaco();
  monitorEditorChanges();
})();
