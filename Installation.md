# Quick Installation Guide

Get up and running with LeetCode Multi-Tab Extension in under 2 minutes!

## Step 1: Install Extension

### For Chrome / Edge

1. **Open Extensions Page**
   - Type `chrome://extensions/` in address bar
   - Or: Menu → More Tools → Extensions

2. **Enable Developer Mode**
   - Look for toggle in top-right corner
   - Turn it ON

3. **Load Extension**
   - Click "Load unpacked" button
   - Browse to and select the entire `LeetTab` folder
   - Click "Select Folder"

4. **Verify Installation**
   - Extension appears in your list
   - Status should show "Enabled"
   - You'll see the icon in your toolbar

### For Firefox

1. **Open Debugging Page**
   - Type `about:debugging#/runtime/this-firefox` in address bar

2. **Load Temporary Add-on**
   - Click "Load Temporary Add-on..." button
   - Navigate to the `LeetTab` folder
   - Select the `manifest.json` file
   - Click "Open"

3. **Note**
   - In Firefox, temporary add-ons are removed when you close the browser
   - You'll need to reload it each time you restart Firefox
   - For permanent installation, the add-on needs to be signed by Mozilla

## Step 3: Test It Out!

1. **Navigate to LeetCode**
   - Go to https://leetcode.com/problems/two-sum/

2. **Wait for Extension to Load**
   - Give the page 2-3 seconds to fully load
   - The multi-tab UI should appear above the code editor

3. **Try Basic Features**
   - Click "+ Add Tab" to create a new solution tab
   - Write code in different tabs
   - Add notes in the notes panel
   - Reload the page - everything should persist!

## Step 4: Explore Settings

Click the extension icon in your toolbar to:
- View storage statistics
- Export/import your data
- Enable/disable features
- Clear all data (be careful!)

## Troubleshooting

### Problem: No icon in toolbar
**Solution**: Icons weren't converted to PNG. The extension still works! Follow Step 1 to add icons.

### Problem: UI doesn't appear on LeetCode
**Check:**
- Are you on a problem page? (URL should be `leetcode.com/problems/...`)
- Wait 3-5 seconds for the page to fully load
- Check browser console (F12) for error messages
- Try refreshing the page

### Problem: "Load unpacked" button is grayed out
**Solution**: Enable Developer Mode first (toggle in top-right of extensions page)

### Problem: Code doesn't save
**Check:**
- Auto-save is enabled in settings (click extension icon)
- You have available storage space
- Try manual save with Ctrl+S

### Problem: Extension won't load in Firefox
**Check:**
- You selected `manifest.json` file, not the folder
- Firefox version supports Manifest V3 (Firefox 109+)

## Keyboard Shortcuts

Once installed, you can use:
- **Ctrl+Shift+T** (Cmd+Shift+T on Mac) - Add new tab
- **Ctrl+S** (Cmd+S on Mac) - Manual save

## What's Next?

- Read the full [README.md](README.md) for all features
- Check [TESTING.md](TESTING.md) for comprehensive testing
- Open an issue on GitHub if you find bugs

## Uninstalling

### Chrome/Edge
1. Go to `chrome://extensions/`
2. Find "LeetCode Multi-Tab Editor"
3. Click "Remove"

### Firefox
1. Go to `about:addons`
2. Find "LeetCode Multi-Tab Editor"  
3. Click "..." → "Remove"

**Note**: Uninstalling removes the extension but keeps your saved data in browser storage.

## Privacy Note

All your code and notes are stored locally in your browser. Nothing is sent to external servers. You own your data completely.

---

**Need Help?**
- Check [README.md](README.md) for detailed documentation
- Review [TESTING.md](TESTING.md) for common issues
- Open an issue on GitHub

**Enjoy coding! 🚀**
