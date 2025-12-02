# MemeMachine - Team Task Breakdown

## Project Status: Starter Code Complete
The basic AI integration is done. Now each team member needs to enhance, test, and improve their assigned area.

---

## Person 1: Amit Boodhoo - UI/UX Enhancement & Styling

### Your Goal
Make MemeMachine look AMAZING. Currently it's functional but needs that extra polish to wow users.

### Files You'll Work On
- `app/globals.css` - Color scheme, animations, custom styles
- `components/meme-generator.tsx` - Main layout and mode switching
- `components/meme-display.tsx` - How memes are displayed
- `components/text-prompt-mode.tsx` - Text input card styling
- `components/image-to-meme-mode.tsx` - Image upload card styling

### Specific Tasks
1. **Improve Color Scheme** (globals.css)
   - Currently uses yellow/pink/green. Make it more cohesive
   - Add smooth transitions and hover effects
   - Improve dark mode support

2. **Add Animations** (all component files)
   - Meme generation loading animation
   - Fade-in effect when meme appears
   - Smooth transitions between modes
   - Button hover effects

3. **Polish Layout** (meme-generator.tsx)
   - Better spacing and padding
   - Responsive design for mobile
   - Improve the two-mode toggle UI

4. **Enhance Meme Display** (meme-display.tsx)
   - Better image presentation
   - Add visual feedback for Read Aloud button
   - Download button styling

### Testing
\`\`\`bash
npm run dev
\`\`\`
Visit http://localhost:3000 and test all visual elements on different screen sizes.

---

## Person 2: Jet Etnyre - Text Prompt Mode & Template Selection

### Your Goal
Improve the Template Selection Agent to choose the BEST meme template for any scenario.

### Files You'll Work On
- `app/api/generate-meme/text/route.ts` - Main API for text-to-meme
- `data/meme-templates.json` - Meme template database
- `components/text-prompt-mode.tsx` - Frontend component

### Specific Tasks
1. **Expand Meme Templates** (meme-templates.json)
   - Currently has 15 templates
   - Add 10-15 MORE popular memes
   - For each template, include:
     - name: "Template Name"
     - description: What the meme looks like
     - useCases: When to use it
     - sentiment: ["funny", "sad", "angry", etc.]

2. **Improve Template Selection Logic** (route.ts - selectMemeTemplate function)
   - Test with different prompts
   - Adjust the GPT-4o system prompt to make better choices
   - Add fallback logic if template not found
   - Add more context about when to use each template

3. **Test Edge Cases**
   - Test with vague prompts: "I'm tired"
   - Test with specific scenarios: "My dog ate my homework"
   - Test with emotional prompts: "I failed my exam"
   - Make sure it picks appropriate templates

4. **Add Example Prompts** (text-prompt-mode.tsx)
   - Add more example prompts in the UI
   - Test that they work well

### Testing
\`\`\`bash
# Test the API directly
curl -X POST http://localhost:3000/api/generate-meme/text \
  -H "Content-Type: application/json" \
  -d '{"prompt": "my roommate eating my food again"}'
\`\`\`

Or test through the UI at http://localhost:3000

---

## Person 3: Hana Burkart - Image-to-Meme Mode & Vision Agent

### Your Goal
Make the Vision Agent accurately analyze images and convert them into perfect meme prompts.

### Files You'll Work On
- `app/api/generate-meme/image/route.ts` - Main API for image-to-meme
- `components/image-to-meme-mode.tsx` - Image upload and webcam UI

### Specific Tasks
1. **Improve Vision Analysis** (route.ts - analyzeImageWithVision function)
   - Test GPT-4o Vision with different image types
   - Improve the prompt to extract better details
   - Better emotion detection (happy, sad, angry, confused, etc.)
   - Better object detection

2. **Enhance Webcam Functionality** (image-to-meme-mode.tsx)
   - Currently basic webcam capture works
   - Add option to retake photo
   - Add photo filters or adjustments before capture
   - Better camera permissions handling

3. **Test Different Image Types**
   - Selfies with expressions
   - Group photos
   - Pet photos
   - Objects and scenes
   - Screenshots

4. **Improve Image Processing**
   - Handle large images (compress before sending)
   - Handle different image formats (jpg, png, heic)
   - Add image preview adjustments

### Testing
\`\`\`bash
npm run dev
\`\`\`
Test with:
- Upload images from your computer
- Take webcam selfies with different expressions
- Test on mobile devices (if possible)

---

## Person 4: Rawad Al Souki - Caption Agent & Image Rendering

### Your Goal
Make captions HILARIOUS and render memes that look professional.

### Files You'll Work On
- `app/api/generate-meme/text/route.ts` - Caption generation for text mode
- `app/api/generate-meme/image/route.ts` - Caption generation for image mode

### Specific Tasks
1. **Improve Caption Quality** (Both route.ts files - generateCaptions function)
   - Test different temperatures (0.7-1.0) for more creative captions
   - Improve the system prompt for funnier captions
   - Add more examples in the prompt
   - Consider caption length (too long won't fit on meme)

2. **Test Caption Styles**
   - All caps vs mixed case
   - Different humor styles (sarcastic, wholesome, dark humor)
   - Ensure captions match the meme template format

3. **Improve DALL-E Rendering** (Both route.ts files - renderMemeImage function)
   - Currently uses DALL-E 3 to generate meme images
   - Improve the image generation prompt
   - Make text more readable (white text with black outline)
   - Ensure memes look like real internet memes

4. **Add Alternative: Nano Banana Agent** (Optional Enhancement)
   - Research Nano Banana API
   - Add it as a creative variation agent
   - Generate 2-3 caption alternatives
   - Let user choose their favorite

### Testing
\`\`\`bash
# Test with different scenarios
# Check if captions are funny and appropriate
# Verify memes look professional
npm run dev
\`\`\`

Generate 10+ memes and rate them. Adjust prompts accordingly.

---

## Person 5: Garrett Seaba - TTS Narration & Extra Features

### Your Goal
Add Text-to-Speech narration and additional sharing/download features.

### Files You'll Work On
- `app/api/text-to-speech/route.ts` - TTS API endpoint
- `components/meme-display.tsx` - Add Read Aloud button and features

### Specific Tasks
1. **Implement OpenAI TTS** (text-to-speech/route.ts)
   - Currently has basic structure with TODO
   - Use OpenAI's TTS API
   - Choose a good voice (alloy, echo, fable, onyx, nova, shimmer)
   - Return audio as MP3

2. **Add Read Aloud Button** (meme-display.tsx)
   - Add a speaker icon button
   - When clicked, call TTS API
   - Play audio in browser
   - Add loading state while generating audio
   - Handle errors gracefully

3. **Add Download Feature** (meme-display.tsx)
   - Add "Download Meme" button
   - Download meme as image file
   - Use proper filename: "meme-[template-name]-[timestamp].png"

4. **Add Sharing Features** (Optional)
   - Copy meme URL to clipboard
   - Share to social media (Twitter, Reddit, etc.)
   - Add "Share" button with options

5. **Test Webcam Improvements** (image-to-meme-mode.tsx)
   - Help Person 3 with webcam features
   - Add countdown timer before capture
   - Add photo preview before submitting

### Testing
\`\`\`bash
npm run dev
\`\`\`
Test TTS with different captions, download memes, test on mobile.

---

## Getting Started for ALL Team Members

### 1. Setup Your Environment
\`\`\`bash
# Clone the repo
git clone https://github.com/Amit-B8/GAITMemeMachine.git
cd GAITMemeMachine

# Install dependencies
npm install

# Create .env.local file
echo "OPENAI_API_KEY=your-key-here" > .env.local

# Start development server
npm run dev
\`\`\`

### 2. Get OpenAI API Key
1. Go to https://platform.openai.com/api-keys
2. Create an account (free trial gives you $5 credit)
3. Create new API key
4. Add it to `.env.local`

### 3. Git Workflow
\`\`\`bash
# Create your own branch
git checkout -b feature/your-name-task

# Make changes and commit
git add .
git commit -m "Added new feature"

# Push your branch
git push origin feature/your-name-task

# Create Pull Request on GitHub to merge into main
\`\`\`

---

## Integration Points - How to Work Together

### Person 1 (UI) needs to know:
- What API endpoints return (Person 2, 3, 4)
- What loading states to show (all)

### Person 2 (Text Mode) needs to know:
- Caption Agent output format (Person 4)
- Template selection affects rendering (Person 4)

### Person 3 (Image Mode) needs to know:
- Vision analysis format (Person 4 uses it)
- Webcam feature requirements (Person 5 helps)

### Person 4 (Captions) needs to know:
- What templates exist (Person 2)
- What vision analysis provides (Person 3)
- Caption format for TTS (Person 5)

### Person 5 (TTS) needs to know:
- Meme display structure (Person 1)
- Caption output format (Person 4)
- Webcam requirements (Person 3)

---

## Testing Checklist for Everyone

Before considering your task complete:

- [ ] Code runs without errors
- [ ] Feature works in the UI
- [ ] Mobile responsive (if UI work)
- [ ] API returns expected data (if backend work)
- [ ] Error handling works
- [ ] Code is commented
- [ ] Tested with 5+ different inputs
- [ ] Git committed with clear message

---

## Important Notes

1. **API Costs**: OpenAI charges per request. GPT-4o Vision is most expensive (~$0.01 per image). Use wisely during testing.

2. **Git**: Never commit `node_modules` or `.env.local`. They're already in `.gitignore`.

3. **Communication**: Use your group chat to coordinate. If Person 2 changes template structure, tell Person 4!

4. **Questions**: If stuck, read the OpenAI docs: https://platform.openai.com/docs

5. **Timeline**: Aim to complete tasks in 1-2 weeks. Meet up to integrate changes.

---

## Final Integration Plan

Week 1: Everyone works on their individual tasks
Week 2: Integration meeting - merge all branches, test together, fix conflicts
Week 3: Final polish, testing, and presentation prep

Good luck team!
