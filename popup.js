// LeetCode Multi-Tab Extension - Popup Script
// Handles settings and data management

(function() {
  'use strict';

  // Default settings
  const defaultSettings = {
    enabled: true,
    autoSave: true,
    showNotes: true
  };

  let currentSettings = { ...defaultSettings };

  // Load settings from storage
  function loadSettings() {
    chrome.storage.local.get(['settings'], (result) => {
      if (result.settings) {
        currentSettings = { ...defaultSettings, ...result.settings };
      }
      updateUI();
      updateStats();
    });
  }

  // Save settings to storage
  function saveSettings() {
    chrome.storage.local.set({ settings: currentSettings }, () => {
      console.log('Settings saved');
    });
  }

  // Update UI based on current settings
  function updateUI() {
    document.getElementById('enable-extension').checked = currentSettings.enabled;
    document.getElementById('auto-save').checked = currentSettings.autoSave;
    document.getElementById('show-notes').checked = currentSettings.showNotes;
  }

  // Calculate and display statistics
  function updateStats() {
    chrome.storage.local.get(null, (items) => {
      let problemCount = 0;
      let totalTabs = 0;
      let totalSize = 0;

      // Calculate stats from stored data
      Object.keys(items).forEach(key => {
        if (key.startsWith('leetcode:')) {
          problemCount++;
          const data = items[key];
          if (data.tabs) {
            totalTabs += Object.keys(data.tabs).length;
          }
          // Estimate size
          totalSize += JSON.stringify(data).length;
        }
      });

      // Update UI
      document.getElementById('stats-problems').textContent = problemCount;
      document.getElementById('stats-tabs').textContent = totalTabs;
      document.getElementById('stats-storage').textContent = (totalSize / 1024).toFixed(2);
    });
  }

  // Export all data
  function exportAllData() {
    chrome.storage.local.get(null, (items) => {
      // Filter only LeetCode data
      const exportData = {};
      Object.keys(items).forEach(key => {
        if (key.startsWith('leetcode:')) {
          exportData[key] = items[key];
        }
      });

      if (Object.keys(exportData).length === 0) {
        alert('No data to export!');
        return;
      }

      // Create and download JSON file
      const dataStr = JSON.stringify(exportData, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `leetcode-multitab-backup-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }

  // Import data
  function importData(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        
        // Validate that it contains LeetCode data
        const validKeys = Object.keys(imported).filter(key => key.startsWith('leetcode:'));
        if (validKeys.length === 0) {
          alert('Invalid backup file: No LeetCode data found!');
          return;
        }

        const message = `This will import ${validKeys.length} problem(s). Existing data will be overwritten. Continue?`;
        if (!confirm(message)) {
          return;
        }

        // Import data
        chrome.storage.local.set(imported, () => {
          if (chrome.runtime.lastError) {
            alert('Import failed: ' + chrome.runtime.lastError.message);
          } else {
            alert(`Successfully imported ${validKeys.length} problem(s)!`);
            updateStats();
          }
        });
      } catch (err) {
        console.error('Import error:', err);
        alert('Failed to import: Invalid JSON file');
      }
    };
    reader.readAsText(file);
  }

  // Clear all data
  function clearAllData() {
    const message = 'This will delete ALL saved code, tabs, and notes for ALL problems. This cannot be undone!\n\nAre you absolutely sure?';
    if (!confirm(message)) {
      return;
    }

    // Confirm again
    if (!confirm('Last chance! Delete everything?')) {
      return;
    }

    chrome.storage.local.get(null, (items) => {
      const keysToRemove = Object.keys(items).filter(key => key.startsWith('leetcode:'));
      
      if (keysToRemove.length === 0) {
        alert('No data to clear!');
        return;
      }

      chrome.storage.local.remove(keysToRemove, () => {
        if (chrome.runtime.lastError) {
          alert('Clear failed: ' + chrome.runtime.lastError.message);
        } else {
          alert(`Cleared data for ${keysToRemove.length} problem(s)`);
          updateStats();
        }
      });
    });
  }

  // Setup event listeners
  function setupEventListeners() {
    // Settings toggles
    document.getElementById('enable-extension').addEventListener('change', (e) => {
      currentSettings.enabled = e.target.checked;
      saveSettings();
    });

    document.getElementById('auto-save').addEventListener('change', (e) => {
      currentSettings.autoSave = e.target.checked;
      saveSettings();
    });

    document.getElementById('show-notes').addEventListener('change', (e) => {
      currentSettings.showNotes = e.target.checked;
      saveSettings();
    });

    // Export all button
    document.getElementById('export-all').addEventListener('click', exportAllData);

    // Import button
    document.getElementById('import-all').addEventListener('click', () => {
      document.getElementById('import-file-input').click();
    });

    // File input for import
    document.getElementById('import-file-input').addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        importData(e.target.files[0]);
        e.target.value = ''; // Reset input
      }
    });

    // Clear all button
    document.getElementById('clear-all').addEventListener('click', clearAllData);
  }

  // Initialize popup
  document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    setupEventListeners();
  });
})();
