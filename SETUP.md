# MemeMachine Setup Guide

## Quick Start (5 minutes)

### Step 1: Download and Extract
1. Download the ZIP file from v0
2. Extract to a folder (e.g., `MemeMachine`)
3. Open the folder in VS Code

### Step 2: Install Dependencies
Open terminal in VS Code (View → Terminal or Ctrl + `) and run:
\`\`\`bash
npm install
\`\`\`

This will download all required packages into `node_modules` folder.
**This folder is ~150MB but Git will ignore it automatically.**

### Step 3: Add API Keys
Create a file named `.env.local` in the root folder:
\`\`\`
OPENAI_API_KEY=sk-your-key-here
\`\`\`
# Imgflip credentials (for meme generation)
IMGFLIP_USERNAME=your-username-here
IMGFLIP_PASSWORD=your-password-here

### Step 4: Start the App
\`\`\`bash
npm run dev
\`\`\`

Open browser to: `http://localhost:3000`

## Git Setup (For Team Collaboration)

### First Time Setup (Amit - Team Lead)

\`\`\`bash
# In the MemeMachine folder
git init
git add .
git commit -m "Initial MemeMachine setup"
git branch -M main
git remote add origin https://github.com/Amit-B8/MemeMachine.git
git push -u origin main
\`\`\`

### Team Members: Clone and Install

\`\`\`bash
# Clone the repository
git clone https://github.com/Amit-B8/MemeMachine.git
cd MemeMachine

# Install dependencies (this is NOT in Git)
npm install

# Create your own branch
git checkout -b feature/jet-text-mode
# or feature/hana-image-mode, etc.
\`\`\`

## File Size Breakdown

### Tracked in Git (~500KB)
- Source code files (.tsx, .ts, .css)
- Configuration files
- README and documentation
- Type definitions

### NOT Tracked in Git (Git will ignore these)
- `node_modules/` - ~150MB (dependencies)
- `.next/` - ~50MB (build output)
- `.env.local` - Your API keys
- Build artifacts

## Common Issues and Solutions

### Issue: "exceeds GitHub's file size limit"
**Solution**: You tried to commit `node_modules`. Run:
\`\`\`bash
git rm -r --cached node_modules
git commit -m "Remove node_modules"
git push
\`\`\`

### Issue: "LF will be replaced by CRLF"
**Solution**: This is just a warning about line endings. It's already fixed with `.gitattributes` file. You can ignore this warning.

### Issue: "npm install" takes forever
**Solution**: This is normal. It downloads ~150MB of packages. It only happens once per machine.

### Issue: API calls don't work
**Solution**: Make sure `.env.local` exists with your `OPENAI_API_KEY`. Restart the dev server after adding it.

## What Each File Does

\`\`\`
├── .gitignore          # Tells Git to ignore node_modules and build files
├── .gitattributes      # Fixes line ending issues
├── package.json        # Lists dependencies (not the actual files)
├── .env.local          # Your API keys (YOU create this)
├── app/                # Next.js pages and API routes
├── components/         # React components
├── lib/                # Utility functions
└── types/              # TypeScript type definitions
\`\`\`

## Team Workflow

1. **Amit** pushes initial code to GitHub
2. **Everyone** clones and runs `npm install`
3. **Each person** works on their assigned files
4. **Each person** creates their own branch
5. **Push** your branch and create Pull Request
6. **Team reviews** and merges into main

## Testing Your Changes

1. Save your file in VS Code
2. Browser automatically reloads
3. Check console for errors (F12 → Console tab)
4. Test the feature you're building

## Help Resources

- Stuck? Ask in your team Discord/Slack
- VS Code shortcuts: https://code.visualstudio.com/shortcuts/keyboard-shortcuts-windows.pdf
- Git basics: https://rogerdudler.github.io/git-guide/
- Next.js docs: https://nextjs.org/docs
