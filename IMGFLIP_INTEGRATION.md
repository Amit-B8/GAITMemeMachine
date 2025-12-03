# Imgflip Template Integration Guide

## System Architecture

Your meme generation pipeline now works like this:

```
User Input (text/image)
    ↓
[Template Selection Agent] - Uses GPT-4o + Imgflip templates
    ↓ (Returns: templateId)
[Caption Generation Agent] - Uses GPT-4o
    ↓ (Returns: topText, bottomText)
[Image Render Agent] - Uses Imgflip /caption_image API
    ↓ (Returns: final meme image URL)
Final Meme Display
```

## Components Created

### 1. **`/api/templates` Route** (`app/api/templates/route.ts`)
- **Purpose**: Fetches and caches meme templates from Imgflip
- **Endpoint**: `GET /api/templates`
- **Response Format**:
```json
{
  "success": true,
  "data": [
    {
      "id": "61579",
      "imgflip_id": "61579",
      "name": "One Does Not Simply",
      "url": "https://i.imgflip.com/1bij.jpg",
      "width": 568,
      "height": 335,
      "box_count": 2
    }
    // ... 99 more templates
  ],
  "source": "imgflip",
  "cached": false
}
```
- **Features**:
  - ✅ 24-hour caching to reduce API calls
  - ✅ No authentication required (Imgflip free tier)
  - ✅ Returns ~100 popular templates
  - ✅ Includes image URLs for previews

### 2. **Template Selection Agent** (Updated in `app/api/generate-meme/text/route.ts`)
- **Purpose**: Analyzes user prompt and selects best template
- **Process**:
  1. Fetches available templates from `/api/templates`
  2. Sends prompt to GPT-4o with template list
  3. GPT returns best matching template ID
  4. Returns to caller for next step
- **Key Logic**:
  - Considers sentiment (funny, dark, relatable)
  - Matches context to template
  - Validates box_count compatibility
  - Falls back to random template if API fails

### 3. **Caption Generation Agent** (Existing, reused)
- **Purpose**: Generates witty captions for the selected template
- **Input**: User prompt + template ID
- **Output**: 
```json
{
  "topText": "WHEN YOU",
  "bottomText": "FORGET YOUR HOMEWORK"
}
```

### 4. **Image Render Agent** (Updated in `app/api/generate-meme/text/route.ts`)
- **Purpose**: Combines template + captions into final image
- **Two Modes**:

#### Mode A: With Imgflip Credentials (Full Rendering)
```
template + captions → Imgflip /caption_image API → Final meme image
```
- Requires: `IMGFLIP_USERNAME` and `IMGFLIP_PASSWORD` env vars
- Returns: Actual captioned meme image URL

#### Mode B: Without Credentials (Template Preview)
```
template URL returned with captions as metadata
```
- Frontend can display template with overlaid text
- No credentials needed for development
- Returns: Template image URL + captions

### 5. **Template Utilities** (`lib/api/templates.ts`)
- **Functions**:
  - `fetchMemeTemplates()` - Get all templates with client-side caching
  - `getTemplateById()` - Look up specific template
  - `getTemplatePreviewUrl()` - Get template image URL
  - `clearTemplateCache()` - Clear cache for testing

## Setup Instructions

### Step 1: No Setup Needed for Basic Testing
The `/api/templates` endpoint works immediately without configuration.

Test it:
```bash
curl http://localhost:3000/api/templates
```

### Step 2: Optional - Full Image Rendering
To enable actual meme image rendering (instead of just template previews), create an Imgflip account:

1. Go to https://imgflip.com/signup
2. Create free account
3. Add to `.env.local`:
```
IMGFLIP_USERNAME=your_username
IMGFLIP_PASSWORD=your_password
```

## API Response Flow

### Text-to-Meme Generation
```
POST /api/generate-meme/text
{
  "prompt": "my cat knocked over my water"
}
```

**Response** (with Imgflip credentials):
```json
{
  "meme": {
    "templateId": "61579",
    "topText": "MY CAT BE LIKE",
    "bottomText": "WATER? MORE LIKE WATER EVERYWHERE",
    "imageUrl": "https://i.imgflip.com/abc123.jpg",
    "status": "template_selected_captions_generated",
    "nextStep": "render_image",
    "analysis": "Generated meme based on: \"my cat knocked over my water\""
  }
}
```

**Response** (without Imgflip credentials):
```json
{
  "meme": {
    "templateId": "61579",
    "topText": "MY CAT BE LIKE",
    "bottomText": "WATER? MORE LIKE WATER EVERYWHERE",
    "imageUrl": "https://i.imgflip.com/1bij.jpg",
    "status": "template_selected_captions_generated",
    "nextStep": "render_image",
    "analysis": "Generated meme based on: \"my cat knocked over my water\""
  }
}
```

## Template Selection Examples

### Example 1: Relationship Drama
```
User: "My girlfriend is mad at me for forgetting our anniversary"
        ↓
GPT Analysis: Relationship issue, relationship blame, regret
        ↓
Selected: "Distracted Boyfriend" (ID: 3427927)
        ↓
Captions: "ME" / "OUR ANNIVERSARY"
```

### Example 2: Work Frustration
```
User: "My boss made me redo the entire project at 4pm on Friday"
        ↓
GPT Analysis: Work stress, deadline, frustration
        ↓
Selected: "This is Fine" (ID: 61520)
        ↓
Captions: "MY PROJECT" / "MY BOSS AT 4PM FRIDAY"
```

### Example 3: Academic Pain
```
User: "I spent 3 hours studying for the exam I got an A on"
        ↓
GPT Analysis: Academic, effort, achievement
        ↓
Selected: "Expanding Brain" (ID: 95440)
        ↓
Captions: "STUDYING FOR 30 MINS" / "ME AFTER GETTING AN A"
```

## Caching Strategy

### API Route Caching (`/api/templates`)
- **Duration**: 24 hours
- **Stored in**: Memory (server-side)
- **Benefits**: Reduces Imgflip API calls, faster responses
- **Invalidation**: Automatic after 24 hours

### Frontend Caching (`lib/api/templates.ts`)
- **Duration**: Page session
- **Stored in**: Client memory
- **Benefits**: No API calls for multiple meme generations
- **Invalidation**: Use `clearTemplateCache()` to force refresh

## Error Handling

### Template Fetch Fails
```
→ Falls back to random template from last cached set
→ If no cache: Uses hardcoded fallback template IDs
```

### Template Selection Fails
```
→ Falls back to selecting random template
→ Returns template ID for caption generation to continue
```

### Image Rendering Fails (No Credentials)
```
→ Returns template preview image URL
→ Frontend displays with overlaid captions
```

### Image Rendering Fails (With Credentials)
```
→ Falls back to template preview
→ Logs error for debugging
```

## Testing the Pipeline

### 1. Test Template Fetching
```bash
curl http://localhost:3000/api/templates
```

### 2. Test Full Pipeline (Without Captions)
```bash
curl -X POST http://localhost:3000/api/generate-meme/text \
  -H "Content-Type: application/json" \
  -d '{"prompt": "I forgot my homework"}'
```

### 3. Check Console Logs
Open DevTools (F12) → Console to see:
```
🎬 Starting meme generation for: "I forgot my homework"
📋 Selected template ID: 61579
✏️ Generated captions: "ONE DOES NOT SIMPLY" / "FORGET YOUR HOMEWORK"
🎨 Rendering meme with Imgflip API...
✅ Meme rendered: https://i.imgflip.com/xyz.jpg
✅ Meme generation complete
```

## Imgflip API Limits

- **Free Tier**: No hard limits, soft throttling if abused
- **Rate**: ~60 requests/hour typical
- **Per-user account**: Better limits (avoid shared bot account)
- **Pro**: $9.99/month for higher limits

## Next Steps

1. ✅ **Template Selection Agent** - IMPLEMENTED
2. ✅ **Caption Generation Agent** - IMPLEMENTED  
3. ⏳ **Image Render Agent** - IMPLEMENTED (optional Imgflip rendering)
4. ⏳ **Image-to-Meme Mode** - Your image analysis agent
5. ⏳ **Text-to-Speech** - Audio narration

## Files Modified/Created

- ✅ `app/api/templates/route.ts` - NEW
- ✅ `lib/api/templates.ts` - NEW
- ✅ `app/api/generate-meme/text/route.ts` - UPDATED
- ✅ `data/meme-templates.json` - UPDATED (now reference file)

## Quick Reference

| What | Where | Status |
|------|-------|--------|
| Fetch templates | `GET /api/templates` | ✅ Ready |
| Select template | GPT-4o in `selectMemeTemplate()` | ✅ Ready |
| Generate captions | GPT-4o in `generateCaptions()` | ✅ Ready |
| Render image | Imgflip API in `renderMemeImage()` | ✅ Preview-ready, Optional fullrender |
| Text-to-Meme | `POST /api/generate-meme/text` | ✅ Ready |
| Image-to-Meme | `POST /api/generate-meme/image` | ⏳ Next |
