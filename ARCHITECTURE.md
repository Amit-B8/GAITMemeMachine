```
╔════════════════════════════════════════════════════════════════════════════╗
║                    MEME MACHINE - COMPLETE PIPELINE                        ║
║                   (Text Prompt → Image Generation Flow)                    ║
╚════════════════════════════════════════════════════════════════════════════╝

┌─────────────────────────────────────────────────────────────────────────────┐
│ FRONTEND (React Component)                                                   │
│ User enters: "My cat knocked over my water"                                 │
│ Clicks: Generate Meme                                                       │
└────────────────────────────┬────────────────────────────────────────────────┘
                             │
                             ▼ POST /api/generate-meme/text
          ┌──────────────────────────────────────────┐
          │  AGENT 1: TEMPLATE SELECTION             │
          │  ────────────────────────────────────    │
          │                                          │
          │  Input: "My cat knocked over my water"  │
          │                                          │
          │  Step 1: Fetch templates                │
          │  ────────────────────────────────────  │
          │  GET /api/templates                    │
          │  (Returns 100 templates from Imgflip)  │
          │                                          │
          │  Step 2: Analyze with GPT-4o           │
          │  ────────────────────────────────────  │
          │  GPT: "This is about a pet accident"   │
          │       "Sentiment: funny/relatable"     │
          │       "Best match: Animal template"    │
          │                                          │
          │  Output: templateId = "363854"         │
          │          (Imgflip template ID)         │
          └────────────────────┬────────────────────┘
                               │
                               ▼
          ┌──────────────────────────────────────────┐
          │  AGENT 2: CAPTION GENERATION             │
          │  ────────────────────────────────────    │
          │                                          │
          │  Input:                                 │
          │    - prompt: "My cat knocked over my..." │
          │    - templateId: "363854"               │
          │                                          │
          │  Process with GPT-4o:                  │
          │  ────────────────────────────────────  │
          │  Create witty captions that:           │
          │    • Match the prompt                  │
          │    • Fit the template style            │
          │    • Are funny/relatable               │
          │                                          │
          │  Output: {                             │
          │    topText: "MY CAT BE LIKE",          │
          │    bottomText: "I MEANT TO DO THAT"    │
          │  }                                      │
          └────────────────────┬────────────────────┘
                               │
                               ▼
          ┌──────────────────────────────────────────┐
          │  AGENT 3: IMAGE RENDER                   │
          │  ────────────────────────────────────    │
          │                                          │
          │  Input:                                 │
          │    - templateId: "363854"               │
          │    - topText: "MY CAT BE LIKE"         │
          │    - bottomText: "I MEANT TO DO THAT"  │
          │                                          │
          │  Option A: WITH Imgflip Credentials    │
          │  ─────────────────────────────────    │
          │  POST https://api.imgflip.com/caption_image
          │  with username, password, template_id, texts
          │  → Returns: Final rendered meme image  │
          │                                          │
          │  Option B: WITHOUT Credentials        │
          │  ─────────────────────────────────    │
          │  Return template image + captions     │
          │  → Frontend overlays text              │
          │                                          │
          │  Output: imageUrl = "https://i.imgflip.com/xyz.jpg"
          └────────────────────┬────────────────────┘
                               │
                               ▼
          ┌──────────────────────────────────────────┐
          │  RESPONSE TO FRONTEND                    │
          │                                          │
          │  {                                       │
          │    meme: {                              │
          │      templateId: "363854",              │
          │      topText: "MY CAT BE LIKE",        │
          │      bottomText: "I MEANT TO DO THAT", │
          │      imageUrl: "https://...",          │
          │      status: "complete"                │
          │    }                                    │
          │  }                                      │
          └────────────────────┬────────────────────┘
                               │
                               ▼
          ┌──────────────────────────────────────────┐
          │  FRONTEND DISPLAY                        │
          │                                          │
          │  Shows final meme image                │
          │  Options:                              │
          │    • Download                          │
          │    • Share                             │
          │    • Read Aloud (TTS)                  │
          │    • Generate Another                  │
          └──────────────────────────────────────────┘


╔════════════════════════════════════════════════════════════════════════════╗
║                        AGENT SPECIFICATIONS                                 ║
╚════════════════════════════════════════════════════════════════════════════╝

AGENT 1: TEMPLATE SELECTION AGENT
┌─────────────────────────────────────────────────────────────────────────────┐
│ Location: /api/generate-meme/text/route.ts → selectMemeTemplate()           │
│                                                                              │
│ Input:                                                                       │
│   • prompt: string (user's text input)                                      │
│                                                                              │
│ Process:                                                                     │
│   1. Fetch templates from GET /api/templates                               │
│   2. Send templates + prompt to GPT-4o                                     │
│   3. GPT analyzes:                                                          │
│      - Sentiment (funny, dark, sad, angry, sarcastic)                      │
│      - Context (relationships, work, school, etc.)                         │
│      - Cultural relevance                                                   │
│      - Text box compatibility                                              │
│   4. Return best matching template ID                                      │
│                                                                              │
│ Output:                                                                      │
│   • templateId: string (Imgflip template ID)                               │
│                                                                              │
│ Fallback Chain:                                                             │
│   1. Use GPT-4o selection                                                  │
│   2. If GPT fails → random from fetched templates                         │
│   3. If fetch fails → random from hardcoded IDs                          │
│   4. Last resort → "61579" (One Does Not Simply)                         │
│                                                                              │
│ Example:                                                                     │
│   Input: "I spent 3 hours studying for a test I got an A on"             │
│   Output: "95440" (Expanding Brain template)                              │
│   Reason: Shows escalating success/satisfaction                           │
└─────────────────────────────────────────────────────────────────────────────┘

AGENT 2: CAPTION GENERATION AGENT
┌─────────────────────────────────────────────────────────────────────────────┐
│ Location: /api/generate-meme/text/route.ts → generateCaptions()             │
│                                                                              │
│ Input:                                                                       │
│   • prompt: string (user's text input)                                      │
│   • templateId: string (selected template ID)                              │
│                                                                              │
│ Process:                                                                     │
│   1. Send prompt + template info to GPT-4o                                │
│   2. GPT generates witty captions that:                                    │
│      - Match the prompt's sentiment                                        │
│      - Fit the template's style                                           │
│      - Are concise (2-4 words top, 3-6 words bottom)                     │
│      - Are funny/relatable                                                │
│      - Use internet culture references                                    │
│   3. Validate response format (JSON with topText/bottomText)              │
│   4. Return captions in UPPERCASE                                         │
│                                                                              │
│ Output:                                                                      │
│   {                                                                          │
│     topText: string (auto-uppercased),                                     │
│     bottomText: string (auto-uppercased)                                   │
│   }                                                                          │
│                                                                              │
│ Example:                                                                     │
│   Input: prompt = "My roommate ate my pizza"                              │
│           templateId = "3427927"                                           │
│   Output: {                                                                 │
│             topText: "ROOMMATE",                                           │
│             bottomText: "WHY YOU EATING MY PIZZA"                         │
│           }                                                                 │
│                                                                              │
│ Settings:                                                                    │
│   • Model: gpt-4o                                                          │
│   • Temperature: 0.95 (high creativity)                                    │
│   • Response format: JSON (enforced)                                       │
│   • Max tokens: 200                                                        │
└─────────────────────────────────────────────────────────────────────────────┘

AGENT 3: IMAGE RENDER AGENT
┌─────────────────────────────────────────────────────────────────────────────┐
│ Location: /api/generate-meme/text/route.ts → renderMemeImage()              │
│                                                                              │
│ Input:                                                                       │
│   • templateId: string (Imgflip template ID)                               │
│   • captions: { topText: string, bottomText: string }                     │
│                                                                              │
│ Process - MODE A (With Imgflip Credentials):                               │
│   1. Check for IMGFLIP_USERNAME and IMGFLIP_PASSWORD env vars             │
│   2. Call Imgflip /caption_image endpoint:                                │
│      POST https://api.imgflip.com/caption_image                           │
│      with:                                                                  │
│        - template_id: templateId                                          │
│        - username: IMGFLIP_USERNAME                                       │
│        - password: IMGFLIP_PASSWORD                                       │
│        - text0: captions.topText                                          │
│        - text1: captions.bottomText                                       │
│   3. Return: renderData.data.url (final meme image)                       │
│                                                                              │
│ Process - MODE B (Without Credentials):                                     │
│   1. Fetch template info from /api/templates                              │
│   2. Return: template.url (blank template image)                          │
│   3. Frontend receives metadata: { topText, bottomText, templateUrl }     │
│   4. Frontend can overlay text on image                                   │
│                                                                              │
│ Output:                                                                      │
│   • imageUrl: string (URL to meme image)                                   │
│                                                                              │
│ Example:                                                                     │
│   Input: templateId = "102899", captions = { topText: "NO", bottomText: "YES" }
│   MODE A: Returns "https://i.imgflip.com/abc123.jpg" (rendered)           │
│   MODE B: Returns "https://i.imgflip.com/1bij.jpg" (template preview)    │
└─────────────────────────────────────────────────────────────────────────────┘


╔════════════════════════════════════════════════════════════════════════════╗
║                      CACHING ARCHITECTURE                                  ║
╚════════════════════════════════════════════════════════════════════════════╝

BACKEND CACHING (Server-Side)
┌─────────────────────────────────────────────────────────────────────────────┐
│ Location: /api/templates route                                              │
│                                                                              │
│ What's Cached:                                                              │
│   • Array of ~100 meme templates from Imgflip                             │
│   • Template metadata (ID, name, URL, dimensions, box_count)              │
│                                                                              │
│ Duration: 24 hours                                                          │
│ Storage: Server memory (Node.js process)                                   │
│                                                                              │
│ Logic:                                                                       │
│   1. Request comes in                                                       │
│   2. Check if cache exists AND hasn't expired                             │
│   3. If valid: return cached templates immediately                        │
│   4. If expired: fetch fresh from Imgflip, update cache, return           │
│                                                                              │
│ Benefits:                                                                    │
│   ✓ Reduces Imgflip API calls                                            │
│   ✓ Faster response times                                                 │
│   ✓ More reliable (cached data if Imgflip down)                          │
│                                                                              │
│ Response Metadata:                                                          │
│   { success: true, data: [...], source: "cache" | "imgflip", cached: true }
└─────────────────────────────────────────────────────────────────────────────┘

FRONTEND CACHING (Client-Side)
┌─────────────────────────────────────────────────────────────────────────────┐
│ Location: lib/api/templates.ts                                              │
│ Function: fetchMemeTemplates()                                             │
│                                                                              │
│ What's Cached:                                                              │
│   • Array of meme templates (fetched from /api/templates)                 │
│   • Stored in memory variable                                             │
│                                                                              │
│ Duration: Page session (until page refresh)                                │
│ Storage: JavaScript variable in browser memory                            │
│                                                                              │
│ Logic:                                                                       │
│   1. First call to fetchMemeTemplates()                                   │
│      → No cache exists → fetch from API                                   │
│      → Store in cachedTemplates variable                                  │
│   2. Subsequent calls                                                      │
│      → Return cachedTemplates immediately                                 │
│      → No API call needed                                                 │
│                                                                              │
│ Benefits:                                                                    │
│   ✓ Zero API calls after first fetch                                     │
│   ✓ Instant template selection                                           │
│   ✓ Better UX (no loading delays)                                        │
│                                                                              │
│ Manual Clear:                                                               │
│   clearTemplateCache() → Sets cachedTemplates = null                     │
│   Useful for testing or forcing refresh                                  │
└─────────────────────────────────────────────────────────────────────────────┘

CACHE FLOW EXAMPLE
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│ Request 1 (First time):                                                    │
│ ─────────────────────                                                      │
│ Frontend → GET /api/templates                                              │
│           → Server checks cache (empty)                                    │
│           → Server fetches from Imgflip API                               │
│           → Server caches result (24 hours)                               │
│           → Returns ~100 templates (2-3 seconds)                          │
│ Frontend → Caches templates in memory                                     │
│                                                                              │
│ Request 2 (Same session, <24 hours):                                       │
│ ────────────────────────────────────                                       │
│ Frontend → Already has templates in memory                                │
│         → No API call needed (instant)                                    │
│                                                                              │
│ Request 3 (Different session, <24 hours):                                  │
│ ─────────────────────────────────────                                     │
│ Frontend → GET /api/templates (new session)                              │
│           → Server checks cache (valid)                                   │
│           → Returns cached templates (instant)                           │
│ Frontend → Caches templates in memory                                     │
│                                                                              │
│ Request 4 (>24 hours later):                                              │
│ ──────────────────────                                                    │
│ Frontend → GET /api/templates                                             │
│           → Server checks cache (expired)                                 │
│           → Server fetches fresh from Imgflip                            │
│           → Updates cache, returns templates                             │
│ Frontend → Caches templates in memory                                     │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘


╔════════════════════════════════════════════════════════════════════════════╗
║                      ERROR HANDLING FLOW                                    ║
╚════════════════════════════════════════════════════════════════════════════╝

Template Fetch Error
┌─────────────────────────────────────────────────────────────────────────────┐
│ GET /api/templates fails                                                    │
│         ↓                                                                    │
│ Why: Network error, Imgflip API down, etc.                                │
│         ↓                                                                    │
│ Action: Return hardcoded fallback template IDs                            │
│         ↓                                                                    │
│ Result: selectMemeTemplate() uses fallback IDs                            │
│         ↓                                                                    │
│ User: Meme still generates with fallback template                        │
│ (E.g., always "One Does Not Simply" template)                            │
└─────────────────────────────────────────────────────────────────────────────┘

Template Selection Error
┌─────────────────────────────────────────────────────────────────────────────┐
│ GPT-4o returns invalid template ID                                          │
│         ↓                                                                    │
│ Why: Invalid response format, GPT hallucinated ID, etc.                    │
│         ↓                                                                    │
│ Action: Validate ID against fetched templates                             │
│         ↓                                                                    │
│ If invalid: Pick random template from valid list                          │
│         ↓                                                                    │
│ Result: Valid template ID returned to next agent                          │
└─────────────────────────────────────────────────────────────────────────────┘

Image Render Error
┌─────────────────────────────────────────────────────────────────────────────┐
│ Imgflip /caption_image call fails (with credentials)                        │
│         ↓                                                                    │
│ Why: API error, invalid credentials, rate limited, etc.                    │
│         ↓                                                                    │
│ Action: Fall back to template image URL                                    │
│         ↓                                                                    │
│ Result: Frontend shows template with captions in metadata                 │
│         ↓                                                                    │
│ User: Sees template image + text captions (rendered by frontend)          │
└─────────────────────────────────────────────────────────────────────────────┘


╔════════════════════════════════════════════════════════════════════════════╗
║                        DEPLOYMENT CHECKLIST                                 ║
╚════════════════════════════════════════════════════════════════════════════╝

PRODUCTION READY ITEMS
☑ Template Selection Agent (GPT-4o based)
☑ Caption Generation Agent (GPT-4o based)
☑ Template Caching (24-hour server-side)
☑ Error handling & fallbacks
☑ Imgflip API integration (template fetching)
☑ Type-safe TypeScript implementation

OPTIONAL (For Full Image Rendering)
☐ Create Imgflip account
☐ Add IMGFLIP_USERNAME env var
☐ Add IMGFLIP_PASSWORD env var
☐ Enable /caption_image endpoint

NEXT PHASE
☐ Image-to-Meme Mode (Vision API for image analysis)
☐ Text-to-Speech support
☐ Advanced caption alternatives (Nano Banana agent)
☐ Meme sharing functionality
